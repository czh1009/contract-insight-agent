import type { RetrievalStatus, SourceSystem } from '../schema/common.ts';
import type { DocumentConnector, PageResult, QuerySpec, SourcedRecord } from './types.ts';

export interface FixtureConnectorConfig<RawRecord extends Record<string, unknown>> {
  system: SourceSystem;
  fixtureFilePath: string;
  identityField: keyof RawRecord & string;
  sourceTimestampField: keyof RawRecord & string;
  employeeField?: keyof RawRecord & string;
  projectField?: keyof RawRecord & string;
  dateField?: keyof RawRecord & string;
  readTextFile: (filePath: string) => string;
  readCurrentTime: () => Date;
  defaultLimit?: number;
}

export class FixtureConnector<RawRecord extends Record<string, unknown>>
  implements DocumentConnector<SourcedRecord<RawRecord>>
{
  readonly system: SourceSystem;
  private readonly config: FixtureConnectorConfig<RawRecord>;

  constructor(config: FixtureConnectorConfig<RawRecord>) {
    this.config = config;
    this.system = config.system;
  }

  async query(querySpec: QuerySpec): Promise<PageResult<SourcedRecord<RawRecord>>> {
    const fixtureRecords = this.readFixtureRecords();
    if (fixtureRecords === null) {
      return { items: [], retrieval_status: 'unavailable' };
    }

    const requestedIds = querySpec.ids ?? [];
    const matchingRecords = fixtureRecords.filter(record =>
      this.matchesQuery(record, querySpec, requestedIds),
    );
    const retrievalStatus = this.resolveRetrievalStatus(requestedIds, matchingRecords);
    const pageSize = this.resolvePageSize(querySpec.limit);
    const startOffset = this.parseCursorOffset(querySpec.cursor);
    const pageRecords = matchingRecords.slice(startOffset, startOffset + pageSize);
    const nextOffset = startOffset + pageRecords.length;

    return {
      items: pageRecords.map(record => this.attachSourceRef(record)),
      nextCursor: nextOffset < matchingRecords.length ? String(nextOffset) : undefined,
      retrieval_status: retrievalStatus,
    };
  }

  async getById(recordId: string): Promise<SourcedRecord<RawRecord> | null> {
    const fixtureRecords = this.readFixtureRecords();
    if (fixtureRecords === null) {
      return null;
    }
    const matchingRecord = fixtureRecords.find(
      record => String(record[this.config.identityField]) === recordId,
    );
    return matchingRecord ? this.attachSourceRef(matchingRecord) : null;
  }

  private matchesQuery(
    record: RawRecord,
    querySpec: QuerySpec,
    requestedIds: string[],
  ): boolean {
    if (
      requestedIds.length > 0 &&
      !requestedIds.includes(String(record[this.config.identityField]))
    ) {
      return false;
    }

    const employeeField = this.config.employeeField;
    if (querySpec.employeeId && employeeField) {
      if (String(record[employeeField]) !== querySpec.employeeId) {
        return false;
      }
    }

    const projectField = this.config.projectField;
    if (querySpec.projectId && projectField) {
      if (String(record[projectField]) !== querySpec.projectId) {
        return false;
      }
    }

    const dateField = this.config.dateField;
    if (dateField && (querySpec.dateFrom || querySpec.dateTo)) {
      const recordTime = Date.parse(String(record[dateField]));
      if (Number.isNaN(recordTime)) {
        return false;
      }
      if (querySpec.dateFrom && recordTime < Date.parse(querySpec.dateFrom)) {
        return false;
      }
      if (querySpec.dateTo && recordTime > Date.parse(querySpec.dateTo)) {
        return false;
      }
    }

    return true;
  }

  private resolveRetrievalStatus(
    requestedIds: string[],
    matchingRecords: RawRecord[],
  ): RetrievalStatus {
    if (requestedIds.length === 0) {
      return 'ok';
    }
    const matchedIdCount = new Set(
      matchingRecords.map(record => String(record[this.config.identityField])),
    ).size;
    if (matchedIdCount === 0) {
      return 'not_found';
    }
    return matchedIdCount < requestedIds.length ? 'partial' : 'ok';
  }

  private resolvePageSize(requestedLimit?: number): number {
    const fallbackLimit = this.config.defaultLimit ?? 20;
    if (requestedLimit === undefined) {
      return fallbackLimit;
    }
    return Math.min(Math.max(requestedLimit, 1), 100);
  }

  private parseCursorOffset(cursor?: string): number {
    if (!cursor) {
      return 0;
    }
    const parsedOffset = Number.parseInt(cursor, 10);
    return Number.isNaN(parsedOffset) || parsedOffset < 0 ? 0 : parsedOffset;
  }

  private attachSourceRef(record: RawRecord): SourcedRecord<RawRecord> {
    const identityKey = String(record[this.config.identityField]);
    const retrievedAt = this.config.readCurrentTime().toISOString();
    const sourceTimestampValue = record[this.config.sourceTimestampField];
    const sourceTimestamp =
      typeof sourceTimestampValue === 'string' ? sourceTimestampValue : retrievedAt;

    return {
      ...record,
      source_ref: {
        source_id: `fixture:${this.config.system}:${identityKey}`,
        source_system: this.config.system,
        retrieved_at: retrievedAt,
        source_timestamp: sourceTimestamp,
        identity_key: identityKey,
        retrieval_status: 'ok',
      },
    };
  }

  private readFixtureRecords(): RawRecord[] | null {
    try {
      const fixtureContent = this.config.readTextFile(this.config.fixtureFilePath);
      const parsedContent: unknown = JSON.parse(fixtureContent);
      return Array.isArray(parsedContent) ? (parsedContent as RawRecord[]) : null;
    } catch {
      return null;
    }
  }
}
