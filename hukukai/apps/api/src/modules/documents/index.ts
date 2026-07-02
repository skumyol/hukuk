import type { ApiModuleDescriptor } from "../shared";

export const documentsModule: ApiModuleDescriptor = {
  name: "documents",
  specs: ["SPEC-005"],
  summary:
    "Document upload, UDF/PDF/DOCX extraction, OCR adapter, chunking, embeddings, and ingestion jobs.",
  status: "scaffold",
};
