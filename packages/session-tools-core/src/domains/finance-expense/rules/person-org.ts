import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildPassResult,
} from './index.ts';
import type { RuleInput } from './index.ts';

export function checkPersonOrgAttribution(ruleInput: RuleInput): CheckResult {
  const { claim, projectMembership } = ruleInput;

  if (!projectMembership) {
    return buildInsufficientEvidenceResult(
      'person_org_attribution',
      'project membership table is missing',
      [buildClaimEvidence(claim, 'employee_id')],
    );
  }

  if (!projectMembership.employeeIds.includes(claim.employee_id)) {
    return buildFailResult(
      'person_org_attribution',
      'claim employee is not a member of the project',
      [buildClaimEvidence(claim, 'employee_id')],
      projectMembership.employeeIds.join(','),
      claim.employee_id,
    );
  }

  if (projectMembership.costCenterId !== claim.cost_center) {
    return buildFailResult(
      'person_org_attribution',
      'claim cost center differs from the project cost center',
      [buildClaimEvidence(claim, 'cost_center')],
      projectMembership.costCenterId,
      claim.cost_center,
    );
  }

  return buildPassResult(
    'person_org_attribution',
    'claim employee and cost center belong to the project',
  );
}

export function checkApprovalChain(ruleInput: RuleInput): CheckResult {
  const { claim } = ruleInput;

  if (claim.approval_chain.length === 0) {
    return buildInsufficientEvidenceResult(
      'approval_chain',
      'approval chain is empty',
      [buildClaimEvidence(claim, 'approval_chain')],
    );
  }

  const orderedSteps = [...claim.approval_chain].sort((leftStep, rightStep) => {
    return leftStep.level - rightStep.level;
  });

  const levelsAreSequential = orderedSteps.every((approvalStep, index) => {
    return approvalStep.level === index + 1;
  });

  if (!levelsAreSequential) {
    return buildFailResult(
      'approval_chain',
      'approval levels are not sequential from level 1',
      [buildClaimEvidence(claim, 'approval_chain')],
      '1..n',
      orderedSteps.map(approvalStep => String(approvalStep.level)).join(','),
    );
  }

  const amountThresholdMinor = ruleInput.approvalAmountThresholdMinor ?? 100000;
  const requiredLevelCount = claim.amount.amount_minor >= amountThresholdMinor ? 2 : 1;

  if (orderedSteps.length < requiredLevelCount) {
    return buildFailResult(
      'approval_chain',
      'approval chain has fewer levels than the amount threshold requires',
      [buildClaimEvidence(claim, 'approval_chain')],
      `level_count >= ${requiredLevelCount}`,
      String(orderedSteps.length),
    );
  }

  const timestampsAreAscending = orderedSteps.every((approvalStep, index) => {
    if (index === 0) {
      return true;
    }
    const previousStep = orderedSteps[index - 1];
    if (!previousStep) {
      return false;
    }
    return (
      Date.parse(approvalStep.approved_at) >= Date.parse(previousStep.approved_at)
    );
  });

  if (!timestampsAreAscending) {
    return buildFailResult(
      'approval_chain',
      'approval timestamps are not ascending',
      [buildClaimEvidence(claim, 'approval_chain')],
    );
  }

  return buildPassResult(
    'approval_chain',
    'approval levels and timestamps match the amount threshold',
  );
}
