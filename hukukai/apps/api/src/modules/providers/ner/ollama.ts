import type { NerEntity, NerEntityType, NerProvider } from "./types";

// Ollama NER provider — uses a local LLM via Ollama's /api/chat endpoint to extract
// person names and addresses from Turkish legal text.
// Fully local — no data leaves the machine. Critical for KVKK compliance.
//
// Env: NER_PROVIDER=ollama, NER_MODEL=llama3.1:8b, OLLAMA_BASE_URL=http://localhost:11434

type OllamaNerOpts = {
  baseUrl?: string;
  model: string;
};

const NER_SYSTEM_PROMPT = `Sen bir Türk hukuk metni analiz aracısın. Verilen metindeki kişi adlarını ve adresleri bul.
Yanıt olarak SADECE şu JSON formatını döndür:
{"entities": [{"text": "...", "type": "person|address", "start": 0, "end": 10}]}
- type: "person" (kişi adı) veya "address" (adres)
- start/end: metindeki karakter konumu (0-tabanlı)
- Başka hiçbir şey ekleme, açıklama yapma.`;

export class OllamaNerProvider implements NerProvider {
  id = "ollama-ner";
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(opts: OllamaNerOpts) {
    this.baseUrl = opts.baseUrl ?? "http://localhost:11434";
    this.model = opts.model;
  }

  async extract(text: string): Promise<NerEntity[]> {
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        format: "json",
        messages: [
          { role: "system", content: NER_SYSTEM_PROMPT },
          { role: "user", content: text },
        ],
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Ollama NER failed (${res.status}): ${body}`);
    }

    const data = (await res.json()) as {
      message?: { content?: string };
    };

    const content = data.message?.content ?? "";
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
