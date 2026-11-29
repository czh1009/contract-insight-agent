import type { CheckResult } from '../schema/common.ts';
import { aggregateCheckStatus } from '../rules/index.ts';
import type { ReviewTrace } from './trace.ts';

export interface ReviewerInput {
  trace: ReviewTrace;
}

export interface ReviewerOutput {
  verdict: 'approve' | 'reject' | 'need_more_evidence';
  reasons: string[];
  asymmetric_evidence: boolean;
}

export function reviewTrace(reviewerInput: ReviewerInput): ReviewerOutput {
  const { trace } = reviewerInput;

  if (trace.checks.length === 0) {
    return {
      verdict: 'need_more_evidence',
      reasons: ['review trace has no check results'],
      asymmetric_evidence: false,
    };
  }

  const contradictionReasons = findContradictions(trace);
  if (contradictionReasons.length > 0) {
    return {
      verdict: 'reject',
      reasons: contradictionReasons,
      asymmetric_evidence: false,
    };
  }

  const failChecks = trace.checks.filter(checkResult => checkResult.status === 'fail');
  const missingEvidenceReasons = failChecks
    .filter(checkResult => checkResult.evidence.length === 0)
    .map(checkResult => `fail check ${checkResult.check} has no evidence`);

  if (missingEvidenceReasons.length > 0) {
    return {
      verdict: 'need_more_evidence',
      reasons: missingEvidenceReasons,
      asymmetric_evidence: false,
    };
  }

  const asymmetricEvidence = failChecks.some(hasSingleSidedEvidence);
  if (asymmetricEvidence) {
    return {
      verdict: 'need_more_evidence',
      reasons: ['fail evidence references only one document side'],
      asymmetric_evidence: true,
    };
  }

  const insufficientChecks = trace.checks.filter(
    checkResult => checkResult.status === 'insufficient_evidence',
  );
  if (insufficientChecks.length > 0) {
    return {
      verdict: 'need_more_evidence',
      reasons: insufficientChecks.map(
        checkResult => `check ${checkResult.check} has insufficient evidence`,
      ),
      asymmetric_evidence: false,
    };
  }

  return {
    verdict: 'approve',
    reasons: ['check results are consistent and evidence is complete'],
    asymmetric_evidence: false,
  };
}

function findContradictions(trace: ReviewTrace): string[] {
  const contradictionReasons: string[] = [];
  const aggregateStatus = aggregateCheckStatus(trace.checks);

  if (trace.conclusion.overall !== aggregateStatus) {
    contradictionReasons.push(
      'conclusion overall does not match the check result aggregate',
    );
  }

  for (const checkResult of trace.checks) {
    if (isContradictoryFail(checkResult)) {
      contradictionReasons.push(
        `fail check ${checkResult.check} has equal expected and actual values`,
      );
    }
  }

  return contradictionReasons;
}

function isContradictoryFail(checkResult: CheckResult): boolean {
  if (checkResult.status !== 'fail') {
    return false;
  }
  if (checkResult.expected === undefined || checkResult.actual === undefined) {
    return false;
  }
  return checkResult.expected === checkResult.actual;
}

function hasSingleSidedEvidence(checkResult: CheckResult): boolean {
  if (checkResult.evidence.length === 0) {
    return false;
  }
  const evidenceArtifacts = new Set(
    checkResult.evidence.map(evidenceRef => evidenceRef.artifact),
  );
  return evidenceArtifacts.size < 2;
}
