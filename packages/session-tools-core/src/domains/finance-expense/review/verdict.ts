import type { CheckName, CheckResult, CheckStatus } from '../schema/common.ts';
import {
  aggregateCheckStatus,
  RULE_FUNCTIONS,
  SUPPORTED_CHECK_NAMES,
} from '../rules/index.ts';
import type { RuleInput, SupportedCheckName } from '../rules/index.ts';
import type { ExpenseFixtureConnectors } from '../connectors/index.ts';

export { SUPPORTED_CHECK_NAMES };
export type { SupportedCheckName };

export interface CheckClaimInput {
  claimId: string;
  checks?: CheckName[];
}

export interface CheckClaimOutput {
  claimId: string;
  results: CheckResult[];
  overall: CheckStatus;
  generated_at: string;
}

export function runChecks(
  ruleInput: RuleInput,
  selectedChecks?: SupportedCheckName[],
  readCurrentTime: () => Date = () => new Date(),
): CheckClaimOutput {
  const checksToRun =
    selectedChecks && selectedChecks.length > 0 ? selectedChecks : [...SUPPORTED_CHECK_NAMES];

  const results = checksToRun.map(checkName => RULE_FUNCTIONS[checkName](ruleInput));

  return {
    claimId: ruleInput.claim.claim_id,
    results,
    overall: aggregateCheckStatus(results),
    generated_at: readCurrentTime().toISOString(),
  };
}

const ORGANIZATION_TAX_ID = 'TAX-BUY-001';

export async function loadClaimReviewInput(
  claimId: string,
  connectors: ExpenseFixtureConnectors,
): Promise<RuleInput | null> {
  const claim = await connectors.claim.getById(claimId);
  if (!claim) {
    return null;
  }

  const claimPage = await connectors.claim.query({ limit: 100 });
  const relatedClaims = claimPage.items.filter(
    relatedClaim => relatedClaim.claim_id !== claim.claim_id,
  );
  const invoicePage = await connectors.invoice.query({ ids: claim.invoice_nos });
  const contract = claim.contract_id
    ? await connectors.contract.getById(claim.contract_id)
    : null;
  const purchaseOrder = claim.po_id
    ? await connectors.purchaseOrder.getById(claim.po_id)
    : null;
  const travel = claim.travel_id ? await connectors.travel.getById(claim.travel_id) : null;

  return {
    claim,
    invoices: invoicePage.items,
    contract: contract ?? undefined,
    purchaseOrder: purchaseOrder ?? undefined,
    travel: travel ?? undefined,
    relatedClaims,
    organizationTaxId: ORGANIZATION_TAX_ID,
  };
}
