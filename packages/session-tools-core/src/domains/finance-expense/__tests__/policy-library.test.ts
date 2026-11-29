import { describe, expect, it } from 'bun:test';
import {
  loadPolicyDocuments,
  lookupPolicy,
} from '../knowledge/policy-library.ts';

const fixedCurrentTime = new Date('2026-11-29T00:00:00Z');

function lookupWithFixedTime(query: string) {
  return lookupPolicy(query, undefined, () => fixedCurrentTime);
}

describe('policy library retrieval', () => {
  it('loads every policy markdown document with a version', () => {
    const policyDocuments = loadPolicyDocuments();

    expect(policyDocuments).toHaveLength(6);
    expect(policyDocuments.every(policyDocument => policyDocument.version.length > 0)).toBe(true);
  });

  it('ranks the current accommodation clause above the expired version', () => {
    const policyHits = lookupWithFixedTime('住宿');

    expect(policyHits).toHaveLength(2);
    expect(policyHits[0].clause_id).toBe('POL-TRAVEL-001');
    expect(policyHits[0].version).toBe('2026.1');
    expect(policyHits[1].version).toBe('2025.1');
    expect(policyHits[0].score).toBeGreaterThan(policyHits[1].score);
  });

  it('returns invoice policy hits with clause id and version', () => {
    const policyHits = lookupWithFixedTime('发票 税号');

    expect(policyHits.length).toBeGreaterThan(0);
    expect(policyHits[0].clause_id).toBe('POL-INVOICE-001');
    expect(policyHits[0].version).toBe('2026.1');
    expect(policyHits[0].text).toContain('发票');
  });

  it('returns an empty list when no clause matches the query', () => {
    expect(lookupWithFixedTime('不存在的条款')).toEqual([]);
  });
});
