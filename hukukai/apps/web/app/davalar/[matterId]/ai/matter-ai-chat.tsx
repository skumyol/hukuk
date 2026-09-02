"use client";

import type { AiAskResponse } from "@hukukai/contracts";
import { useRef, useState } from "react";

type ChatMessage = {
  id: string;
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

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content: input.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    setStreamingText("");

    abortRef.current?.abort();
    abortRef.current = new AbortController();

    try {
      const res = await fetch("/api/ai.ask.stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matterId,
          mode: "qa",
          message: userMsg.content,
        }),
        signal: abortRef.current.signal,
      });

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            id: crypto.randomUUID(),
            content: "API hatası. Lütfen tekrar deneyin.",
            notice: "error",
          },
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
                {
                  role: "assistant",
                  id: crypto.randomUUID(),
                  content: delta.message,
                  notice: "error",
                },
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
            id: crypto.randomUUID(),
            content: fullText,
            confidence: doneData?.confidence,
            verification: doneData?.status,
          },
        ]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          id: crypto.randomUUID(),
          content: "Bağlantı hatası.",
          notice: "error",
        },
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
        {messages.map((msg) => (
          <div key={msg.id} className={`ai-chat-msg ai-chat-msg-${msg.role}`}>
            <div className="ai-chat-msg-content">{msg.content}</div>
            {msg.confidence !== undefined && (
              <div className="ai-chat-meta">
                <span className={`ai-chat-badge ai-chat-badge-${msg.verification}`}>
                  {msg.verification === "answered"
                    ? "Yanıtlandı"
                    : msg.verification === "rejected"
                      ? "Reddedildi"
                      : "Uyarılı"}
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
    </div>
  );
}
