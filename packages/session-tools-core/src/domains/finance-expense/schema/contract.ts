import { z } from 'zod';
import { IsoTimestampSchema, MoneySchema, SourceRefSchema } from './common.ts';

export const ContractSchema = z.object({
  contract_id: z.string().min(1),
  supplier_id: z.string().min(1),
  project_id: z.string().min(1).optional(),
  amount: MoneySchema,
  effective_from: IsoTimestampSchema,
  effective_to: IsoTimestampSchema,
  source_ref: SourceRefSchema,
});
export type Contract = z.infer<typeof ContractSchema>;
