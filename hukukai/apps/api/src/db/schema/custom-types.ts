import { customType } from "drizzle-orm/pg-core";

// citext for case-insensitive email uniqueness (SPEC-001 §6.1)
export const citext = customType<{ data: string; driverData: string }>({
  dataType() {
    return "citext";
  },
});

// bytea for envelope-encrypted identifiers (SPEC-001 §6.2/§6.3)
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

// pgvector type for Drizzle (SPEC-001 §6.6 document_chunk.embedding)
export const vector = customType<{ data: string; driverData: string }>({
  dataType() {
    return "vector(1024)";
  },
});

// tsvector type for FTS (SPEC-001 §6.6 document_chunk.tsv)
export const tsvector = customType<{ data: unknown; driverData: string }>({
  dataType() {
    return "tsvector";
  },
});
