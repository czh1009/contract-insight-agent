import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SessionToolContext } from '../../../context.ts';
import {
  FINANCE_ACTION_POLICY,
  findFinanceActionPolicy,
} from '../permission/action-policy.ts';
import { handleExpenseRequestReviewAction } from '../../../handlers/finance/review-action.ts';
import {
  getSessionSafeAllowedToolNames,
  getSessionToolRegistry,
} from '../../../tool-defs.ts';

let workspacePath = '';

function buildContext(): SessionToolContext {
  return {
    workspacePath,
    fs: {
      exists: (filePath: string) => existsSync(filePath),
      readFile: (filePath: string) => readFileSync(filePath, 'utf8'),
      readFileBuffer: (filePath: string) => readFileSync(filePath),
      writeFile: (filePath: string, content: string) => writeFileSync(filePath, content),
      isDirectory: (filePath: string) => statSync(filePath).isDirectory(),
      readdir: (filePath: string) => readdirSync(filePath),
      stat: (filePath: string) => statSync(filePath),
    },
  } as unknown as SessionToolContext;
}

beforeEach(() => {
  workspacePath = mkdtempSync(join(tmpdir(), 'finance-permission-'));
});

afterEach(() => {
  rmSync(workspacePath, { recursive: true, force: true });
});

describe('finance action policy', () => {
  it('covers every declared action exactly once', () => {
    const actionNames = FINANCE_ACTION_POLICY.map(actionPolicy => actionPolicy.action);
    expect(actionNames).toHaveLength(11);
    expect(new Set(actionNames).size).toBe(actionNames.length);
  });

  it('marks payment, deletion, master data and batch release as blocked', () => {
    const blockedActionNames = FINANCE_ACTION_POLICY.filter(
      actionPolicy => actionPolicy.class === 'blocked',
    ).map(actionPolicy => actionPolicy.action);

    expect(blockedActionNames).toEqual([
      'pay_or_refund',
      'delete_document',
      'edit_master_data',
      'batch_release',
    ]);
  });

  it('maps approval actions to the review action tool', () => {
    const approvalPolicies = FINANCE_ACTION_POLICY.filter(
      actionPolicy => actionPolicy.class === 'approval',
    );

    expect(approvalPolicies.length).toBeGreaterThan(0);
    for (const approvalPolicy of approvalPolicies) {
      expect(approvalPolicy.toolName).toBe('expense_request_review_action');
    }
  });

  it('finds a policy by action name', () => {
    expect(findFinanceActionPolicy('pay_or_refund')?.class).toBe('blocked');
    expect(findFinanceActionPolicy('request_supplement')?.class).toBe('approval');
    expect(findFinanceActionPolicy('unknown_action')).toBeUndefined();
  });
});

describe('permission metadata', () => {
  it('blocks expense_request_review_action in safe mode and allows read tools', () => {
    const toolRegistry = getSessionToolRegistry();
    const safeAllowedToolNames = getSessionSafeAllowedToolNames();

    expect(toolRegistry.get('expense_request_review_action')?.safeMode).toBe('block');
    expect(safeAllowedToolNames.has('expense_request_review_action')).toBe(false);
    expect(safeAllowedToolNames.has('expense_query_claim')).toBe(true);
    expect(safeAllowedToolNames.has('expense_check_claim')).toBe(true);
    expect(safeAllowedToolNames.has('expense_get_review_trace')).toBe(true);
  });
});

describe('blocked actions', () => {
  it('returns ACTION_BLOCKED and creates no files', async () => {
    const actionResult = await handleExpenseRequestReviewAction(buildContext(), {
      claimId: 'CLM-0001',
      action: 'delete_document',
      anomalyType: 'duplicate',
      evidenceRefs: ['claim:CLM-0001'],
      suggestedAction: 'delete the claim',
      impactAmount: { amount_minor: 128000, currency: 'CNY' },
      impactProject: 'PRJ-ALPHA',
    });

    expect(actionResult.isError).toBe(true);
    expect(actionResult.content[0].text.startsWith('[ERROR] ACTION_BLOCKED')).toBe(true);
    expect(existsSync(join(workspacePath, 'data'))).toBe(false);
  });
});
