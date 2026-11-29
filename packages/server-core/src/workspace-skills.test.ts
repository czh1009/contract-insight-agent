import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureFinanceWorkspaceSkill } from './workspace-skills'

let workspacePath = ''

beforeEach(() => {
  workspacePath = mkdtempSync(join(tmpdir(), 'finance-workspace-skill-'))
})

afterEach(() => {
  rmSync(workspacePath, { recursive: true, force: true })
})

describe('ensureFinanceWorkspaceSkill', () => {
  it('installs the finance skill once and reports later runs as installed', () => {
    const firstOutcome = ensureFinanceWorkspaceSkill(workspacePath)
    const secondOutcome = ensureFinanceWorkspaceSkill(workspacePath)

    expect(firstOutcome.installed).toBe(true)
    expect(firstOutcome.status).toBe('installed')
    expect(secondOutcome.installed).toBe(false)
    expect(secondOutcome.status).toBe('already-installed')
  })

  it('does not overwrite a user-modified skill', () => {
    const firstOutcome = ensureFinanceWorkspaceSkill(workspacePath)
    const skillPath = join(workspacePath, 'skills', 'finance-expense-review', 'SKILL.md')
    const userContent = `${readFileSync(skillPath, 'utf8')}\n\nUser note.\n`
    writeFileSync(skillPath, userContent, 'utf8')

    const secondOutcome = ensureFinanceWorkspaceSkill(workspacePath)

    expect(firstOutcome.installed).toBe(true)
    expect(secondOutcome.installed).toBe(false)
    expect(secondOutcome.status).toBe('user-modified')
    expect(readFileSync(skillPath, 'utf8')).toBe(userContent)
  })
})
