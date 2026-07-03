// SPEC-004 §7 — LLM provider adapter interface
// Routing enforced centrally (ADR-005): public data → any provider,
// private+masked → hosting ∈ {eu, local}, unmasked → local only.

export type LlmHosting = "eu" | "non_eu" | "local";

export type Msg = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type Completion = {
  text: string;
  promptTokens?: number;
  completionTokens?: number;
  model: string;
};

export type Delta = {
  text: string;
  done: boolean;
};

export type ChatOpts = {
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
};

export interface LlmProvider {
  id: string;
  hosting: LlmHosting;
  model: string;
  chat(messages: Msg[], opts?: ChatOpts): Promise<Completion>;
  chatStream(messages: Msg[], opts?: ChatOpts): AsyncIterable<Delta>;
}
