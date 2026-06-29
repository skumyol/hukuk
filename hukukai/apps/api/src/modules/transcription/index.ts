import type { ApiModuleDescriptor } from "../shared";

export const transcriptionModule: ApiModuleDescriptor = {
  name: "transcription",
  specs: ["SPEC-015"],
  summary: "Whisper-based audio transcription into searchable, timestamp-citable document chunks.",
  status: "deferred",
};
