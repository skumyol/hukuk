import type { Completion, Delta, LlmProvider, Msg } from "./types";

// Stub LLM provider for tests / dev fallback
export class StubLlmProvider implements LlmProvider {
  id = "stub-llm";
  hosting = "local" as const;
  model = "stub-llm-v1";

  async chat(messages: Msg[]): Promise<Completion> {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const text = lastUser
      ? `[stub LLM response] ${lastUser.content.slice(0, 100)}`
      : "[stub LLM response]";
    return {
      text,
      promptTokens: messages.reduce((acc, m) => acc + m.content.length, 0),
      completionTokens: text.length,
      model: this.model,
    };
  }

  async *chatStream(messages: Msg[]): AsyncIterable<Delta> {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const text = lastUser
      ? `[stub LLM stream] ${lastUser.content.slice(0, 100)}`
      : "[stub LLM stream]";
    const words = text.split(" ");
    for (let i = 0; i < words.length; i++) {
      yield { text: i === 0 ? words[i] : ` ${words[i]}`, done: false };
    }
    yield { text: "", done: true };
  }
}
