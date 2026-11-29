import { z } from 'zod';

export const RetrievalStatusSchema = z.enum(['ok', 'not_found', 'partial', 'unavailable', 'stale']);
export type RetrievalStatus = z.infer<typeof RetrievalStatusSchema>;

export const SourceSystemSchema = z.enum(['erp', 'claim', 'invoice', 'contract', 'po', 'travel']);
export type SourceSystem = z.infer<typeof SourceSystemSchema>;

export const IsoTimestampSchema = z.string().datetime({ offset: true });

export const SourceRefSchema = z.object({
  source_id: z.string().min(1),
  source_system: SourceSystemSchema,
  retrieved_at: IsoTimestampSchema,
  source_timestamp: IsoTimestampSchema,
  identity_key: z.string().min(1),
  retrieval_status: RetrievalStatusSchema,
});
export type SourceRef = z.infer<typeof SourceRefSchema>;

export const CurrencyCodeSchema = z.string().regex(/^[A-Z]{3}$/);

export const MoneySchema = z.object({
  amount_minor: z.number().int(),
  currency: CurrencyCodeSchema,
  tax_included: z.boolean(),
  tax_amount_minor: z.number().int().nonnegative().optional(),
  fx_rate: z.number().positive().optional(),
  fx_rate_at: IsoTimestampSchema.optional(),
});
export type Money = z.infer<typeof MoneySchema>;

export const TimeWindowSchema = z
  .object({
    start_at: IsoTimestampSchema,
    end_at: IsoTimestampSchema,
  })
  .refine((timeWindow) => Date.parse(timeWindow.start_at) <= Date.parse(timeWindow.end_at), {
    message: 'time_window_start_after_end',
  });
export type TimeWindow = z.infer<typeof TimeWindowSchema>;

export const EvidenceArtifactSchema = z.enum(['claim', 'invoice', 'contract', 'po', 'travel', 'policy', 'case']);
export type EvidenceArtifact = z.infer<typeof EvidenceArtifactSchema>;

export const EvidenceRefSchema = z.object({
  artifact: EvidenceArtifactSchema,
  id: z.string().min(1),
  field: z.string().min(1).optional(),
  source_ref: SourceRefSchema,
  snippet: z.string().optional(),
});
export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

export const CheckStatusSchema = z.enum(['pass', 'fail', 'insufficient_evidence']);
export type CheckStatus = z.infer<typeof CheckStatusSchema>;

export const CheckNameSchema = z.enum([
  'amount_consistency',
  'timeline_consistency',
  'po_match',
  'person_org_attribution',
  'duplicate_claim',
  'split_order',
  'fake_invoice_signal',
  'budget_overrun',
  'cross_project',
  'approval_chain',
]);
export type CheckName = z.infer<typeof CheckNameSchema>;

export const CheckResultSchema = z
  .object({
    check: CheckNameSchema,
    status: CheckStatusSchema,
    expected: z.string().optional(),
    actual: z.string().optional(),
    reason: z.string().min(1),
    evidence: z.array(EvidenceRefSchema),
  })
  .refine((checkResult) => checkResult.status !== 'fail' || checkResult.evidence.length > 0, {
    message: 'fail_result_requires_evidence',
    path: ['evidence'],
  });
export type CheckResult = z.infer<typeof CheckResultSchema>;

export const FinanceToolErrorCodeSchema = z.enum([
  'INVALID_ARGUMENT',
  'NOT_FOUND',
  'SOURCE_UNAVAILABLE',
  'INSUFFICIENT_EVIDENCE',
  'ACTION_BLOCKED',
  'NEEDS_APPROVAL',
]);
export type FinanceToolErrorCode = z.infer<typeof FinanceToolErrorCodeSchema>;

export const FinanceActionClassSchema = z.enum(['auto', 'approval', 'blocked']);
export type FinanceActionClass = z.infer<typeof FinanceActionClassSchema>;

export const FinanceActionPolicySchema = z.object({
  action: z.string().min(1),
  class: FinanceActionClassSchema,
  toolName: z.string().min(1).optional(),
  reason: z.string().min(1),
});
export type FinanceActionPolicy = z.infer<typeof FinanceActionPolicySchema>;
