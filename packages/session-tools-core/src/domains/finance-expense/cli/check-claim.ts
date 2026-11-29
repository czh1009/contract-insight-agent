import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createExpenseFixtureConnectors } from '../connectors/index.ts';
import { loadClaimReviewInput, runChecks } from '../review/verdict.ts';
import type { CheckClaimOutput } from '../review/verdict.ts';

export interface CheckClaimCliOptions {
  claimId: string;
  fixturesDirectoryPath?: string;
  readCurrentTime?: () => Date;
}

export interface CheckClaimCliNotFound {
  claimId: string;
  error: 'NOT_FOUND';
}

export function readCliArgument(argv: string[], flagName: string): string | undefined {
  const flagIndex = argv.indexOf(flagName);
  if (flagIndex === -1) {
    return undefined;
  }
  return argv[flagIndex + 1];
}

export async function runCheckClaimCli(
  options: CheckClaimCliOptions,
): Promise<CheckClaimOutput | CheckClaimCliNotFound> {
  const fixturesDirectoryPath =
    options.fixturesDirectoryPath ?? join(import.meta.dir, '..', 'fixtures');

  const connectors = createExpenseFixtureConnectors({
    readTextFile: filePath => readFileSync(filePath, 'utf8'),
    readCurrentTime: options.readCurrentTime ?? (() => new Date()),
    fixturesDirectoryPath: resolve(fixturesDirectoryPath),
  });

  const ruleInput = await loadClaimReviewInput(options.claimId, connectors);
  if (!ruleInput) {
    return { claimId: options.claimId, error: 'NOT_FOUND' };
  }

  return runChecks(ruleInput, undefined, options.readCurrentTime);
}

if (import.meta.main) {
  const claimId = readCliArgument(process.argv, '--claim');
  const fixturesDirectoryPath = readCliArgument(process.argv, '--fixtures');

  if (!claimId) {
    console.error('Usage: bun run check-claim.ts --claim <claimId> [--fixtures <directory>]');
    process.exitCode = 2;
  } else {
    const cliResult = await runCheckClaimCli({
      claimId,
      fixturesDirectoryPath,
    });
    console.log(JSON.stringify(cliResult, null, 2));
    if ('error' in cliResult) {
      process.exitCode = 1;
    }
  }
}
