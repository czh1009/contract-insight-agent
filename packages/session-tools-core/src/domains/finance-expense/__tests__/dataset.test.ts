import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createExpenseFixtureConnectors } from '../connectors/index.ts';
import { runChecks } from '../review/verdict.ts';
import type { SupportedCheckName } from '../review/verdict.ts';
import {
  buildRuleInputForDatasetRow,
  loadSyntheticDataset,
  SyntheticDatasetRowSchema,
} from '../eval/metrics.ts';

const fixedCurrentTime = new Date('2026-11-29T08:00:00Z');
const fixturesDirectoryPath = join(import.meta.dir, '..', 'fixtures');
const datasetRows = loadSyntheticDataset();

const fixtureClaims = JSON.parse(
  readFileSync(join(fixturesDirectoryPath, 'claims.json'), 'utf8'),
) as Array<{ claim_id: string }>;
const fixtureInvoices = JSON.parse(
  readFileSync(join(fixturesDirectoryPath, 'invoices.json'), 'utf8'),
) as Array<{ invoice_no: string }>;

function buildFixtureConnectors() {
  return createExpenseFixtureConnectors({
    readTextFile: filePath => readFileSync(filePath, 'utf8'),
    readCurrentTime: () => fixedCurrentTime,
    fixturesDirectoryPath,
  });
}

describe('synthetic anomaly dataset', () => {
  it('loads fifty rows with ten rows per anomaly type', () => {
    expect(datasetRows).toHaveLength(50);

    for (const anomalyType of [
      'duplicate',
      'split',
      'fake_invoice',
      'over_budget',
      'cross_project',
    ]) {
      const anomalyRows = datasetRows.filter(row => row.anomaly_type === anomalyType);
      expect(anomalyRows).toHaveLength(10);
    }
  });

  it('validates every row against the dataset schema', () => {
    for (const datasetRow of datasetRows) {
      expect(SyntheticDatasetRowSchema.safeParse(datasetRow).success).toBe(true);
    }
  });

  it('references claims and invoices that exist in fixtures', () => {
    const claimIds = new Set(fixtureClaims.map(claim => claim.claim_id));
    const invoiceNos = new Set(fixtureInvoices.map(invoice => invoice.invoice_no));

    for (const datasetRow of datasetRows) {
      for (const claimId of datasetRow.documents.claimIds) {
        expect(claimIds.has(claimId)).toBe(true);
      }
      for (const invoiceNo of datasetRow.documents.invoiceNos ?? []) {
        expect(invoiceNos.has(invoiceNo)).toBe(true);
      }
    }
  });

  it('runs every row through runChecks without throwing', async () => {
    const connectors = buildFixtureConnectors();

    for (const datasetRow of datasetRows) {
      const ruleInput = await buildRuleInputForDatasetRow(datasetRow, connectors);
      const expectedCheckNames = Object.keys(datasetRow.expected) as SupportedCheckName[];
      expect(() =>
        runChecks(ruleInput, expectedCheckNames, () => fixedCurrentTime),
      ).not.toThrow();
    }
  });
});
