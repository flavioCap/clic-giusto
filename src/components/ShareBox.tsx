"use client";

import { useState } from "react";
import { IconChat, IconCheck, IconLink } from "./icons";

/** Ready-made explanation the person can forward to a friend or relative. */
export function ShareBox({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the text stays visible to copy by hand */
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        /* cancelled */
      }
    }
    copy();
  }

  return (
    <section aria-label="Condividi il risultato" className="mt-6 rounded-[22px] bg-white p-4 ring-1 ring-line">
      <p className="text-[0.98rem] font-semibold">Avvisa chi te l&apos;ha mandato</p>
      <p className="mt-0.5 text-[0.85rem] text-ink-soft">Un messaggio pronto, con le fonti ufficiali e i link.</p>
      <pre className="mt-3 max-h-40 overflow-auto rounded-2xl bg-paper p-3.5 font-sans text-[0.82rem] leading-relaxed whitespace-pre-wrap text-ink-soft">
        {text}
      </pre>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-go px-5 text-[0.92rem] font-semibold text-white"
        >
          <IconChat width={18} height={18} /> Invia su WhatsApp
        </a>
        <button
          type="button"
          onClick={share}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-[0.92rem] font-semibold text-ink ring-1 ring-line transition hover:bg-paper"
        >
          <IconLink width={18} height={18} /> Condividi
        </button>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-[0.92rem] font-semibold text-accent transition hover:bg-accent/8"
        >
          {copied ? <IconCheck width={18} height={18} /> : null}
          {copied ? "Copiato" : "Copia il testo"}
        </button>
      </div>
    </section>
  );
}
