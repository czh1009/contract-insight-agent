import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createExpenseFixtureConnectors } from '../../connectors/index.ts';
import { loadClaimReviewInput } from '../../review/verdict.ts';
import type { RuleInput } from '../../rules/index.ts';
import { checkAmountConsistency } from '../../rules/amount.ts';
import { checkTimelineConsistency } from '../../rules/timeline.ts';
import { checkPurchaseOrderMatch } from '../../rules/po-match.ts';
import {
  checkApprovalChain,
  checkPersonOrgAttribution,
} from '../../rules/person-org.ts';

const fixedCurrentTime = new Date('2026-11-29T08:00:00Z');
const fixturesDirectoryPath = join(import.meta.dir, '..', '..', 'fixtures');

async function loadRuleInput(claimId: string): Promise<RuleInput> {
  const connectors = createExpenseFixtureConnectors({
    readTextFile: filePath => readFileSync(filePath, 'utf8'),
    readCurrentTime: () => fixedCurrentTime,
    fixturesDirectoryPath,
  });
  const ruleInput = await loadClaimReviewInput(claimId, connectors);
  if (!ruleInput) {
    throw new Error(`fixture claim ${claimId} is missing`);
  }
  return ruleInput;
}

describe('checkAmountConsistency', () => {
  it('passes when the claim matches invoices and the purchase order', async () => {
    const checkResult = checkAmountConsistency(await loadRuleInput('CLM-0001'));

    expect(checkResult.status).toBe('pass');
  });

  it('fails when the claim amount differs from the invoice total', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.claim.amount.amount_minor = 1;

    const checkResult = checkAmountConsistency(ruleInput);

    expect(checkResult.status).toBe('fail');
    expect(checkResult.evidence.length).toBeGreaterThan(0);
  });

  it('returns insufficient_evidence when invoices are missing', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.invoices = [];

    const checkResult = checkAmountConsistency(ruleInput);

    expect(checkResult.status).toBe('insufficient_evidence');
  });
});

describe('checkTimelineConsistency', () => {
  it('passes when expense, invoice, contract and travel dates agree', async () => {
    const checkResult = checkTimelineConsistency(await loadRuleInput('CLM-0003'));

    expect(checkResult.status).toBe('pass');
  });

  it('fails when an invoice is issued before the expense date', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.invoices[0].issued_at = '2026-03-01T09:00:00+08:00';

    const checkResult = checkTimelineConsistency(ruleInput);

    expect(checkResult.status).toBe('fail');
    expect(checkResult.evidence.length).toBeGreaterThan(0);
  });

  it('returns insufficient_evidence when invoices are missing', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.invoices = [];

    const checkResult = checkTimelineConsistency(ruleInput);

    expect(checkResult.status).toBe('insufficient_evidence');
  });
});

describe('checkPurchaseOrderMatch', () => {
  it('passes when the purchase order matches the claim', async () => {
    const checkResult = checkPurchaseOrderMatch(await loadRuleInput('CLM-0001'));

    expect(checkResult.status).toBe('pass');
  });

  it('fails when the purchase order amount differs from the claim', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    if (ruleInput.purchaseOrder) {
      ruleInput.purchaseOrder.amount.amount_minor = 1;
    }

    const checkResult = checkPurchaseOrderMatch(ruleInput);

    expect(checkResult.status).toBe('fail');
  });

  it('returns insufficient_evidence when the referenced purchase order is missing', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.purchaseOrder = undefined;

    const checkResult = checkPurchaseOrderMatch(ruleInput);

    expect(checkResult.status).toBe('insufficient_evidence');
  });
});

describe('checkPersonOrgAttribution', () => {
  it('passes when the employee and cost center belong to the project', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.projectMembership = {
      projectId: 'PRJ-ALPHA',
      employeeIds: ['EMP-1001', 'EMP-1002'],
      costCenterId: 'CC-RD-01',
    };

    const checkResult = checkPersonOrgAttribution(ruleInput);

    expect(checkResult.status).toBe('pass');
  });

  it('fails when the employee is not a project member', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.projectMembership = {
      projectId: 'PRJ-ALPHA',
      employeeIds: ['EMP-2002'],
      costCenterId: 'CC-RD-01',
    };

    const checkResult = checkPersonOrgAttribution(ruleInput);

    expect(checkResult.status).toBe('fail');
    expect(checkResult.evidence.length).toBeGreaterThan(0);
  });

  it('returns insufficient_evidence when the membership table is missing', async () => {
    const checkResult = checkPersonOrgAttribution(await loadRuleInput('CLM-0001'));

    expect(checkResult.status).toBe('insufficient_evidence');
  });
});

describe('checkApprovalChain', () => {
  it('passes when levels match the amount threshold', async () => {
    const checkResult = checkApprovalChain(await loadRuleInput('CLM-0001'));

    expect(checkResult.status).toBe('pass');
  });

  it('fails when a high amount has only one approval level', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.claim.approval_chain = [ruleInput.claim.approval_chain[0]];

    const checkResult = checkApprovalChain(ruleInput);

    expect(checkResult.status).toBe('fail');
  });

  it('returns insufficient_evidence when the approval chain is empty', async () => {
    const ruleInput = await loadRuleInput('CLM-0001');
    ruleInput.claim.approval_chain = [];

    const checkResult = checkApprovalChain(ruleInput);

    expect(checkResult.status).toBe('insufficient_evidence');
  });
});
