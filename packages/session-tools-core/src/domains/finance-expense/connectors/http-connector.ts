import type { RetrievalStatus, SourceSystem } from '../schema/common.ts';
import type {
  DocumentConnector,
  PageResult,
  QuerySpec,
  SourcedRecord,
} from './types.ts';

export interface HttpConnectorAuthConfig {
  type: 'bearer' | 'api-key';
  token?: string;
  tokenEnvVar?: string;
  headerName?: string;
}

export interface HttpRecordSchema {
  safeParse: (payload: unknown) => { success: boolean };
}

export interface HttpConnectorConfig<RawRecord extends Record<string, unknown>> {
  system: SourceSystem;
  endpointUrl: string;
  identityField: keyof RawRecord & string;
  sourceTimestampField: keyof RawRecord & string;
  fetchImplementation?: typeof fetch;
  requestHeaders?: Record<string, string>;
  auth?: HttpConnectorAuthConfig;
  allowedHosts?: string[];
  allowPrivateNetwork?: boolean;
  timeoutMilliseconds?: number;
  maxRetries?: number;
  retryBaseDelayMilliseconds?: number;
  maxResponseBytes?: number;
  readCurrentTime?: () => Date;
  mapRecord?: (payload: Record<string, unknown>) => RawRecord;
  recordSchema?: HttpRecordSchema;
  onError?: (errorMessage: string) => void;
}

interface HttpJsonResponse {
  ok: boolean;
  payload?: unknown;
}

interface HttpRecordEnvelope {
  items: unknown[];
  nextCursor?: unknown;
}

const DEFAULT_TIMEOUT_MILLISECONDS = 10000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MILLISECONDS = 100;
const DEFAULT_MAX_RESPONSE_BYTES = 1000000;

export class HttpConnector<RawRecord extends Record<string, unknown>>
  implements DocumentConnector<SourcedRecord<RawRecord>>
{
  readonly system: SourceSystem;
  readonly endpointUrl: string;
  private readonly config: HttpConnectorConfig<RawRecord>;

  constructor(config: HttpConnectorConfig<RawRecord>) {
    this.config = config;
    this.system = config.system;
    this.endpointUrl = config.endpointUrl;
  }

  async query(querySpec: QuerySpec): Promise<PageResult<SourcedRecord<RawRecord>>> {
    if (!this.isRequestUrlAllowed(this.endpointUrl)) {
      this.reportError('endpoint not allowed');
      return { items: [], retrieval_status: 'unavailable' };
    }

    let response: HttpJsonResponse;

    try {
      response = await this.requestJson(this.buildQueryUrl(querySpec));
    } catch {
      return { items: [], retrieval_status: 'unavailable' };
    }

    if (!response.ok) {
      return { items: [], retrieval_status: 'unavailable' };
    }

    if (!isRecordEnvelope(response.payload)) {
      this.reportError('invalid response envelope');
      return { items: [], retrieval_status: 'unavailable' };
    }

    let rawRecords: RawRecord[];

    try {
      rawRecords = response.payload.items.map(item => this.toRawRecord(item));
    } catch {
      this.reportError('invalid record payload');
      return { items: [], retrieval_status: 'unavailable' };
    }

    const requestedIds = querySpec.ids ?? [];

    return {
      items: rawRecords.map(rawRecord => this.attachSourceRef(rawRecord)),
      nextCursor:
        typeof response.payload.nextCursor === 'string'
          ? response.payload.nextCursor
          : undefined,
      retrieval_status: this.resolveRetrievalStatus(requestedIds, rawRecords),
    };
  }

  async getById(recordId: string): Promise<SourcedRecord<RawRecord> | null> {
    const requestUrl = `${this.endpointUrl}/${encodeURIComponent(recordId)}`;

    if (!this.isRequestUrlAllowed(requestUrl)) {
      this.reportError('endpoint not allowed');
      return null;
    }

    let response: HttpJsonResponse;

    try {
      response = await this.requestJson(requestUrl);
    } catch {
      return null;
    }

    if (!response.ok || !isJsonRecord(response.payload)) {
      return null;
    }

    try {
      return this.attachSourceRef(this.toRawRecord(response.payload));
    } catch {
      this.reportError('invalid record payload');
      return null;
    }
  }

  private buildQueryUrl(querySpec: QuerySpec): string {
    const requestUrl = new URL(this.endpointUrl);

    if (querySpec.ids && querySpec.ids.length > 0) {
      requestUrl.searchParams.set('ids', querySpec.ids.join(','));
    }
    if (querySpec.employeeId) {
      requestUrl.searchParams.set('employeeId', querySpec.employeeId);
    }
    if (querySpec.projectId) {
      requestUrl.searchParams.set('projectId', querySpec.projectId);
    }
    if (querySpec.dateFrom) {
      requestUrl.searchParams.set('dateFrom', querySpec.dateFrom);
    }
    if (querySpec.dateTo) {
      requestUrl.searchParams.set('dateTo', querySpec.dateTo);
    }
    if (querySpec.limit !== undefined) {
      requestUrl.searchParams.set('limit', String(querySpec.limit));
    }
    if (querySpec.cursor) {
      requestUrl.searchParams.set('cursor', querySpec.cursor);
    }

    return requestUrl.toString();
  }

  private async requestJson(requestUrl: string): Promise<HttpJsonResponse> {
    if (!this.isRequestUrlAllowed(requestUrl)) {
      this.reportError('endpoint not allowed');
      return { ok: false };
    }

    const fetchImplementation = this.config.fetchImplementation ?? fetch;
    const timeoutMilliseconds =
      this.config.timeoutMilliseconds ?? DEFAULT_TIMEOUT_MILLISECONDS;
    const maxRetries = Math.max(this.config.maxRetries ?? DEFAULT_MAX_RETRIES, 0);
    const retryBaseDelayMilliseconds = Math.max(
      this.config.retryBaseDelayMilliseconds ?? DEFAULT_RETRY_BASE_DELAY_MILLISECONDS,
      0,
    );
    const maxResponseBytes =
      this.config.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    const authHeaders = this.resolveAuthHeaders();

    if (authHeaders === null) {
      this.reportError('auth token is missing');
      return { ok: false };
    }

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      const abortController = new AbortController();
      const timeoutId = setTimeout(() => abortController.abort(), timeoutMilliseconds);

      try {
        const response = await fetchImplementation(requestUrl, {
          method: 'GET',
          headers: {
            accept: 'application/json',
            ...this.config.requestHeaders,
            ...authHeaders,
          },
          signal: abortController.signal,
        });

        if (!response.ok) {
          if (isRetryableStatus(response.status) && attempt < maxRetries) {
            clearTimeout(timeoutId);
            await delay(retryBaseDelayMilliseconds * 2 ** attempt);
            continue;
          }
          this.reportError(`HTTP ${response.status}`);
          return { ok: false };
        }

        const responseText = await response.text();
        const responseBytes = new TextEncoder().encode(responseText).byteLength;

        if (responseBytes > maxResponseBytes) {
          this.reportError('response too large');
          return { ok: false };
        }

        try {
          const payload: unknown = JSON.parse(responseText);
          return { ok: true, payload };
        } catch {
          this.reportError('invalid json response');
          return { ok: false };
        }
      } catch (error) {
        if (attempt < maxRetries) {
          clearTimeout(timeoutId);
          await delay(retryBaseDelayMilliseconds * 2 ** attempt);
          continue;
        }
        this.reportError(error instanceof Error ? error.message : 'http request failed');
        return { ok: false };
      } finally {
        clearTimeout(timeoutId);
      }
    }

    this.reportError('http request failed');
    return { ok: false };
  }

  private resolveAuthHeaders(): Record<string, string> | null {
    const authConfig = this.config.auth;
    if (!authConfig) {
      return {};
    }

    const token =
      authConfig.token ??
      (authConfig.tokenEnvVar ? process.env[authConfig.tokenEnvVar] : undefined);

    if (!token) {
      return null;
    }

    if (authConfig.type === 'bearer') {
      return { authorization: `Bearer ${token}` };
    }

    return { [authConfig.headerName ?? 'x-api-key']: token };
  }

  private toRawRecord(payload: unknown): RawRecord {
    if (!isJsonRecord(payload)) {
      throw new Error('http record is not a json object');
    }

    const rawRecord = this.config.mapRecord
      ? this.config.mapRecord(payload)
      : (payload as RawRecord);
    const identityValue = rawRecord[this.config.identityField];

    if (typeof identityValue !== 'string' || identityValue.length === 0) {
      throw new Error('http record identity field is missing');
    }

    if (this.config.recordSchema && !this.config.recordSchema.safeParse(rawRecord).success) {
      throw new Error('http record schema validation failed');
    }

    return rawRecord;
  }

  private resolveRetrievalStatus(
    requestedIds: string[],
    rawRecords: RawRecord[],
  ): RetrievalStatus {
    if (requestedIds.length === 0) {
      return 'ok';
    }

    const matchedIdCount = new Set(
      rawRecords.map(rawRecord => String(rawRecord[this.config.identityField])),
    ).size;

    if (matchedIdCount === 0) {
      return 'not_found';
    }

    return matchedIdCount < requestedIds.length ? 'partial' : 'ok';
  }

  private attachSourceRef(rawRecord: RawRecord): SourcedRecord<RawRecord> {
    const identityKey = String(rawRecord[this.config.identityField]);
    const retrievedAt = (this.config.readCurrentTime ?? (() => new Date()))().toISOString();
    const sourceTimestampValue = rawRecord[this.config.sourceTimestampField];
    const sourceTimestamp =
      typeof sourceTimestampValue === 'string' ? sourceTimestampValue : retrievedAt;

    return {
      ...rawRecord,
      source_ref: {
        source_id: `http:${this.config.system}:${identityKey}`,
        source_system: this.config.system,
        source_timestamp: sourceTimestamp,
        retrieved_at: retrievedAt,
        identity_key: identityKey,
        retrieval_status: 'ok',
      },
    };
  }

  private isRequestUrlAllowed(requestUrl: string): boolean {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(requestUrl);
    } catch {
      return false;
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return false;
    }

    return this.isHostAllowed(parsedUrl.hostname);
  }

  private isHostAllowed(hostname: string): boolean {
    const normalizedHost = hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const allowedHosts = this.config.allowedHosts ?? [];

    if (allowedHosts.length > 0) {
      const isListed = allowedHosts.some(
        allowedHost => allowedHost.toLowerCase() === normalizedHost,
      );
      if (!isListed) {
        return false;
      }
    }

    if (this.config.allowPrivateNetwork) {
      return true;
    }

    return !isPrivateHost(normalizedHost);
  }

  private reportError(errorMessage: string): void {
    this.config.onError?.(redactSecrets(errorMessage));
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function isPrivateHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    return true;
  }
  if (hostname === '0.0.0.0' || hostname === '::' || hostname === '::1') {
    return true;
  }
  if (/^127\./.test(hostname)) {
    return true;
  }
  if (/^10\./.test(hostname)) {
    return true;
  }
  if (/^192\.168\./.test(hostname)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)) {
    return true;
  }
  if (/^169\.254\./.test(hostname)) {
    return true;
  }
  if (hostname.endsWith('.local')) {
    return true;
  }
  if (/^f[cd][0-9a-f]{2}:/.test(hostname)) {
    return true;
  }
  if (/^fe80:/.test(hostname)) {
    return true;
  }
  return false;
}

function redactSecrets(errorMessage: string): string {
  return errorMessage
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(
      /((?:authorization|x-api-key|api-key|token)\s*[:=]\s*)[^\s,;]+/gi,
      '$1[redacted]',
    );
}

function delay(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

function isRecordEnvelope(payload: unknown): payload is HttpRecordEnvelope {
  if (!isJsonRecord(payload)) {
    return false;
  }
  return Array.isArray(payload.items);
}

function isJsonRecord(payload: unknown): payload is Record<string, unknown> {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload);
}
