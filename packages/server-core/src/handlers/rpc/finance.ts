import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { RPC_CHANNELS } from '@craft-agent/shared/protocol'
import { getWorkspaceByNameOrId } from '@craft-agent/shared/config'
import { handleExpenseRecordReviewDecision } from '@craft-agent/session-tools-core'
import type { SessionToolContext, ToolResult } from '@craft-agent/session-tools-core'
import type { RpcServer } from '@craft-agent/server-core/transport'
import type { HandlerDeps } from '../handler-deps'

export const HANDLED_CHANNELS = [RPC_CHANNELS.finance.RECORD_REVIEW_DECISION] as const

export interface FinanceReviewDecisionInput {
  claimId: string
  requestId: string
  decision: 'approved' | 'denied'
  decidedBy: string
  decidedAt?: string
  note?: string
}

export function buildFinanceToolContext(workspacePath: string): SessionToolContext {
  return {
    workspacePath,
    fs: {
      exists: (filePath: string) => existsSync(filePath),
      readFile: (filePath: string) => readFileSync(filePath, 'utf8'),
      readFileBuffer: (filePath: string) => readFileSync(filePath),
      writeFile: (filePath: string, content: string) => writeFileSync(filePath, content, 'utf8'),
      isDirectory: (filePath: string) => existsSync(filePath) && statSync(filePath).isDirectory(),
      readdir: (filePath: string) => readdirSync(filePath),
      stat: (filePath: string) => statSync(filePath),
    },
  } as unknown as SessionToolContext
}

export async function recordFinanceDecision(
  workspacePath: string,
  input: FinanceReviewDecisionInput,
): Promise<Record<string, unknown> | null> {
  const toolContext = buildFinanceToolContext(workspacePath)
  const toolResult = await handleExpenseRecordReviewDecision(toolContext, input)
  if (toolResult.isError) {
    throw new Error(readToolResultText(toolResult))
  }

  return toolResult.structuredContent ?? null
}

export function registerFinanceHandlers(server: RpcServer, deps: HandlerDeps): void {
  server.handle(
    RPC_CHANNELS.finance.RECORD_REVIEW_DECISION,
    async (_ctx, workspaceId: string, input: FinanceReviewDecisionInput) => {
      const workspace = getWorkspaceByNameOrId(workspaceId)
      if (!workspace) {
        throw new Error('Workspace not found')
      }
      deps.platform.logger?.info(
        `Recording finance review decision for workspace ${workspaceId}`,
      )
      return recordFinanceDecision(workspace.rootPath, input)
    },
  )
}

function readToolResultText(toolResult: ToolResult): string {
  return toolResult.content.map(contentPart => contentPart.text).join(' ')
}
