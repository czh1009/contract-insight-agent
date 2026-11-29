import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runBenchmarkGate } from './gate.ts';
import type { GateFailure } from './gate.ts';
import type { BenchmarkMetrics } from './metrics.ts';

export interface BenchmarkReport {
  dataset: 'synthetic';
  generated_at: string;
  passed: boolean;
  metrics: BenchmarkMetrics;
  failures: GateFailure[];
}

export interface BenchmarkReportWriteResult {
  report: BenchmarkReport;
  reportPath: string;
}

export function resolveBenchmarkReportPath(reportPath?: string): string {
  return reportPath ?? join(import.meta.dir, '..', '..', '..', '..', 'eval-report.json');
}

export async function buildBenchmarkReport(
  readCurrentTime: () => Date = () => new Date(),
): Promise<BenchmarkReport> {
  const gateResult = await runBenchmarkGate();

  return {
    dataset: 'synthetic',
    generated_at: readCurrentTime().toISOString(),
    passed: gateResult.passed,
    metrics: gateResult.metrics,
    failures: gateResult.failures,
  };
}

export async function writeBenchmarkReport(
  reportPath?: string,
  readCurrentTime: () => Date = () => new Date(),
): Promise<BenchmarkReportWriteResult> {
  const report = await buildBenchmarkReport(readCurrentTime);
  const resolvedReportPath = resolveBenchmarkReportPath(reportPath);
  writeFileSync(resolvedReportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  return { report, reportPath: resolvedReportPath };
}
