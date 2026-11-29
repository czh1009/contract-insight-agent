import { afterAll, describe, expect, it } from 'bun:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildBenchmarkReport, writeBenchmarkReport } from '../eval/report.ts';

const fixedCurrentTime = new Date('2026-11-29T12:00:00Z');
const temporaryDirectoryPath = mkdtempSync(join(tmpdir(), 'finance-eval-report-'));

afterAll(() => {
  rmSync(temporaryDirectoryPath, { recursive: true, force: true });
});

describe('finance benchmark report', () => {
  it('builds a passing synthetic report', async () => {
    const report = await buildBenchmarkReport(() => fixedCurrentTime);

    expect(report.dataset).toBe('synthetic');
    expect(report.generated_at).toBe('2026-11-29T12:00:00.000Z');
    expect(report.passed).toBe(true);
    expect(report.failures).toEqual([]);
    expect(report.metrics.dataset).toBe('synthetic');

    for (const detectionRate of Object.values(report.metrics.detection_rate)) {
      expect(detectionRate).toBe(1);
    }
  });

  it('writes the report to disk', async () => {
    const reportPath = join(temporaryDirectoryPath, 'eval-report.json');
    const writeResult = await writeBenchmarkReport(reportPath, () => fixedCurrentTime);
    const parsedReport: unknown = JSON.parse(readFileSync(reportPath, 'utf8'));

    expect(writeResult.reportPath).toBe(reportPath);
    expect(parsedReport).toEqual(writeResult.report);
  });

  it('produces identical metrics and failures across three runs', async () => {
    const firstRun = await buildBenchmarkReport(() => fixedCurrentTime);
    const secondRun = await buildBenchmarkReport(() => fixedCurrentTime);
    const thirdRun = await buildBenchmarkReport(() => fixedCurrentTime);

    expect(secondRun.metrics).toEqual(firstRun.metrics);
    expect(thirdRun.metrics).toEqual(firstRun.metrics);
    expect(secondRun.failures).toEqual(firstRun.failures);
    expect(thirdRun.failures).toEqual(firstRun.failures);
  });
});
