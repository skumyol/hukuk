"use client";

import { useRef, useState } from "react";
import type { AiAskResponse } from "@hukukai/contracts";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: AiAskResponse["citations"];
  confidence?: number;
  verification?: string;
  notice?: string;
};

export function MatterAiChat({ matterId }: { matterId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg: ChatMessage = { role: "user", content: input.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setStreamingText("");

    try {
      const res = await fetch("/api/ai.ask.stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matterId,
          mode: "qa",
          message: userMsg.content,
        }),
      });

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "API hatası. Lütfen tekrar deneyin.", notice: "error" },
        ]);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";
      let fullText = "";
      let doneData: { runId?: string; status?: string; confidence?: number } | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (!json) continue;

          try {
            const delta = JSON.parse(json);
            if (delta.type === "text") {
              fullText += delta.content;
              setStreamingText(fullText);
            } else if (delta.type === "done") {
              doneData = delta;
            } else if (delta.type === "error") {
              setMessages((prev) => [
                ...prev,
                { role: "assistant", content: delta.message, notice: "error" },
              ]);
              setStreamingText("");
              return;
            }
          } catch {
            // skip malformed SSE
          }
        }
      }

      if (fullText) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: fullText,
            confidence: doneData?.confidence,
            verification: doneData?.status,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Bağlantı hatası.", notice: "error" },
      ]);
    } finally {
      setLoading(false);
      setStreamingText("");
    }
  }

  return (
    <div className="ai-chat-container">
      <div className="ai-chat-messages">
        {messages.length === 0 && !streamingText && (
          <div className="ai-chat-empty">
            <p>Bu dosya için hukuki soru sorabilirsiniz.</p>
            <p className="ai-chat-hint">Örn: &quot;Bu davada hangi belgeler eksik?&quot;</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`ai-chat-msg ai-chat-msg-${msg.role}`}>
            <div className="ai-chat-msg-content">{msg.content}</div>
            {msg.confidence !== undefined && (
              <div className="ai-chat-meta">
                <span className={`ai-chat-badge ai-chat-badge-${msg.verification}`}>
                  {msg.verification === "answered" ? "Yanıtlandı" : msg.verification === "rejected" ? "Reddedildi" : "Uyarılı"}
                </span>
                <span className="ai-chat-confidence">
                  Güven: %{Math.round((msg.confidence ?? 0) * 100)}
                </span>
              </div>
            )}
          </div>
        ))}
        {streamingText && (
          <div className="ai-chat-msg ai-chat-msg-assistant">
            <div className="ai-chat-msg-content">{streamingText}</div>
            <div className="ai-chat-typing">yazıyor...</div>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="ai-chat-input-form">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Hukuki soru sor..."
          disabled={loading}
          className="ai-chat-input"
        />
        <button type="submit" disabled={loading || !input.trim()} className="ai-chat-send">
          {loading ? "..." : "Gönder"}
        </button>
      </form>

      <style>{`
        .ai-chat-container { display: flex; flex-direction: column; gap: 1rem; height: 100%; }
        .ai-chat-messages { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 0.75rem; min-height: 300px; }
        .ai-chat-empty { text-align: center; padding: 2rem; color: var(--muted, #6b7280); }
        .ai-chat-hint { font-size: 0.875rem; margin-top: 0.5rem; }
        .ai-chat-msg { padding: 0.75rem 1rem; border-radius: 0.5rem; max-width: 85%; }
        .ai-chat-msg-user { background: var(--accent, #3b82f6); color: white; align-self: flex-end; }
        .ai-chat-msg-assistant { background: var(--surface-2, #f3f4f6); align-self: flex-start; }
        .ai-chat-msg-content { white-space: pre-wrap; word-break: break-word; }
        .ai-chat-meta { display: flex; gap: 0.5rem; margin-top: 0.5rem; font-size: 0.75rem; }
        .ai-chat-badge { padding: 0.125rem 0.5rem; border-radius: 0.25rem; font-weight: 500; }
        .ai-chat-badge-answered { background: #d1fae5; color: #065f46; }
        .ai-chat-badge-rejected { background: #fee2e2; color: #991b1b; }
        .ai-chat-badge-warning { background: #fef3c7; color: #92400e; }
        .ai-chat-confidence { color: var(--muted, #6b7280); }
        .ai-chat-typing { font-size: 0.75rem; color: var(--muted, #6b7280); margin-top: 0.25rem; }
        .ai-chat-input-form { display: flex; gap: 0.5rem; }
        .ai-chat-input { flex: 1; padding: 0.625rem 0.875rem; border: 1px solid var(--border, #e5e7eb); border-radius: 0.5rem; font-size: 0.875rem; }
        .ai-chat-send { padding: 0.625rem 1.25rem; background: var(--accent, #3b82f6); color: white; border: none; border-radius: 0.5rem; cursor: pointer; font-weight: 500; }
        .ai-chat-send:disabled { opacity: 0.5; cursor: not-allowed; }
      `}</style>
    </div>
  );
}
