import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { CourtSource, DecisionText, LegalDecision } from "@hukukai/domain";

// SPEC-012 / D18 — Yargı MCP client adapter
// Wraps the external `saidsurucu/yargi-mcp` MCP server behind our own interface.
// The tool layer (ToolValidator, caching, audit) sits between this adapter and the agent.
//
// Env vars:
//   YARGI_MCP_TRANSPORT=stub|stdio|http  (default: stub)
//   YARGI_MCP_COMMAND=uvx                (for stdio transport)
//   YARGI_MCP_ARGS=yargi-mcp             (for stdio transport)
//   YARGI_MCP_URL=https://yargimcp.surucu.dev/mcp  (for http transport)

const DEFAULT_HTTP_MCP_URL = "https://yargimcp.surucu.dev/mcp";
const DEFAULT_TIMEOUT_MS = 30_000;

export type SearchParams = {
  court: CourtSource;
  keywords: string;
  daire?: string;
  dateFrom?: string;
  dateTo?: string;
  exactPhrase?: string;
  page?: number;
};

export type GetDecisionParams = {
  decisionId: string;
  court: CourtSource;
};

export interface YargiMcpClient {
  search(params: SearchParams): Promise<{ items: LegalDecision[]; total?: number }>;
  getDecision(params: GetDecisionParams): Promise<DecisionText>;
}

type JsonRpcResponse = {
  id?: string | number | null;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
};

type McpContent = { type?: string; text?: string; [key: string]: unknown };
type McpToolResult = {
  content?: McpContent[];
  structuredContent?: unknown;
  [key: string]: unknown;
};

type McpTransport = {
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
};

type CourtToolConfig = {
  searchTool: string;
  getTool: string;
  searchArgs(params: SearchParams): Record<string, unknown>;
  getArgs(params: GetDecisionParams): Record<string, unknown>;
};

function isoToTurkishDate(value?: string): string {
  if (!value) return "";
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return value;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

function keywordList(value: string): string[] {
  return value
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const COURT_TOOLS: Record<string, CourtToolConfig> = {
  yargitay: {
    searchTool: "search_yargitay_detailed",
    getTool: "get_yargitay_document_markdown",
    searchArgs: (params) => ({
      arananKelime: params.exactPhrase
        ? `"${params.exactPhrase}" ${params.keywords}`
        : params.keywords,
      birimYrgKurulDaire: params.daire ?? "ALL",
      baslangicTarihi: isoToTurkishDate(params.dateFrom),
      bitisTarihi: isoToTurkishDate(params.dateTo),
      pageNumber: params.page ?? 1,
    }),
    getArgs: (params) => ({ id: params.decisionId }),
  },
  danistay: {
    searchTool: "search_danistay_by_keyword",
    getTool: "get_danistay_document_markdown",
    searchArgs: (params) => ({
      andKelimeler: keywordList(params.exactPhrase ?? params.keywords),
      pageNumber: params.page ?? 1,
    }),
    getArgs: (params) => ({ id: params.decisionId }),
  },
  aym: {
    searchTool: "search_anayasa_unified",
    getTool: "get_anayasa_document_unified",
    searchArgs: (params) => ({
      decision_type: "bireysel_basvuru",
      keywords: keywordList(params.exactPhrase ?? params.keywords),
      page_to_fetch: params.page ?? 1,
      results_per_page: 10,
    }),
    getArgs: (params) => ({ document_url: params.decisionId, page_number: 1 }),
  },
  emsal: {
    searchTool: "search_emsal_detailed_decisions",
    getTool: "get_emsal_document_markdown",
    searchArgs: (params) => ({
      keyword: params.exactPhrase ? `"${params.exactPhrase}" ${params.keywords}` : params.keywords,
      start_date: isoToTurkishDate(params.dateFrom),
      end_date: isoToTurkishDate(params.dateTo),
      page_number: params.page ?? 1,
    }),
    getArgs: (params) => ({ id: params.decisionId }),
  },
};

function pickString(obj: unknown, keys: string[]): string | undefined {
  if (!obj || typeof obj !== "object") return undefined;
  const record = obj as Record<string, unknown>;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return undefined;
}

function parseMaybeJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function unwrapMcpResult(result: unknown): unknown {
  const parsed = parseMaybeJson(result);
  if (!parsed || typeof parsed !== "object") return parsed;
  const toolResult = parsed as McpToolResult;
  if (toolResult.structuredContent !== undefined) return toolResult.structuredContent;
  const textContent = toolResult.content?.find((item) => item.type === "text" && item.text);
  if (textContent?.text) return parseMaybeJson(textContent.text);
  return parsed;
}

function findArray(value: unknown): unknown[] {
  const unwrapped = unwrapMcpResult(value);
  if (Array.isArray(unwrapped)) return unwrapped;
  if (!unwrapped || typeof unwrapped !== "object") return [];
  const record = unwrapped as Record<string, unknown>;
  for (const key of ["decisions", "items", "results", "data"]) {
    const nested = record[key];
    if (Array.isArray(nested)) return nested;
    if (nested && typeof nested === "object") {
      const inner = findArray(nested);
      if (inner.length > 0) return inner;
    }
  }
  return [];
}

function totalFromResult(value: unknown, fallback: number): number {
  const unwrapped = unwrapMcpResult(value);
  if (!unwrapped || typeof unwrapped !== "object") return fallback;
  const record = unwrapped as Record<string, unknown>;
  for (const key of ["total", "total_records", "totalRecords", "recordsTotal"]) {
    const raw = record[key];
    const numeric = Number(raw);
    if (Number.isFinite(numeric)) return numeric;
  }
  const data = record.data;
  if (data && typeof data === "object") return totalFromResult(data, fallback);
  return fallback;
}

function normalizeDecision(court: CourtSource, raw: unknown): LegalDecision {
  const id =
    pickString(raw, ["id", "documentId", "document_id", "document_url", "url"]) ?? randomUUID();
  const daire = pickString(raw, ["daire", "birimAdi", "birim", "chamber"]);
  const date = pickString(raw, ["kararTarihi", "date", "decisionDate", "tarih"]);
  const esasNo = pickString(raw, ["esasNo", "esas_no", "caseNo"]);
  const kararNo = pickString(raw, ["kararNo", "karar_no", "decisionNo"]);
  const snippet =
    pickString(raw, ["snippet", "ozet", "summary", "kararMetni", "text", "title"]) ??
    `${court} karar sonucu`;
  const url = pickString(raw, ["url", "document_url", "documentUrl"]);
  return {
    id,
    court,
    daire,
    date,
    esasNo,
    kararNo,
    snippet,
    url,
  };
}

function markdownFromResult(value: unknown): string {
  const unwrapped = unwrapMcpResult(value);
  if (typeof unwrapped === "string") return unwrapped;
  if (!unwrapped || typeof unwrapped !== "object") return "";
  return (
    pickString(unwrapped, ["markdown", "text", "content", "kararMetni", "document_markdown"]) ?? ""
  );
}

function urlFromResult(value: unknown): string | undefined {
  const unwrapped = unwrapMcpResult(value);
  return pickString(unwrapped, ["url", "document_url", "documentUrl"]);
}

export class McpYargiClient implements YargiMcpClient {
  constructor(private readonly transport: McpTransport) {}

  async search(params: SearchParams): Promise<{ items: LegalDecision[]; total?: number }> {
    const config = COURT_TOOLS[params.court];
    if (!config) return { items: [], total: 0 };
    const result = await this.transport.callTool(config.searchTool, config.searchArgs(params));
    const rows = findArray(result);
    return {
      items: rows.map((row) => normalizeDecision(params.court, row)),
      total: totalFromResult(result, rows.length),
    };
  }

  async getDecision(params: GetDecisionParams): Promise<DecisionText> {
    const config = COURT_TOOLS[params.court];
    if (!config) {
      return { id: params.decisionId, court: params.court, markdown: "" };
    }
    const result = await this.transport.callTool(config.getTool, config.getArgs(params));
    return {
      id: params.decisionId,
      court: params.court,
      markdown: markdownFromResult(result),
      url: urlFromResult(result),
    };
  }
}

export class HttpMcpTransport implements McpTransport {
  private initialized = false;
  private sessionId: string | undefined;

  constructor(
    private readonly url: string = DEFAULT_HTTP_MCP_URL,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.initialized) await this.initialize();
    return this.rpc("tools/call", { name, arguments: args });
  }

  private async initialize(): Promise<void> {
    const result = await this.rpc("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "hukukai-api", version: "0.3.0" },
    });
    this.initialized = true;
    await this.notify("notifications/initialized", {}).catch(() => undefined);
    void result;
  }

  private async notify(method: string, params: Record<string, unknown>): Promise<void> {
    await this.post({ jsonrpc: "2.0", method, params });
  }

  private async rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = randomUUID();
    const response = await this.post({ jsonrpc: "2.0", id, method, params });
    if (response.error) {
      throw new Error(
        `Yargı MCP ${method} failed: ${response.error.message ?? response.error.code}`,
      );
    }
    return response.result;
  }

  private async post(payload: Record<string, unknown>): Promise<JsonRpcResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetcher(this.url, {
        method: "POST",
        headers: {
          Accept: "application/json, text/event-stream",
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2025-11-25",
          ...(this.sessionId ? { "Mcp-Session-Id": this.sessionId } : {}),
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const session = res.headers.get("mcp-session-id");
      if (session) this.sessionId = session;
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`Yargı MCP HTTP ${res.status}: ${text.slice(0, 500)}`);
      }
      return parseHttpMcpResponse(text);
    } finally {
      clearTimeout(timeout);
    }
  }
}

export function parseHttpMcpResponse(text: string): JsonRpcResponse {
  const trimmed = text.trim();
  if (!trimmed) return {};
  if (trimmed.includes("data:")) {
    const events = trimmed
      .split(/\n\n+/)
      .flatMap((event) =>
        event
          .split(/\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim()),
      )
      .filter((line) => line && line !== "[DONE]");
    const last = events.at(-1);
    return last ? JSON.parse(last) : {};
  }
  return JSON.parse(trimmed);
}

export class StdioMcpTransport implements McpTransport {
  private child: ChildProcessWithoutNullStreams | null = null;
  private initialized = false;
  private buffer = "";
  private pending = new Map<
    string,
    { resolve: (value: JsonRpcResponse) => void; reject: (reason?: unknown) => void }
  >();

  constructor(
    private readonly command = process.env.YARGI_MCP_COMMAND ?? "uvx",
    private readonly args = (process.env.YARGI_MCP_ARGS ?? "yargi-mcp")
      .split(/\s+/)
      .filter(Boolean),
    private readonly timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {}

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    if (!this.initialized) await this.initialize();
    return this.rpc("tools/call", { name, arguments: args });
  }

  private async initialize(): Promise<void> {
    await this.rpc("initialize", {
      protocolVersion: "2025-11-25",
      capabilities: {},
      clientInfo: { name: "hukukai-api", version: "0.3.0" },
    });
    this.initialized = true;
    this.write({ jsonrpc: "2.0", method: "notifications/initialized", params: {} });
  }

  private async rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = randomUUID();
    const response = await new Promise<JsonRpcResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Yargı MCP stdio timeout for ${method}`));
      }, this.timeoutMs);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: (reason) => {
          clearTimeout(timeout);
          reject(reason);
        },
      });
      this.write({ jsonrpc: "2.0", id, method, params });
    });
    if (response.error) {
      throw new Error(
        `Yargı MCP ${method} failed: ${response.error.message ?? response.error.code}`,
      );
    }
    return response.result;
  }

  private ensureChild(): ChildProcessWithoutNullStreams {
    if (this.child) return this.child;
    this.child = spawn(this.command, this.args, { stdio: ["pipe", "pipe", "pipe"] });
    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk: string) => this.read(chunk));
    this.child.stderr.setEncoding("utf8");
    this.child.stderr.on("data", (chunk: string) => {
      if (process.env.YARGI_MCP_STDERR === "debug") {
        console.warn(`[yargi-mcp] ${chunk.trim()}`);
      }
    });
    this.child.on("exit", (code, signal) => {
      const err = new Error(`Yargı MCP stdio exited (${code ?? signal ?? "unknown"})`);
      for (const pending of this.pending.values()) pending.reject(err);
      this.pending.clear();
      this.child = null;
      this.initialized = false;
    });
    return this.child;
  }

  private write(payload: Record<string, unknown>): void {
    this.ensureChild().stdin.write(`${JSON.stringify(payload)}\n`);
  }

  private read(chunk: string): void {
    this.buffer += chunk;
    let newline = this.buffer.indexOf("\n");
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (line) this.handleLine(line);
      newline = this.buffer.indexOf("\n");
    }
  }

  private handleLine(line: string): void {
    let message: JsonRpcResponse;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (message.id === undefined || message.id === null) return;
    const pending = this.pending.get(String(message.id));
    if (!pending) return;
    this.pending.delete(String(message.id));
    pending.resolve(message);
  }
}

// --- Stub client (dev/test) ---

export class StubYargiMcpClient implements YargiMcpClient {
  async search(params: SearchParams): Promise<{ items: LegalDecision[]; total?: number }> {
    const { court, keywords } = params;
    return {
      items: [
        {
          id: `stub-${court}-1`,
          court,
          daire: params.daire ?? "1. Hukuk Dairesi",
          date: params.dateFrom ?? "2024-01-15",
          esasNo: "2023/1234",
          kararNo: "2024/5678",
          snippet: `Örnek ${court} kararı — "${keywords}" araması için stub sonuç.`,
          url: `https://example.com/${court}/stub-1`,
        },
      ],
      total: 1,
    };
  }

  async getDecision(params: GetDecisionParams): Promise<DecisionText> {
    return {
      id: params.decisionId,
      court: params.court,
      markdown: `# Karar ${params.decisionId}\n\nBu bir stub karar metnidir.\n\n## Gerekçe\n\n${params.decisionId} numaralı karar için stub içerik.`,
      url: `https://example.com/${params.court}/${params.decisionId}`,
    };
  }
}

// --- Singleton ---

let client: YargiMcpClient | null = null;

export function getYargiMcpClient(): YargiMcpClient {
  if (client) return client;

  const transport = process.env.YARGI_MCP_TRANSPORT ?? "stub";

  switch (transport) {
    case "stub":
      client = new StubYargiMcpClient();
      break;
    case "stdio":
      client = new McpYargiClient(new StdioMcpTransport());
      break;
    case "http":
      client = new McpYargiClient(
        new HttpMcpTransport(process.env.YARGI_MCP_URL ?? DEFAULT_HTTP_MCP_URL),
      );
      break;
    default:
      client = new StubYargiMcpClient();
  }

  return client;
}

export function setYargiMcpClient(c: YargiMcpClient): void {
  client = c;
}
