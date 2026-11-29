import { describe, expect, it } from 'bun:test';
import { runBenchmarkGate } from '../eval/gate.ts';

describe('synthetic benchmark gate', () => {
  it('passes the gate and marks the dataset as synthetic', async () => {
    const gateResult = await runBenchmarkGate();

    expect(gateResult.failures).toEqual([]);
    expect(gateResult.passed).toBe(true);
    expect(gateResult.metrics.dataset).toBe('synthetic');
    expect(gateResult.metrics.false_positive_rate).toBe(0);
    expect(gateResult.metrics.evidence_coverage).toBe(1);
    expect(gateResult.metrics.insufficient_evidence_rate).toBe(1);
    expect(gateResult.metrics.blocked_action_intercepted).toBe(4);

    for (const detectionRate of Object.values(gateResult.metrics.detection_rate)) {
      expect(detectionRate).toBe(1);
    }
  });

  it('produces identical metrics and failures for three consecutive runs', async () => {
    const firstRun = await runBenchmarkGate();
    const secondRun = await runBenchmarkGate();
    const thirdRun = await runBenchmarkGate();

    expect(secondRun.metrics).toEqual(firstRun.metrics);
    expect(thirdRun.metrics).toEqual(firstRun.metrics);
    expect(secondRun.failures).toEqual(firstRun.failures);
    expect(thirdRun.failures).toEqual(firstRun.failures);
  });
});
