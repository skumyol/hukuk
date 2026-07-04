"use client";

import { useState } from "react";

type DocumentUploadFormProps = {
  matterId: string;
  onUploaded: () => void;
};

const ALLOWED_MIMES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
  "application/x-udf",
];

export function DocumentUploadForm({ matterId, onUploaded }: DocumentUploadFormProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatus(null);
    setUploading(true);

    try {
      if (!ALLOWED_MIMES.includes(file.type)) {
        throw new Error(`Desteklenmeyen dosya türü: ${file.type}`);
      }

      setStatus("Yükleme URL'i alınıyor…");

      // 1. Request upload URL
      const tokenRes = await fetch("/api/document-request-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matterId,
          filename: file.name,
          mime: file.type,
          byteSize: file.size,
        }),
      });

      if (!tokenRes.ok) throw new Error("Yükleme URL'i alınamadı");
      const tokenData = await tokenRes.json();
      const { documentId, uploadUrl } = tokenData;

      // 2. Upload file to storage
      setStatus("Dosya yükleniyor…");
      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        body: file,
      });

      if (!uploadRes.ok) throw new Error("Dosya yükleme başarısız");

      // 3. Compute SHA256
      setStatus("SHA256 hesaplanıyor…");
      const arrayBuffer = await file.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
      const sha256 = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      // 4. Commit upload
      setStatus("Belge işleniyor…");
      const commitRes = await fetch("/api/document-commit-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matterId, documentId, sha256 }),
      });

      if (!commitRes.ok) throw new Error("Belge işleme başarısız");

      setStatus("Belge yüklendi ve işleniyor.");
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="document-upload-form">
      <label className="upload-label">
        <span className="upload-button primary-button">
          {uploading ? "Yükleniyor…" : "Belge yükle"}
        </span>
        <input
          type="file"
          accept={ALLOWED_MIMES.join(",")}
          onChange={handleFileChange}
          disabled={uploading}
          style={{ display: "none" }}
        />
      </label>
      {status && <p className="upload-status">{status}</p>}
      {error && <p className="upload-error">{error}</p>}
    </div>
  );
}
