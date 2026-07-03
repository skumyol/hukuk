import OpenAI from "openai";
import type { ChatOpts, Completion, Delta, LlmProvider, Msg } from "./types";

// OpenRouter LLM provider — OpenAI-compatible chat completions via OpenRouter
// Supports both streaming and non-streaming.

type OpenRouterLlmOpts = {
  apiKey: string;
  baseURL?: string;
  model?: string;
  siteUrl?: string;
  siteTitle?: string;
};

export class OpenRouterLlmProvider implements LlmProvider {
  id = "openrouter-llm";
  hosting = "non_eu" as const;
  model: string;

  private readonly client: OpenAI;

  constructor(opts: OpenRouterLlmOpts) {
    this.model = opts.model ?? "deepseek/deepseek-v4-flash";
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseURL ?? "https://openrouter.ai/api/v1",
      defaultHeaders: {
        ...(opts.siteUrl ? { "HTTP-Referer": opts.siteUrl } : {}),
        ...(opts.siteTitle ? { "X-OpenRouter-Title": opts.siteTitle } : {}),
      },
    });
  }

  async chat(messages: Msg[], opts?: ChatOpts): Promise<Completion> {
    const completion = await this.client.chat.completions.create({
      model: this.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: opts?.temperature,
      max_tokens: opts?.maxTokens,
      stream: false,
    });

    const choice = completion.choices[0];
    return {
      text: choice?.message?.content ?? "",
      promptTokens: completion.usage?.prompt_tokens,
      completionTokens: completion.usage?.completion_tokens,
      model: completion.model ?? this.model,
    };
  }

  async *chatStream(messages: Msg[], opts?: ChatOpts): AsyncIterable<Delta> {
    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: opts?.temperature,
      max_tokens: opts?.maxTokens,
      stream: true,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        yield { text: delta, done: false };
      }
    }
    yield { text: "", done: true };
  }
}
