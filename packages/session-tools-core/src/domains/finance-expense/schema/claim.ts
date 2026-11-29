import { z } from 'zod';
import { IsoTimestampSchema, MoneySchema, SourceRefSchema } from './common.ts';

export const ClaimApprovalStepSchema = z.object({
  level: z.number().int().positive(),
  approver_id: z.string().min(1),
  approved_at: IsoTimestampSchema,
});
export type ClaimApprovalStep = z.infer<typeof ClaimApprovalStepSchema>;

export const ExpenseClaimSchema = z.object({
  claim_id: z.string().min(1),
  employee_id: z.string().min(1),
  project_id: z.string().min(1),
  cost_center: z.string().min(1),
  amount: MoneySchema,
  submitted_at: IsoTimestampSchema,
  expense_date: IsoTimestampSchema,
  invoice_nos: z.array(z.string().min(1)).min(1),
  contract_id: z.string().min(1).optional(),
  po_id: z.string().min(1).optional(),
  travel_id: z.string().min(1).optional(),
  approval_chain: z.array(ClaimApprovalStepSchema),
  source_ref: SourceRefSchema,
});
export type ExpenseClaim = z.infer<typeof ExpenseClaimSchema>;
