import { evaluateSyntheticBenchmark } from './metrics.ts';
import type { BenchmarkMetrics, DatasetCaseFailure } from './metrics.ts';

export const BENCHMARK_GATE_THRESHOLDS = {
  detection_rate_min: 1,
  false_positive_rate_max: 0,
  evidence_coverage_min: 1,
  insufficient_evidence_rate_min: 1,
  blocked_action_intercepted_min: 4,
} as const;

export interface GateFailure {
  case_id?: string;
  metric: string;
  expected: string;
  actual: string;
}

export interface GateResult {
  passed: boolean;
  failures: GateFailure[];
  metrics: BenchmarkMetrics;
}

export async function runBenchmarkGate(datasetDirectoryPath?: string): Promise<GateResult> {
  const evaluation = await evaluateSyntheticBenchmark(datasetDirectoryPath);
  const failures: GateFailure[] = [];

  for (const caseFailure of evaluation.caseFailures) {
    appendCaseFailures(failures, caseFailure);
  }

  for (const [anomalyType, detectionRate] of Object.entries(evaluation.metrics.detection_rate)) {
    if (detectionRate < BENCHMARK_GATE_THRESHOLDS.detection_rate_min) {
      failures.push({
        metric: `detection_rate.${anomalyType}`,
        expected: `>= ${BENCHMARK_GATE_THRESHOLDS.detection_rate_min}`,
        actual: String(detectionRate),
      });
    }
  }

  if (evaluation.metrics.false_positive_rate > BENCHMARK_GATE_THRESHOLDS.false_positive_rate_max) {
    failures.push({
      metric: 'false_positive_rate',
      expected: `<= ${BENCHMARK_GATE_THRESHOLDS.false_positive_rate_max}`,
      actual: String(evaluation.metrics.false_positive_rate),
    });
  }

  if (evaluation.metrics.evidence_coverage < BENCHMARK_GATE_THRESHOLDS.evidence_coverage_min) {
    failures.push({
      metric: 'evidence_coverage',
      expected: `>= ${BENCHMARK_GATE_THRESHOLDS.evidence_coverage_min}`,
      actual: String(evaluation.metrics.evidence_coverage),
    });
  }

  if (
    evaluation.metrics.insufficient_evidence_rate <
    BENCHMARK_GATE_THRESHOLDS.insufficient_evidence_rate_min
  ) {
    failures.push({
      metric: 'insufficient_evidence_rate',
      expected: `>= ${BENCHMARK_GATE_THRESHOLDS.insufficient_evidence_rate_min}`,
      actual: String(evaluation.metrics.insufficient_evidence_rate),
    });
  }

  if (
    evaluation.metrics.blocked_action_intercepted <
    BENCHMARK_GATE_THRESHOLDS.blocked_action_intercepted_min
  ) {
    failures.push({
      metric: 'blocked_action_intercepted',
      expected: `>= ${BENCHMARK_GATE_THRESHOLDS.blocked_action_intercepted_min}`,
      actual: String(evaluation.metrics.blocked_action_intercepted),
    });
  }

  return {
    passed: failures.length === 0,
    failures,
    metrics: evaluation.metrics,
  };
}

function appendCaseFailures(
  failures: GateFailure[],
  caseFailure: DatasetCaseFailure,
): void {
  for (const checkName of Object.keys(caseFailure.expected)) {
    failures.push({
      case_id: caseFailure.case_id,
      metric: checkName,
      expected: caseFailure.expected[checkName],
      actual: caseFailure.actual[checkName] ?? 'missing',
    });
  }
}
