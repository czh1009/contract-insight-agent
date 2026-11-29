import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateSkillContent } from '../../../validation.ts';
import { installFinanceSkill } from '../cli/install-skill.ts';

let workspacePath = '';

beforeEach(() => {
  workspacePath = mkdtempSync(join(tmpdir(), 'finance-skill-install-'));
});

afterEach(() => {
  rmSync(workspacePath, { recursive: true, force: true });
});

describe('finance skill installer', () => {
  it('installs the validated skill into the workspace skills directory', () => {
    const installResult = installFinanceSkill({ workspacePath });
    const expectedPath = join(workspacePath, 'skills', 'finance-expense-review', 'SKILL.md');

    expect(installResult.installed).toBe(true);
    expect(installResult.status).toBe('installed');
    expect(installResult.targetPath).toBe(expectedPath);
    expect(existsSync(expectedPath)).toBe(true);

    const installedContent = readFileSync(expectedPath, 'utf8');
    expect(validateSkillContent(installedContent, 'finance-expense-review').valid).toBe(true);
    expect(installedContent).toContain('## Step 10 Reviewer');
  });

  it('fails without writing when the source skill is invalid', () => {
    const installResult = installFinanceSkill({
      workspacePath,
      skillSourcePath: join(workspacePath, 'missing-skill.md'),
    });

    expect(installResult.installed).toBe(false);
    expect(installResult.status).toBe('source-unavailable');
    expect(existsSync(join(workspacePath, 'skills'))).toBe(false);
  });

  it('does not rewrite an identical installed skill', () => {
    const firstInstall = installFinanceSkill({ workspacePath });
    const secondInstall = installFinanceSkill({ workspacePath });

    expect(firstInstall.status).toBe('installed');
    expect(secondInstall.installed).toBe(false);
    expect(secondInstall.status).toBe('already-installed');
    expect(secondInstall.errors).toEqual([]);
  });

  it('preserves a user-modified installed skill', () => {
    const firstInstall = installFinanceSkill({ workspacePath });
    const userContent = `${readFileSync(firstInstall.targetPath, 'utf8')}\n\nUser note.\n`;
    writeFileSync(firstInstall.targetPath, userContent, 'utf8');

    const secondInstall = installFinanceSkill({ workspacePath });

    expect(secondInstall.installed).toBe(false);
    expect(secondInstall.status).toBe('user-modified');
    expect(readFileSync(firstInstall.targetPath, 'utf8')).toBe(userContent);
  });
});
