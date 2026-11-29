import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface FinanceDecisionCardProps {
  workspaceId: string
  claimId: string
  requestId: string
  reviewId?: string
}

type FinanceDecision = 'approved' | 'denied'

export function FinanceDecisionCard({
  workspaceId,
  claimId,
  requestId,
  reviewId,
}: FinanceDecisionCardProps) {
  const [reviewerId, setReviewerId] = useState('')
  const [submittingDecision, setSubmittingDecision] = useState<FinanceDecision | null>(null)
  const [recordedDecision, setRecordedDecision] = useState<FinanceDecision | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const recordDecision = async (decision: FinanceDecision) => {
    const trimmedReviewerId = reviewerId.trim()
    if (!trimmedReviewerId) {
      setErrorMessage('Reviewer ID is required')
      return
    }

    setSubmittingDecision(decision)
    setErrorMessage(null)

    try {
      await window.electronAPI.recordFinanceReviewDecision(workspaceId, {
        claimId,
        requestId,
        decision,
        decidedBy: trimmedReviewerId,
      })
      setRecordedDecision(decision)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to record decision')
    } finally {
      setSubmittingDecision(null)
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-info/30 bg-info/5 p-3 text-xs space-y-2">
      <div className="font-medium text-foreground">Record finance decision</div>
      <div className="text-muted-foreground">
        Claim: {claimId} · Request: {requestId}
        {reviewId ? ` · Review: ${reviewId}` : ''}
      </div>

      {recordedDecision ? (
        <div className="text-success">Decision recorded: {recordedDecision}</div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={reviewerId}
              onChange={event => setReviewerId(event.target.value)}
              placeholder="Reviewer ID"
              className="h-7 max-w-[220px] text-xs"
            />
            <Button
              size="sm"
              className="h-7"
              disabled={submittingDecision !== null}
              onClick={() => recordDecision('approved')}
            >
              {submittingDecision === 'approved' ? 'Recording...' : 'Approve'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-destructive"
              disabled={submittingDecision !== null}
              onClick={() => recordDecision('denied')}
            >
              {submittingDecision === 'denied' ? 'Recording...' : 'Deny'}
            </Button>
          </div>
          {errorMessage && <div className="text-destructive">{errorMessage}</div>}
          <div className="text-[10px] text-muted-foreground">
            This records a human decision in the review trace. It does not submit, pay, or change a
            claim.
          </div>
        </>
      )}
    </div>
  )
}
