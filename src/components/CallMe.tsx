"use client";

import { useState } from "react";
import { IconPhone } from "./icons";

/** "Ti chiamiamo noi": the phone rings and the Clic Giusto line starts. Free for the person called. */
export function CallMe() {
  const [to, setTo] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "ok" | "error">("idle");
  const [msg, setMsg] = useState("");

  async function call(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    try {
      const res = await fetch("/api/call", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ to }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setState("ok");
      setMsg("Il telefono sta per squillare. Rispondi e segui la voce.");
    } catch (err) {
      setState("error");
      setMsg(err instanceof Error ? err.message : "Non riusciamo a chiamarti.");
    }
  }

  return (
    <form onSubmit={call} className="card-shadow mx-auto mt-10 max-w-xl rounded-[24px] bg-card p-5 text-left">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-wait/15 text-wait">
          <IconPhone width={22} height={22} />
        </span>
        <div>
          <p className="text-[1.05rem] font-semibold">Preferisci parlare? Ti chiamiamo noi</p>
          <p className="mt-0.5 text-[0.9rem] text-ink-soft">
            Lascia il numero: ti chiamiamo e una voce ti guida, con i tasti del telefono. La chiamata per te è gratuita.
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="callme" className="sr-only">
          Numero di cellulare
        </label>
        <input
          id="callme"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="Il tuo cellulare, es. 333 123 4567"
          className="min-h-12 flex-1 rounded-2xl bg-paper px-4 text-[1rem] outline-none ring-1 ring-line focus:ring-2 focus:ring-accent"
        />
        <button
          type="submit"
          disabled={state === "busy" || !to.trim()}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-ink px-6 text-[0.98rem] font-semibold text-white disabled:opacity-40"
        >
          <IconPhone width={18} height={18} /> {state === "busy" ? "Chiamo…" : "Chiamami"}
        </button>
      </div>
      {msg && (
        <p role="status" className={`mt-3 text-[0.92rem] font-medium ${state === "error" ? "text-stop" : "text-go"}`}>
          {msg}
        </p>
      )}
      <p className="mt-3 text-[0.7rem] text-ink-mute">Non salviamo il tuo numero: lo usa solo Twilio, il servizio telefonico, per farti questa chiamata.</p>
    </form>
  );
}
