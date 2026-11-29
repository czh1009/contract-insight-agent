export interface FinanceApprovalPreview {
  claimId?: string
  action?: string
  anomalyType?: string
  impactAmount?: string
  impactProject?: string
  evidenceCount?: number
  suggestedAction?: string
  note?: string
}

export interface FinanceApprovalResult {
  requestId: string
  reviewId?: string
  claimId?: string
}

export interface FinanceApprovalActivity {
  toolName?: string
  content?: string
  status?: string
  toolInput?: Record<string, unknown>
}

const FINANCE_REVIEW_ACTION_TOOL = 'expense_request_review_action'
const REQUEST_ID_PATTERN = /request_id=([A-Za-z0-9-]+)/
const REVIEW_ID_PATTERN = /review_id=([A-Za-z0-9-]+)/

export function parseFinanceApprovalCommand(
  toolName: string,
  command?: string,
): FinanceApprovalPreview | null {
  if (!toolName.includes(FINANCE_REVIEW_ACTION_TOOL) || !command) {
    return null
  }

  let payload: unknown
  try {
    payload = JSON.parse(command)
  } catch {
    return null
  }

  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
    return null
  }

  const record = payload as Record<string, unknown>
  const impactAmount = record.impactAmount as Record<string, unknown> | undefined

  return {
    claimId: readString(record.claimId),
    action: readString(record.action),
    anomalyType: readString(record.anomalyType),
    impactAmount:
      impactAmount && typeof impactAmount.amount_minor === 'number'
        ? `${impactAmount.amount_minor} ${readString(impactAmount.currency) ?? ''}`.trim()
        : undefined,
    impactProject: readString(record.impactProject),
    evidenceCount: Array.isArray(record.evidenceRefs) ? record.evidenceRefs.length : undefined,
    suggestedAction: readString(record.suggestedAction),
    note: readString(record.note),
  }
}

export function parseFinanceApprovalResult(
  toolName: string,
  result?: string,
): FinanceApprovalResult | null {
  if (!toolName.includes(FINANCE_REVIEW_ACTION_TOOL) || !result) {
    return null
  }

  const requestId = REQUEST_ID_PATTERN.exec(result)?.[1]
  if (!requestId) {
    return null
  }

  return {
    requestId,
    reviewId: REVIEW_ID_PATTERN.exec(result)?.[1],
  }
}

export function findFinanceApprovals(
  activities: FinanceApprovalActivity[],
): FinanceApprovalResult[] {
  const approvals: FinanceApprovalResult[] = []
  const seenRequestIds = new Set<string>()

  for (const activity of activities) {
    if (activity.status !== 'completed') {
      continue
    }
    const parsedResult = parseFinanceApprovalResult(activity.toolName ?? '', activity.content)
    if (!parsedResult || seenRequestIds.has(parsedResult.requestId)) {
      continue
    }
    seenRequestIds.add(parsedResult.requestId)
    approvals.push({
      ...parsedResult,
      claimId: readString(activity.toolInput?.claimId),
    })
  }

  return approvals
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}
