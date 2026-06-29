import { customType } from "drizzle-orm/pg-core";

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
