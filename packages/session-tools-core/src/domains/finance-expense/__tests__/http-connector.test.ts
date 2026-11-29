import { describe, expect, it } from 'bun:test';
import { HttpConnector } from '../connectors/http-connector.ts';
import type {
  HttpConnectorAuthConfig,
  HttpConnectorConfig,
} from '../connectors/http-connector.ts';

interface TestClaim extends Record<string, unknown> {
  claim_id: string;
  submitted_at: string;
  amount_minor: number;
}

const fixedCurrentTime = new Date('2026-11-29T00:00:00Z');

function buildConnector(
  fetchImplementation: typeof fetch,
  timeoutMilliseconds = 1000,
  overrides: Partial<HttpConnectorConfig<TestClaim>> = {},
): HttpConnector<TestClaim> {
  return new HttpConnector<TestClaim>({
    system: 'claim',
    endpointUrl: 'https://expense.example.test/claims',
    identityField: 'claim_id',
    sourceTimestampField: 'submitted_at',
    fetchImplementation,
    timeoutMilliseconds,
    maxRetries: 0,
    retryBaseDelayMilliseconds: 0,
    readCurrentTime: () => fixedCurrentTime,
    ...overrides,
  });
}

function buildJsonFetch(payload: unknown, status = 200): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch;
}

function buildClaim(claimId: string): TestClaim {
  return {
    claim_id: claimId,
    submitted_at: '2026-03-10T09:30:00+08:00',
    amount_minor: 128000,
  };
}

describe('HttpConnector.query', () => {
  it('returns records with source refs and a next cursor', async () => {
    const connector = buildConnector(
      buildJsonFetch({ items: [buildClaim('CLM-0100')], nextCursor: '1' }),
    );

    const pageResult = await connector.query({ ids: ['CLM-0100'], limit: 1 });

    expect(pageResult.retrieval_status).toBe('ok');
    expect(pageResult.nextCursor).toBe('1');
    expect(pageResult.items).toHaveLength(1);
    expect(pageResult.items[0].claim_id).toBe('CLM-0100');
    expect(pageResult.items[0].source_ref.source_system).toBe('claim');
    expect(pageResult.items[0].source_ref.source_id).toBe('http:claim:CLM-0100');
    expect(pageResult.items[0].source_ref.retrieved_at).toBe('2026-11-29T00:00:00.000Z');
    expect(pageResult.items[0].source_ref.source_timestamp).toBe(
      '2026-03-10T09:30:00+08:00',
    );
  });

  it('returns partial when only some requested ids exist', async () => {
    const connector = buildConnector(buildJsonFetch({ items: [buildClaim('CLM-0100')] }));

    const pageResult = await connector.query({ ids: ['CLM-0100', 'CLM-9999'] });

    expect(pageResult.retrieval_status).toBe('partial');
  });

  it('returns not_found when no requested id exists', async () => {
    const connector = buildConnector(buildJsonFetch({ items: [] }));

    const pageResult = await connector.query({ ids: ['CLM-9999'] });

    expect(pageResult.retrieval_status).toBe('not_found');
  });

  it('returns unavailable for a server error response', async () => {
    const connector = buildConnector(buildJsonFetch({ error: 'server error' }, 500));

    const pageResult = await connector.query({ ids: ['CLM-0100'] });

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(pageResult.items).toEqual([]);
  });

  it('returns unavailable when the request throws', async () => {
    const throwingFetch = (async () => {
      throw new Error('network failure');
    }) as unknown as typeof fetch;
    const connector = buildConnector(throwingFetch);

    const pageResult = await connector.query({ ids: ['CLM-0100'] });

    expect(pageResult.retrieval_status).toBe('unavailable');
  });

  it('returns unavailable when the request times out', async () => {
    const hangingFetch = (async (_input: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as unknown as typeof fetch;
    const connector = buildConnector(hangingFetch, 5);

    const pageResult = await connector.query({ ids: ['CLM-0100'] });

    expect(pageResult.retrieval_status).toBe('unavailable');
  });

  it('returns unavailable for an invalid response payload', async () => {
    const connector = buildConnector(buildJsonFetch({ records: [] }));

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
  });
});

describe('HttpConnector.getById', () => {
  it('returns one record with a source ref', async () => {
    const connector = buildConnector(buildJsonFetch(buildClaim('CLM-0100')));

    const sourcedRecord = await connector.getById('CLM-0100');

    expect(sourcedRecord?.claim_id).toBe('CLM-0100');
    expect(sourcedRecord?.source_ref.identity_key).toBe('CLM-0100');
  });

  it('returns null for a not found response', async () => {
    const connector = buildConnector(buildJsonFetch({ error: 'not found' }, 404));

    const sourcedRecord = await connector.getById('CLM-9999');

    expect(sourcedRecord).toBeNull();
  });

  it('returns null when the request throws', async () => {
    const throwingFetch = (async () => {
      throw new Error('network failure');
    }) as unknown as typeof fetch;
    const connector = buildConnector(throwingFetch);

    const sourcedRecord = await connector.getById('CLM-0100');

    expect(sourcedRecord).toBeNull();
  });
});

describe('HttpConnector security', () => {
  it('blocks loopback endpoints without calling fetch', async () => {
    let fetchWasCalled = false;
    const capturingFetch = (async () => {
      fetchWasCalled = true;
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const errors: string[] = [];
    const connector = buildConnector(capturingFetch, 1000, {
      endpointUrl: 'http://127.0.0.1:8080/claims',
      onError: message => errors.push(message),
    });

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(fetchWasCalled).toBe(false);
    expect(errors).toContain('endpoint not allowed');
  });

  it('enforces the host allowlist', async () => {
    let fetchWasCalled = false;
    const capturingFetch = (async () => {
      fetchWasCalled = true;
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const connector = buildConnector(capturingFetch, 1000, {
      endpointUrl: 'https://other.example.test/claims',
      allowedHosts: ['expense.example.test'],
    });

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(fetchWasCalled).toBe(false);
  });

  it('allows a host listed in the allowlist', async () => {
    const connector = buildConnector(
      buildJsonFetch({ items: [buildClaim('CLM-0100')] }),
      1000,
      { allowedHosts: ['expense.example.test'] },
    );

    const pageResult = await connector.query({ ids: ['CLM-0100'] });

    expect(pageResult.retrieval_status).toBe('ok');
  });

  it('retries a retryable status and succeeds', async () => {
    let fetchCallCount = 0;
    const flakyFetch = (async () => {
      fetchCallCount += 1;
      if (fetchCallCount === 1) {
        return new Response('{}', { status: 503 });
      }
      return new Response(JSON.stringify({ items: [buildClaim('CLM-0100')] }), {
        status: 200,
      });
    }) as unknown as typeof fetch;
    const connector = buildConnector(flakyFetch, 1000, { maxRetries: 1 });

    const pageResult = await connector.query({ ids: ['CLM-0100'] });

    expect(pageResult.retrieval_status).toBe('ok');
    expect(fetchCallCount).toBe(2);
  });

  it('does not retry a client error', async () => {
    let fetchCallCount = 0;
    const rejectingFetch = (async () => {
      fetchCallCount += 1;
      return new Response('{}', { status: 400 });
    }) as unknown as typeof fetch;
    const connector = buildConnector(rejectingFetch, 1000, { maxRetries: 2 });

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(fetchCallCount).toBe(1);
  });

  it('rejects a response that exceeds the size limit', async () => {
    const largeResponse = JSON.stringify({
      items: [buildClaim('CLM-0100')],
      padding: 'x'.repeat(200),
    });
    const largeBodyFetch = (async () =>
      new Response(largeResponse, { status: 200 })) as unknown as typeof fetch;
    const errors: string[] = [];
    const connector = buildConnector(largeBodyFetch, 1000, {
      maxResponseBytes: 50,
      onError: message => errors.push(message),
    });

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(errors).toContain('response too large');
  });

  it('redacts secrets from reported errors', async () => {
    const throwingFetch = (async () => {
      throw new Error('Authorization: Bearer secret-token');
    }) as unknown as typeof fetch;
    const errors: string[] = [];
    const connector = buildConnector(throwingFetch, 1000, {
      onError: message => errors.push(message),
    });

    await connector.query({});

    expect(errors[0]).toContain('[redacted]');
    expect(errors[0]).not.toContain('secret-token');
  });

  it('rejects records that fail the record schema', async () => {
    const errors: string[] = [];
    const connector = buildConnector(
      buildJsonFetch({ items: [buildClaim('CLM-0100')] }),
      1000,
      {
        recordSchema: { safeParse: () => ({ success: false }) },
        onError: message => errors.push(message),
      },
    );

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(errors).toContain('invalid record payload');
  });
});

describe('HttpConnector auth', () => {
  function buildAuthConnector(
    fetchImplementation: typeof fetch,
    auth: HttpConnectorAuthConfig,
  ): HttpConnector<TestClaim> {
    return new HttpConnector<TestClaim>({
      system: 'claim',
      endpointUrl: 'https://expense.example.test/claims',
      identityField: 'claim_id',
      sourceTimestampField: 'submitted_at',
      fetchImplementation,
      auth,
      readCurrentTime: () => fixedCurrentTime,
    });
  }

  it('sends a bearer token from an environment variable', async () => {
    process.env.FINANCE_TEST_BEARER_TOKEN = 'secret-token';
    let capturedHeaders: Record<string, string> | undefined;
    const capturingFetch = (async (_input: string, init?: RequestInit) => {
      capturedHeaders = init?.headers as Record<string, string>;
      return new Response(JSON.stringify({ items: [buildClaim('CLM-0100')] }), { status: 200 });
    }) as unknown as typeof fetch;
    const connector = buildAuthConnector(capturingFetch, {
      type: 'bearer',
      tokenEnvVar: 'FINANCE_TEST_BEARER_TOKEN',
    });

    const pageResult = await connector.query({});
    delete process.env.FINANCE_TEST_BEARER_TOKEN;

    expect(pageResult.retrieval_status).toBe('ok');
    expect(capturedHeaders?.authorization).toBe('Bearer secret-token');
  });

  it('sends a custom api key header', async () => {
    let capturedHeaders: Record<string, string> | undefined;
    const capturingFetch = (async (_input: string, init?: RequestInit) => {
      capturedHeaders = init?.headers as Record<string, string>;
      return new Response(JSON.stringify({ items: [buildClaim('CLM-0100')] }), { status: 200 });
    }) as unknown as typeof fetch;
    const connector = buildAuthConnector(capturingFetch, {
      type: 'api-key',
      token: 'tenant-key',
      headerName: 'x-tenant-key',
    });

    await connector.query({});

    expect(capturedHeaders?.['x-tenant-key']).toBe('tenant-key');
  });

  it('fails closed without calling fetch when the token is missing', async () => {
    let fetchWasCalled = false;
    const capturingFetch = (async () => {
      fetchWasCalled = true;
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as unknown as typeof fetch;
    const connector = buildAuthConnector(capturingFetch, {
      type: 'bearer',
      tokenEnvVar: 'FINANCE_TEST_MISSING_TOKEN',
    });

    const pageResult = await connector.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(fetchWasCalled).toBe(false);
  });
});
