import { Mistral } from "@mistralai/mistralai";
import type { OcrHosting, OcrPage, OcrProvider, OcrResult } from "../../documents/ocr";

// Mistral Document AI OCR provider — EU-hosted, high-quality multilingual OCR.
// Supports PDF (document_url) and images (image_url / base64).

type MistralOcrOpts = {
  apiKey: string;
  model?: string;
};

type MistralOcrPage = {
  index: number;
  markdown: string;
  dimensions?: { dpi: number; height: number; width: number };
  confidence_scores?: {
    average_page_confidence_score?: number;
    minimum_page_confidence_score?: number;
  };
};

type MistralOcrResponse = {
  pages: MistralOcrPage[];
  model: string;
};

export class MistralOcrProvider implements OcrProvider {
  id = "mistral-ocr";
  hosting: OcrHosting = "eu";
  private readonly model: string;
  private readonly client: Mistral;

  constructor(opts: MistralOcrOpts) {
    this.model = opts.model ?? "mistral-ocr-latest";
    this.client = new Mistral({ apiKey: opts.apiKey });
  }

  async extract(image: Uint8Array, _opts?: { lang?: "tr"; layout?: boolean }): Promise<OcrResult> {
    const base64 = Buffer.from(image).toString("base64");
    const dataUrl = `data:image/png;base64,${base64}`;

    const response = (await this.client.ocr.process({
      model: this.model,
      document: {
        type: "image_url",
        imageUrl: dataUrl,
      },
      includeImageBase64: false,
    })) as unknown as MistralOcrResponse;

    const pages: OcrPage[] = response.pages.map((p) => ({
      page: p.index + 1,
      text: p.markdown,
      confidence: p.confidence_scores?.average_page_confidence_score ?? 0.9,
    }));

    return {
      pages,
      markup: "markdown",
      providerId: this.id,
    };
  }

  async extractPdfUrl(documentUrl: string): Promise<OcrResult> {
    const response = (await this.client.ocr.process({
      model: this.model,
      document: {
        type: "document_url",
        documentUrl,
      },
      includeImageBase64: false,
    })) as unknown as MistralOcrResponse;

    const pages: OcrPage[] = response.pages.map((p) => ({
      page: p.index + 1,
      text: p.markdown,
      confidence: p.confidence_scores?.average_page_confidence_score ?? 0.9,
    }));

    return {
      pages,
      markup: "markdown",
      providerId: this.id,
    };
  }
}
