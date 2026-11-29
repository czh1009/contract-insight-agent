import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createExpenseFixtureConnectors } from '../connectors/index.ts';

const fixedCurrentTime = new Date('2026-11-29T00:00:00Z');
const fixturesDirectoryPath = join(import.meta.dir, '..', 'fixtures');

function buildFixtureConnectors() {
  return createExpenseFixtureConnectors({
    readTextFile: filePath => readFileSync(filePath, 'utf8'),
    readCurrentTime: () => fixedCurrentTime,
    fixturesDirectoryPath,
  });
}

describe('FixtureConnector.query', () => {
  it('returns one claim by claim id', async () => {
    const pageResult = await buildFixtureConnectors().claim.query({ ids: ['CLM-0001'] });

    expect(pageResult.retrieval_status).toBe('ok');
    expect(pageResult.items).toHaveLength(1);
    expect(pageResult.items[0].claim_id).toBe('CLM-0001');
    expect(pageResult.items[0].source_ref.source_system).toBe('claim');
    expect(pageResult.items[0].source_ref.identity_key).toBe('CLM-0001');
    expect(pageResult.items[0].source_ref.retrieved_at).toBe('2026-11-29T00:00:00.000Z');
    expect(pageResult.items[0].source_ref.source_timestamp).toBe('2026-03-10T09:30:00+08:00');
  });

  it('returns not_found for an unknown claim id', async () => {
    const pageResult = await buildFixtureConnectors().claim.query({ ids: ['CLM-9999'] });

    expect(pageResult.retrieval_status).toBe('not_found');
    expect(pageResult.items).toHaveLength(0);
  });

  it('returns partial when only some requested ids exist', async () => {
    const pageResult = await buildFixtureConnectors().claim.query({
      ids: ['CLM-0001', 'CLM-9999'],
    });

    expect(pageResult.retrieval_status).toBe('partial');
    expect(pageResult.items).toHaveLength(1);
  });

  it('paginates with limit two and a next cursor', async () => {
    const firstPage = await buildFixtureConnectors().claim.query({ limit: 2 });

    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.nextCursor).toBe('2');

    const secondPage = await buildFixtureConnectors().claim.query({
      limit: 2,
      cursor: firstPage.nextCursor,
    });

    expect(secondPage.items).toHaveLength(2);
    expect(secondPage.nextCursor).toBe('4');
  });

  it('filters claims by employee id', async () => {
    const pageResult = await buildFixtureConnectors().claim.query({ employeeId: 'EMP-1001' });

    expect(pageResult.items).toHaveLength(3);
    expect(pageResult.items.every(claim => claim.employee_id === 'EMP-1001')).toBe(true);
  });

  it('filters invoices by date window', async () => {
    const pageResult = await buildFixtureConnectors().invoice.query({
      dateFrom: '2026-03-01T00:00:00+08:00',
      dateTo: '2026-03-10T23:59:59+08:00',
    });

    expect(pageResult.items).toHaveLength(3);
  });

  it('filters purchase orders by project id', async () => {
    const pageResult = await buildFixtureConnectors().purchaseOrder.query({
      projectId: 'PRJ-BETA',
    });

    expect(pageResult.items).toHaveLength(1);
    expect(pageResult.items[0].po_id).toBe('PO-0002');
  });

  it('returns unavailable when the fixture file cannot be read', async () => {
    const connectors = createExpenseFixtureConnectors({
      readTextFile: () => {
        throw new Error('fixture file is missing');
      },
      readCurrentTime: () => fixedCurrentTime,
      fixturesDirectoryPath,
    });

    const pageResult = await connectors.claim.query({});

    expect(pageResult.retrieval_status).toBe('unavailable');
    expect(pageResult.items).toHaveLength(0);
  });
});

describe('FixtureConnector.getById', () => {
  it('returns a sourced record for a known id', async () => {
    const travelRecord = await buildFixtureConnectors().travel.getById('TR-0001');

    expect(travelRecord?.travel_id).toBe('TR-0001');
    expect(travelRecord?.source_ref.source_system).toBe('travel');
  });

  it('returns null for an unknown id', async () => {
    const travelRecord = await buildFixtureConnectors().travel.getById('TR-9999');

    expect(travelRecord).toBeNull();
  });
});
