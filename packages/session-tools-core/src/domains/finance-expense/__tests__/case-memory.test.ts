import { afterAll, describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  appendCaseRecord,
  findSimilarCases,
  loadCaseRecords,
} from '../knowledge/case-memory.ts';

const tempDirectoryPath = mkdtempSync(join(tmpdir(), 'finance-case-memory-'));

afterAll(() => {
  rmSync(tempDirectoryPath, { recursive: true, force: true });
});

describe('case memory retrieval', () => {
  it('loads all synthetic case records', () => {
    const caseRecords = loadCaseRecords();

    expect(caseRecords).toHaveLength(10);
    expect(caseRecords.every(caseRecord => caseRecord.case_id.length > 0)).toBe(true);
  });

  it('orders duplicate cases by document key matches and recent case id', () => {
    const similarCases = findSimilarCases('duplicate', {
      claim_id: 'CLM-0002',
      invoice_no: 'INV-0003',
    });

    expect(similarCases.map(caseRecord => caseRecord.case_id)).toEqual([
      'CASE-2026-009',
      'CASE-2026-001',
      'CASE-2026-010',
    ]);
  });

  it('returns the split case that matches employee, project and date', () => {
    const similarCases = findSimilarCases('split', {
      employee_id: 'EMP-1004',
      project_id: 'PRJ-DELTA',
      expense_date: '2026-03-15',
    });

    expect(similarCases.map(caseRecord => caseRecord.case_id)).toEqual(['CASE-2026-003']);
  });

  it('returns no cases when no document key matches', () => {
    const similarCases = findSimilarCases('duplicate', { unknown_key: 'UNKNOWN' });

    expect(similarCases).toEqual([]);
  });

  it('appends a human concluded case and reads it back', () => {
    const casesFilePath = join(tempDirectoryPath, 'cases.jsonl');
    const sourceCase = loadCaseRecords()[0];

    appendCaseRecord(casesFilePath, { ...sourceCase, case_id: 'CASE-2026-011' });

    const appendedCases = loadCaseRecords(casesFilePath);
    expect(appendedCases).toHaveLength(1);
    expect(appendedCases[0].case_id).toBe('CASE-2026-011');
  });
});
