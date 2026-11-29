import { z } from 'zod';
import { IsoTimestampSchema, MoneySchema, SourceRefSchema } from './common.ts';

export const TravelRecordSchema = z.object({
  travel_id: z.string().min(1),
  employee_id: z.string().min(1),
  project_id: z.string().min(1).optional(),
  destination: z.string().min(1),
  departed_at: IsoTimestampSchema,
  returned_at: IsoTimestampSchema,
  amount: MoneySchema,
  source_ref: SourceRefSchema,
});
export type TravelRecord = z.infer<typeof TravelRecordSchema>;
