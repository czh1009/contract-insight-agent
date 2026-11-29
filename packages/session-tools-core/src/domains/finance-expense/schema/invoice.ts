import { z } from 'zod';
import { IsoTimestampSchema, MoneySchema, SourceRefSchema } from './common.ts';

export const InvoiceSchema = z.object({
  invoice_no: z.string().min(1),
  issuer_tax_id: z.string().min(1),
  buyer_tax_id: z.string().min(1),
  amount: MoneySchema,
  issued_at: IsoTimestampSchema,
  item_summary: z.string().min(1),
  source_ref: SourceRefSchema,
});
export type Invoice = z.infer<typeof InvoiceSchema>;
