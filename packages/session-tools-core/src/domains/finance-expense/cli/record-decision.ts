import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import type { SessionToolContext } from '../../../context.ts';
import type { ToolResult } from '../../../types.ts';
import { readCliArgument } from './check-claim.ts';
import { handleExpenseRecordReviewDecision } from '../../../handlers/finance/record-review-decision.ts';

export interface RecordDecisionCliOptions {
  workspacePath: string;
  claimId: string;
  requestId: string;
  decision: 'approved' | 'denied';
  decidedBy: string;
  decidedAt?: string;
  note?: string;
}

export function buildRecordDecisionContext(workspacePath: string): SessionToolContext {
  return {
    workspacePath,
    fs: {
      exists: (filePath: string) => existsSync(filePath),
      readFile: (filePath: string) => readFileSync(filePath, 'utf8'),
      readFileBuffer: (filePath: string) => readFileSync(filePath),
      writeFile: (filePath: string, content: string) => writeFileSync(filePath, content),
      isDirectory: (filePath: string) => statSync(filePath).isDirectory(),
      readdir: (filePath: string) => readdirSync(filePath),
      stat: (filePath: string) => statSync(filePath),
    },
  } as unknown as SessionToolContext;
}

export async function runRecordDecisionCli(
  options: RecordDecisionCliOptions,
): Promise<ToolResult> {
  return handleExpenseRecordReviewDecision(buildRecordDecisionContext(options.workspacePath), {
    claimId: options.claimId,
    requestId: options.requestId,
    decision: options.decision,
    decidedBy: options.decidedBy,
    decidedAt: options.decidedAt,
    note: options.note,
  });
}

if (import.meta.main) {
  const workspacePath = readCliArgument(process.argv, '--workspace');
  const claimId = readCliArgument(process.argv, '--claim');
  const requestId = readCliArgument(process.argv, '--request');
  const decision = readCliArgument(process.argv, '--decision');
  const decidedBy = readCliArgument(process.argv, '--by');
  const decidedAt = readCliArgument(process.argv, '--at');
  const note = readCliArgument(process.argv, '--note');

  if (
    !workspacePath ||
    !claimId ||
    !requestId ||
    !decidedBy ||
    (decision !== 'approved' && decision !== 'denied')
  ) {
    console.error(
      'Usage: bun run record-decision.ts --workspace <workspacePath> --claim <claimId> --request <requestId> --decision <approved|denied> --by <reviewerId> [--at <ISO8601>] [--note <text>]',
    );
    process.exitCode = 2;
  } else {
    const toolResult = await runRecordDecisionCli({
      workspacePath,
      claimId,
      requestId,
      decision,
      decidedBy,
      decidedAt,
      note,
    });
    console.log(JSON.stringify(toolResult.structuredContent ?? toolResult.content, null, 2));
    if (toolResult.isError) {
      process.exitCode = 1;
    }
  }
}
