import type { NerEntity, NerProvider } from "./types";

// Stub NER provider — returns no entities. Used for dev/test when no local NER model is available.
// When NER_PROVIDER=stub, the masking gateway will lower confidence for text containing
// potential person names, forcing local-only routing for private data.

export class StubNerProvider implements NerProvider {
  id = "stub-ner";

  async extract(_text: string): Promise<NerEntity[]> {
    return [];
  }
}
