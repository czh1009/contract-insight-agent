import type { CheckResult } from '../schema/common.ts';
import {
  buildClaimEvidence,
  buildContractEvidence,
  buildFailResult,
  buildInsufficientEvidenceResult,
  buildPassResult,
} from './index.ts';
import type { RuleInput } from './index.ts';

export function checkCrossProject(ruleInput: RuleInput): CheckResult {
  const { claim, contract } = ruleInput;

  if (!claim.contract_id) {
    return buildInsufficientEvidenceResult(
      'cross_project',
      'claim has no contract to compare',
      [buildClaimEvidence(claim, 'contract_id')],
    );
  }

  if (!contract) {
    return buildInsufficientEvidenceResult(
      'cross_project',
      `contract ${claim.contract_id} is missing`,
      [buildClaimEvidence(claim, 'contract_id')],
    );
  }

  if (!contract.project_id) {
    return buildInsufficientEvidenceResult(
      'cross_project',
      'contract project is missing',
      [buildContractEvidence(contract, 'project_id')],
    );
  }

  if (contract.project_id !== claim.project_id) {
    return buildFailResult(
      'cross_project',
      'contract project differs from the claim project',
      [
        buildClaimEvidence(claim, 'project_id'),
        buildContractEvidence(contract, 'project_id'),
      ],
      claim.project_id,
      contract.project_id,
    );
  }

  return buildPassResult('cross_project', 'contract project equals the claim project');
}
