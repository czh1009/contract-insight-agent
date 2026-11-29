import { z } from 'zod';
import { IsoTimestampSchema, MoneySchema, SourceRefSchema } from './common.ts';

export const PurchaseOrderSchema = z.object({
  po_id: z.string().min(1),
  supplier_id: z.string().min(1),
  project_id: z.string().min(1),
  amount: MoneySchema,
  ordered_at: IsoTimestampSchema,
  source_ref: SourceRefSchema,
});
export type PurchaseOrder = z.infer<typeof PurchaseOrderSchema>;
