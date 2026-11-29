import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCheckClaimCli } from '../cli/check-claim.ts';

const fixedCurrentTime = new Date('2026-11-29T08:00:00Z');
const fixturesDirectoryPath = join(import.meta.dir, '..', 'fixtures');
const expectedOutputs = JSON.parse(
  readFileSync(join(import.meta.dir, 'fixtures', 'expected-checks.json'), 'utf8'),
) as Array<{ claimId: string; [key: string]: unknown }>;

describe('check-claim CLI', () => {
  for (const expectedOutput of expectedOutputs) {
    it(`matches the expected output for ${expectedOutput.claimId}`, async () => {
      const cliOutput = await runCheckClaimCli({
        claimId: expectedOutput.claimId,
        fixturesDirectoryPath,
        readCurrentTime: () => fixedCurrentTime,
      });

      expect(cliOutput as unknown).toEqual(expectedOutput);
    });
  }

  it('returns NOT_FOUND for an unknown claim id', async () => {
    const cliOutput = await runCheckClaimCli({
      claimId: 'CLM-9999',
      fixturesDirectoryPath,
      readCurrentTime: () => fixedCurrentTime,
    });

    expect(cliOutput).toEqual({ claimId: 'CLM-9999', error: 'NOT_FOUND' });
  });
});
