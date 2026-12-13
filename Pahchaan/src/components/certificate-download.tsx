"use client";
import { useState } from "react";

export function CertificateDownload({
  href,
  format,
  className,
  children,
}: {
  href: string;
  format: "png" | "pdf";
  className?: string;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function download() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok)
        throw new Error(
          (await response.json()).error || "Could not download certificate",
        );
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `TalentYug-certificate.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Download failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <span>
      <a
        href={href}
        download={`TalentYug-certificate.${format}`}
        className={className}
        aria-disabled={busy}
        onClick={(event) => {
          event.preventDefault();
          void download();
        }}
      >
        {busy ? "Preparing download…" : children}
      </a>
      {error && (
        <span
          role="alert"
          style={{
            display: "block",
            fontSize: 12,
            color: "#a13932",
            marginTop: 8,
          }}
        >
          {error}
        </span>
      )}
    </span>
  );
}
