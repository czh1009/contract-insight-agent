import { z } from 'zod';
import { IsoTimestampSchema, SourceRefSchema } from './common.ts';

export const PolicyClauseSchema = z.object({
  clause_id: z.string().min(1),
  version: z.string().min(1),
  title: z.string().min(1),
  clause_text: z.string().min(1),
  effective_from: IsoTimestampSchema,
  effective_to: IsoTimestampSchema,
  source_ref: SourceRefSchema,
});
export type PolicyClause = z.infer<typeof PolicyClauseSchema>;
