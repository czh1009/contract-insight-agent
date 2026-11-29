import { afterEach, describe, expect, it } from 'bun:test';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createExpenseFixtureConnectors,
  EXPENSE_FIXTURES_DIRECTORY_ENV,
  EXPENSE_FIXTURE_FILE_NAMES,
  inspectExpenseFixtures,
  resolveExpenseFixturesDirectoryPath,
} from '../connectors/index.ts';

const fixedCurrentTime = new Date('2026-11-29T00:00:00Z');
const sourceFixturesDirectoryPath = join(import.meta.dir, '..', 'fixtures');
const temporaryDirectories: string[] = [];
const originalEnvironmentPath = process.env[EXPENSE_FIXTURES_DIRECTORY_ENV];

function buildTemporaryDirectory(): string {
  const directoryPath = mkdtempSync(join(tmpdir(), 'finance-fixtures-'));
  temporaryDirectories.push(directoryPath);
  return directoryPath;
}

afterEach(() => {
  if (originalEnvironmentPath === undefined) {
    delete process.env[EXPENSE_FIXTURES_DIRECTORY_ENV];
  } else {
    process.env[EXPENSE_FIXTURES_DIRECTORY_ENV] = originalEnvironmentPath;
  }
  for (const directoryPath of temporaryDirectories.splice(0)) {
    rmSync(directoryPath, { recursive: true, force: true });
  }
});

describe('expense fixture path resolution', () => {
  it('resolves the module relative fixtures in the development layout', () => {
    const availability = inspectExpenseFixtures();

    expect(availability.available).toBe(true);
    expect(availability.missingFileNames).toEqual([]);
    expect(existsSync(join(resolveExpenseFixturesDirectoryPath(), 'claims.json'))).toBe(true);
  });

  it('uses the environment override for a packaged layout', async () => {
    const packagedDirectoryPath = buildTemporaryDirectory();
    for (const fileName of EXPENSE_FIXTURE_FILE_NAMES) {
      copyFileSync(
        join(sourceFixturesDirectoryPath, fileName),
        join(packagedDirectoryPath, fileName),
      );
    }
    process.env[EXPENSE_FIXTURES_DIRECTORY_ENV] = packagedDirectoryPath;

    const availability = inspectExpenseFixtures();
    expect(availability.directoryPath).toBe(packagedDirectoryPath);
    expect(availability.available).toBe(true);

    const connectors = createExpenseFixtureConnectors({
      readTextFile: filePath => readFileSync(filePath, 'utf8'),
      readCurrentTime: () => fixedCurrentTime,
    });
    const pageResult = await connectors.claim.query({ ids: ['CLM-0001'] });

    expect(pageResult.retrieval_status).toBe('ok');
    expect(pageResult.items[0].claim_id).toBe('CLM-0001');
  });

  it('prefers an explicit path over the environment override', () => {
    process.env[EXPENSE_FIXTURES_DIRECTORY_ENV] = join(
      tmpdir(),
      'missing-expense-fixtures',
    );

    const availability = inspectExpenseFixtures(sourceFixturesDirectoryPath);

    expect(availability.directoryPath).toBe(sourceFixturesDirectoryPath);
    expect(availability.available).toBe(true);
  });

  it('reports missing fixture files for an incomplete packaged layout', () => {
    const emptyDirectoryPath = buildTemporaryDirectory();

    const availability = inspectExpenseFixtures(emptyDirectoryPath);

    expect(availability.available).toBe(false);
    expect(availability.missingFileNames).toEqual([...EXPENSE_FIXTURE_FILE_NAMES]);
  });
});
