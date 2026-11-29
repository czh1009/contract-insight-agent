import { useTranslation } from 'react-i18next'
import { ShieldAlert, Check, X, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { PermissionRequest as PermissionRequestType } from '../../../../../shared/types'
import type { PermissionResponse } from './types'
import { parseFinanceApprovalCommand } from './finance-approval'

interface PermissionRequestProps {
  request: PermissionRequestType
  onResponse: (response: PermissionResponse) => void
  /** When true, removes container styling (shadow, rounded) - used when wrapped by InputContainer */
  unstyled?: boolean
}

/**
 * PermissionRequest - Self-contained structured input for permission approval
 *
 * Shows:
 * - Shield icon + "Permission Required" header
 * - Tool name badge
 * - Description of what the tool wants to do
 * - Command preview (scrollable)
 * - Action buttons: Allow, Always Allow, Deny
 */
export function PermissionRequest({ request, onResponse, unstyled = false }: PermissionRequestProps) {
  const { t } = useTranslation()
  const financePreview = parseFinanceApprovalCommand(request.toolName, request.command)

  const handleAllow = () => {
    onResponse({ type: 'permission', allowed: true, alwaysAllow: false })
  }

  const handleAlwaysAllow = () => {
    onResponse({ type: 'permission', allowed: true, alwaysAllow: true })
  }

  const handleDeny = () => {
    onResponse({ type: 'permission', allowed: false, alwaysAllow: false })
  }

  return (
    <div
      className={cn(
        'overflow-hidden h-full flex flex-col bg-info/5',
        unstyled
          ? 'border-0'
          : 'border border-info/30 rounded-[8px] shadow-middle'
      )}
      data-tutorial="permission-banner"
    >
      {/* Content - grows to fill available space and scrolls before actions disappear */}
      <div className="p-4 space-y-3 flex-1 min-h-0 flex flex-col overflow-y-auto">
        <div className="space-y-2 pb-1">
          <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <ShieldAlert className="h-3.5 w-3.5 text-info" />
            <span>{t('chat.permissionRequired')}</span>
          </div>
          <div className="text-xs leading-[18px] text-muted-foreground">
            <span className="font-medium text-foreground">Tool:</span> {request.toolName}
            <br />
            {request.description}
          </div>
        </div>

        {/* Finance review approval summary */}
        {financePreview && (
          <div className="rounded-md border border-info/30 bg-background/60 p-3 text-xs space-y-1">
            <div className="font-medium text-foreground">Finance review approval</div>
            {financePreview.claimId && (
              <div>
                <span className="text-muted-foreground">Claim: </span>
                {financePreview.claimId}
              </div>
            )}
            {financePreview.anomalyType && (
              <div>
                <span className="text-muted-foreground">Anomaly: </span>
                {financePreview.anomalyType}
              </div>
            )}
            {financePreview.action && (
              <div>
                <span className="text-muted-foreground">Requested action: </span>
                {financePreview.action}
              </div>
            )}
            {financePreview.impactAmount && (
              <div>
                <span className="text-muted-foreground">Impact amount: </span>
                {financePreview.impactAmount}
              </div>
            )}
            {financePreview.impactProject && (
              <div>
                <span className="text-muted-foreground">Impact project: </span>
                {financePreview.impactProject}
              </div>
            )}
            {financePreview.evidenceCount !== undefined && (
              <div>
                <span className="text-muted-foreground">Evidence refs: </span>
                {financePreview.evidenceCount}
              </div>
            )}
            {financePreview.suggestedAction && (
              <div>
                <span className="text-muted-foreground">Suggested: </span>
                {financePreview.suggestedAction}
              </div>
            )}
            {financePreview.note && (
              <div>
                <span className="text-muted-foreground">Note: </span>
                {financePreview.note}
              </div>
            )}
            <div className="pt-1 text-[10px] text-muted-foreground">
              This approval only records a suggestion. It never submits, pays, or changes a claim.
            </div>
          </div>
        )}

        {/* Command preview */}
        {request.command && !financePreview && (
          <div className="bg-foreground/5 rounded-md p-3 font-mono text-xs text-foreground/90 whitespace-pre-wrap break-all max-h-24 overflow-y-auto">
            {request.command}
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 border-t border-border/50">
        <Button
          size="sm"
          variant="default"
          className="h-7 gap-1.5"
          onClick={handleAllow}
          data-tutorial="permission-allow-button"
        >
          <Check className="h-3.5 w-3.5" />
          Allow
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1.5 border border-foreground/10 hover:bg-foreground/5 active:bg-foreground/10"
          onClick={handleAlwaysAllow}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Always Allow
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1.5 text-destructive hover:text-destructive border border-dashed border-destructive/50 hover:bg-destructive/10 hover:border-destructive/70 active:bg-destructive/20"
          onClick={handleDeny}
        >
          <X className="h-3.5 w-3.5" />
          Deny
        </Button>

        {/* Tip text */}
        <span className="min-w-0 flex-1 basis-full text-[10px] text-muted-foreground sm:basis-auto sm:text-right">
          "Always Allow" remembers this command for the session
        </span>
      </div>
    </div>
  )
}
