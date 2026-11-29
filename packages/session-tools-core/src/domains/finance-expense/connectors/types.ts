import type { RetrievalStatus, SourceRef, SourceSystem } from '../schema/common.ts';

export interface QuerySpec {
  ids?: string[];
  employeeId?: string;
  projectId?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  cursor?: string;
}

export interface PageResult<RecordType> {
  items: RecordType[];
  nextCursor?: string;
  retrieval_status: RetrievalStatus;
}

export interface DocumentConnector<RecordType> {
  readonly system: SourceSystem;
  query(querySpec: QuerySpec): Promise<PageResult<RecordType>>;
  getById(recordId: string): Promise<RecordType | null>;
}

export type SourcedRecord<RawRecord> = RawRecord & { source_ref: SourceRef };
