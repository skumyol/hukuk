import OpenAI from "openai";
import type { NerEntity, NerEntityType, NerProvider } from "./types";

// OpenRouter NER provider — uses an LLM via OpenRouter's OpenAI-compatible API to extract
// person names and addresses from Turkish legal text.
// Same prompt as OllamaNerProvider but routed through OpenRouter.
//
// Env: NER_PROVIDER=openrouter, NER_MODEL=meta-llama/llama-3.1-8b-instruct, OPENROUTER_API_KEY=

type OpenRouterNerOpts = {
  apiKey: string;
  baseURL?: string;
  model: string;
  siteUrl?: string;
  siteTitle?: string;
};

const NER_SYSTEM_PROMPT = `Sen bir Türk hukuk metni analiz aracısın. Verilen metindeki kişi adlarını ve adresleri bul.
Yanıt olarak SADECE şu JSON formatını döndür:
{"entities": [{"text": "...", "type": "person|address", "start": 0, "end": 10}]}
- type: "person" (kişi adı) veya "address" (adres)
- start/end: metindeki karakter konumu (0-tabanlı)
- Başka hiçbir şey ekleme, açıklama yapma.`;

export class OpenRouterNerProvider implements NerProvider {
  id = "openrouter-ner";
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(opts: OpenRouterNerOpts) {
    this.model = opts.model;
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseURL ?? "https://openrouter.ai/api/v1",
      defaultHeaders: {
        ...(opts.siteUrl ? { "HTTP-Referer": opts.siteUrl } : {}),
        ...(opts.siteTitle ? { "X-OpenRouter-Title": opts.siteTitle } : {}),
      },
    });
  }

  async extract(text: string): Promise<NerEntity[]> {
    const completion = await this.client.chat.completions.create({
      model: this.model,
      stream: false,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: NER_SYSTEM_PROMPT },
        { role: "user", content: text },
      ],
    });

    const content = completion.choices[0]?.message?.content ?? "";
    if (!content) return [];

    try {
      const parsed = JSON.parse(content) as {
        entities?: Array<{ text: string; type: string; start: number; end: number }>;
      };
      if (!parsed.entities || !Array.isArray(parsed.entities)) return [];

      return parsed.entities
        .filter((e) => e.text && typeof e.start === "number" && typeof e.end === "number")
        .map((e) => ({
          text: e.text,
          type: (e.type === "address"
            ? "address"
            : e.type === "organization"
              ? "organization"
              : "person") as NerEntityType,
          start: e.start,
          end: e.end,
        }));
    } catch {
      return [];
    }
  }
}
