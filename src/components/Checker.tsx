"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckResult, CheckStatus } from "@/lib/engine/types";
import { IconAlert, IconArrow, IconCheck, IconDash, IconImage, IconLink, IconX } from "./icons";
import { ShareBox } from "./ShareBox";
import { TrafficLight } from "./TrafficLight";

type Img = { data: string; mediaType: "image/jpeg"; preview: string };
type Phase = "idle" | "loading" | "confirm" | "result" | "error";

function looksLikeName(t: string) {
  const q = t.trim();
  return q.length >= 2 && q.length <= 30 && q.split(/\s+/).length <= 3 && !/[/@]|\.[a-z]{2,}|https?:/i.test(q);
}
type Reading = { name: string; aic: string; principle: string; category: string };

const CATEGORY: Record<string, string> = {
  medicinale: "medicinale",
  dispositivo_medico: "dispositivo medico",
  integratore: "integratore",
  cosmetico: "cosmetico",
};

const STEPS = [
  "Leggo il contenuto",
  "Cerco il venditore nell'elenco del Ministero",
  "Controllo il logo comune europeo",
  "Cerco farmaci con ricetta e segnali di rischio",
];

const AIFA_URL = "https://www.aifa.gov.it/contrasto-al-crimine-farmaceutico";

async function compressImage(file: File): Promise<Img> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const max = 1600;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return { data: dataUrl.split(",")[1], mediaType: "image/jpeg", preview: dataUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Checker() {
  const [text, setText] = useState("");
  const [image, setImage] = useState<Img | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [suggestions, setSuggestions] = useState<{ label: string; type: string }[]>([]);
  const [active, setActive] = useState(-1);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  // Type-ahead for medicine names: only while the text looks like a name, not a link or a message.
  const nameLike = looksLikeName(text) && phase === "idle";
  const shown = nameLike ? suggestions : [];
  useEffect(() => {
    const q = text.trim();
    if (!looksLikeName(q) || phase !== "idle") return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((j) => {
          const list = (j.suggestions ?? []) as { label: string; type: string }[];
          // hide the list once the text already is the chosen name
          setSuggestions(list.length === 1 && list[0].label.toLowerCase() === q.toLowerCase() ? [] : list);
          setActive(-1);
        })
        .catch(() => {});
    }, 140);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text, phase]);

  const run = useCallback(async (t: string, img: Img | null) => {
    if (!t.trim() && !img) return;
    setPhase("loading");
    setStep(0);
    setError("");
    const ticker = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 650);
    const minDelay = new Promise((r) => setTimeout(r, 2400));
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: t, image: img ? { data: img.data, mediaType: img.mediaType } : undefined }),
      });
      const json = await res.json();
      await minDelay;
      if (!res.ok) throw new Error(json.error ?? "Qualcosa è andato storto");
      setResult(json);
      setPhase("result");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Qualcosa è andato storto");
      setPhase("error");
    } finally {
      clearInterval(ticker);
    }
  }, []);

  /** Photo flow, step 1: read the photo; a medicine box goes to "is this the name?". */
  const readPhoto = useCallback(
    async (img: Img) => {
      setPhase("loading");
      setStep(0);
      setError("");
      try {
        const res = await fetch("/api/read", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ image: { data: img.data, mediaType: img.mediaType } }),
        });
        const json = await res.json();
        if (json.read?.kind === "confezione_farmaco") {
          setReading({
            name: json.read.name ?? "",
            aic: json.read.aic ?? "",
            principle: json.read.principle ?? "",
            category: json.read.category ?? "",
          });
          setPhase("confirm");
          return;
        }
      } catch {
        /* fall back to the full check */
      }
      run(text, img);
    },
    [run, text],
  );

  /** Photo flow, step 2: search AIFA with the confirmed name / AIC code. */
  const confirmSearch = useCallback(async (r: Reading) => {
    setPhase("loading");
    setStep(1);
    try {
      const [res] = await Promise.all([
        fetch("/api/check", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ medicine: r }),
        }),
        new Promise((ok) => setTimeout(ok, 1400)),
      ]);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json);
      setPhase("result");
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Qualcosa è andato storto");
      setPhase("error");
    }
  }, []);

  const acceptFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      const heic = /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type);
      if (heic || !file.type.startsWith("image/")) {
        setError(
          heic
            ? "Le foto HEIC dell'iPhone non si aprono nel browser: fai uno screenshot della foto oppure esportala in JPG."
            : "Questo file non è un'immagine: trascina una foto o uno screenshot (JPG o PNG).",
        );
        setPhase("error");
        return;
      }
      try {
        const img = await compressImage(file);
        setImage(img);
        readPhoto(img);
      } catch {
        setError("Non riusciamo ad aprire questa immagine: prova con uno screenshot in JPG o PNG.");
        setPhase("error");
      }
    },
    [readPhoto],
  );

  // Drag & drop anywhere on the page, paste screenshots from the clipboard.
  useEffect(() => {
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current++;
      setDragging(true);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      acceptFile(e.dataTransfer?.files[0]);
    };
    const paste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (file) {
        e.preventDefault();
        acceptFile(file);
      }
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, [acceptFile]);

  const reset = () => {
    setPhase("idle");
    setResult(null);
    setImage(null);
    setReading(null);
    setText("");
  };

  return (
    <div className="relative w-full">
      <DropOverlay show={dragging} />

      <div aria-live="polite" className="sr-only">
        {phase === "loading" && "Verifica in corso"}
        {phase === "result" && result && `${result.title}. ${result.summary}`}
      </div>

      <AnimatePresence mode="wait">
        {(phase === "idle" || phase === "error") && (
          <motion.div
            key="input"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
          >
            <form
              className="card-shadow rounded-[28px] bg-card p-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                run(text, image);
              }}
            >
              <label htmlFor="input" className="sr-only">
                Link della farmacia o testo dell&apos;annuncio
              </label>
              <textarea
                id="input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (shown.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                    e.preventDefault();
                    const n = shown.length;
                    setActive((a) => (e.key === "ArrowDown" ? (a + 1) % n : (a - 1 + n) % n));
                    return;
                  }
                  if (e.key === "Escape") {
                    setSuggestions([]);
                    return;
                  }
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    const pick = active >= 0 ? shown[active]?.label : null;
                    setSuggestions([]);
                    if (pick) setText(pick);
                    run(pick ?? text, pick ? null : image);
                  }
                }}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={shown.length > 0}
                aria-controls="medicine-suggestions"
                aria-activedescendant={active >= 0 ? `sug-${active}` : undefined}
                rows={2}
                placeholder="Incolla un link, il testo di un annuncio o scrivi il nome di un farmaco…"
                className="block w-full resize-none rounded-[20px] bg-transparent px-4 pt-3.5 pb-1 text-[1.05rem] leading-relaxed text-ink outline-none placeholder:text-ink-mute"
              />
              <div className="flex items-center justify-between gap-2 px-1.5 pb-0.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[0.92rem] font-medium text-ink-soft transition hover:bg-paper hover:text-ink"
                >
                  <IconImage />
                  <span>
                    Screenshot<span className="hidden sm:inline"> dell&apos;annuncio</span>
                  </span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => acceptFile(e.target.files?.[0])}
                />
                <button
                  type="submit"
                  disabled={!text.trim() && !image}
                  className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-6 text-[0.98rem] font-semibold text-white shadow-[0_8px_20px_-8px_rgb(11_18_32/0.7)] transition enabled:hover:-translate-y-px enabled:active:translate-y-0 disabled:opacity-35"
                >
                  Verifica
                  <IconArrow className="transition group-enabled:group-hover:translate-x-0.5" />
                </button>
              </div>
            </form>
            <AnimatePresence>
              {shown.length > 0 && (
                <motion.ul
                  id="medicine-suggestions"
                  role="listbox"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.15 }}
                  className="card-shadow absolute inset-x-0 z-30 mt-2 overflow-hidden rounded-[22px] bg-card p-1.5 text-left"
                >
                  {shown.map((sg, i) => (
                    <li
                      key={sg.label}
                      id={`sug-${i}`}
                      role="option"
                      aria-selected={i === active}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setText(sg.label);
                        setSuggestions([]);
                        run(sg.label, null);
                      }}
                      onMouseEnter={() => setActive(i)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-[1rem] ${
                        i === active ? "bg-paper" : ""
                      }`}
                    >
                      <span className="font-medium text-ink">{sg.label}</span>
                      <span className="text-[0.75rem] font-medium text-ink-mute">{sg.type}</span>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>

            {phase === "error" && (
              <p role="alert" className="mt-3 text-center text-[0.95rem] font-medium text-stop">
                {error}
              </p>
            )}
          </motion.div>
        )}

        {phase === "confirm" && reading && (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: "spring", stiffness: 260, damping: 26 }}
          >
            <form
              className="card-shadow flex flex-col gap-6 rounded-[28px] bg-card p-6 text-left sm:flex-row sm:p-7"
              onSubmit={(e) => {
                e.preventDefault();
                confirmSearch(reading);
              }}
            >
              {image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image.preview}
                  alt="La foto caricata"
                  className="h-48 w-36 shrink-0 -rotate-3 self-center rounded-[22px] object-cover shadow-[0_18px_40px_-16px_rgb(11_18_32/0.45)] ring-1 ring-line"
                />
              )}
              <div className="flex flex-1 flex-col">
                <p className="text-[0.8rem] font-semibold tracking-[0.08em] text-ink-mute uppercase">Abbiamo letto la confezione</p>
                <h2 className="mt-1.5 text-[1.6rem] leading-tight font-semibold tracking-[-0.02em]">È questo il nome?</h2>
                {CATEGORY[reading.category] && (
                  <p className="mt-1 text-[0.92rem] text-ink-soft">
                    Sulla scatola: <span className="font-semibold text-ink">{CATEGORY[reading.category]}</span>
                  </p>
                )}
                <label htmlFor="med-name" className="mt-4 text-[0.85rem] font-semibold text-ink-soft">
                  Nome del prodotto
                </label>
                <input
                  id="med-name"
                  value={reading.name}
                  onChange={(e) => setReading({ ...reading, name: e.target.value })}
                  placeholder="Scrivi il nome stampato sulla scatola"
                  className="mt-1.5 min-h-12 rounded-2xl bg-paper px-4 text-[1.05rem] font-semibold outline-none ring-1 ring-line focus:ring-2 focus:ring-accent"
                />
                <label htmlFor="med-aic" className="mt-3 text-[0.85rem] font-semibold text-ink-soft">
                  Codice A.I.C. <span className="font-normal text-ink-mute">(9 cifre vicino al codice a barre, se c&apos;è)</span>
                </label>
                <input
                  id="med-aic"
                  inputMode="numeric"
                  value={reading.aic}
                  onChange={(e) => setReading({ ...reading, aic: e.target.value.replace(/\D/g, "").slice(0, 9) })}
                  placeholder="es. 012345678"
                  className="mt-1.5 min-h-12 rounded-2xl bg-paper px-4 text-[1.05rem] tracking-wider outline-none ring-1 ring-line focus:ring-2 focus:ring-accent"
                />
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    disabled={!reading.name.trim() && !reading.aic.trim()}
                    className="inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-6 text-[0.98rem] font-semibold text-white disabled:opacity-35"
                  >
                    Sì, cerca <IconArrow width={16} height={16} />
                  </button>
                  <button
                    type="button"
                    onClick={reset}
                    className="inline-flex min-h-12 items-center rounded-full px-5 text-[0.95rem] font-semibold text-ink-soft ring-1 ring-line transition hover:bg-paper"
                  >
                    Annulla
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        )}

        {phase === "loading" && (
          <motion.div
            key="loading"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="card-shadow flex flex-col items-center gap-6 rounded-[28px] bg-card p-6 sm:flex-row sm:items-stretch sm:p-7"
          >
            <ScanPreview image={image} text={text} />
            <ol className="flex w-full flex-1 flex-col justify-center gap-3.5">
              {STEPS.map((s, i) => (
                <motion.li
                  key={s}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: i <= step ? 1 : 0.35, x: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className="flex items-center gap-3 text-[1rem]"
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
                      i < step ? "bg-go text-white" : i === step ? "bg-ink text-white" : "bg-paper text-ink-mute"
                    }`}
                  >
                    {i < step ? (
                      <IconCheck width={16} height={16} strokeWidth={2.4} />
                    ) : i === step ? (
                      <span className="size-2 animate-pulse rounded-full bg-white" />
                    ) : (
                      <span className="text-[0.75rem] font-semibold">{i + 1}</span>
                    )}
                  </span>
                  <span className={i === step ? "font-medium text-ink" : "text-ink-soft"}>{s}</span>
                </motion.li>
              ))}
            </ol>
          </motion.div>
        )}

        {phase === "result" && result && (
          <motion.div
            key="result"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: "spring", stiffness: 220, damping: 24 }}
          >
            <ResultCard result={result} onReset={reset} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DropOverlay({ show }: { show: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[rgb(220_232_255/0.55)] backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            initial={{ scale: 0.8, rotate: -6, y: 30 }}
            animate={{ scale: 1, rotate: [-6, 3, -2, 0], y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{
              type: "spring",
              stiffness: 200,
              damping: 14,
              // a spring takes only two keyframes: the wobble runs as a tween
              rotate: { type: "tween", duration: 0.7, ease: "easeOut" },
            }}
            className="relative flex h-72 w-56 flex-col items-center justify-center gap-4 rounded-[34px] border-2 border-dashed border-accent/50 bg-white/80 text-center shadow-[0_40px_80px_-30px_rgb(31_86_245/0.6)]"
          >
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
              className="flex size-16 items-center justify-center rounded-2xl bg-accent text-white shadow-[0_12px_30px_-8px_rgb(31_86_245/0.8)]"
            >
              <IconImage width={30} height={30} />
            </motion.div>
            <div>
              <p className="text-[1.15rem] font-semibold">Lascia qui lo screenshot</p>
              <p className="mt-1 text-[0.95rem] text-ink-soft">lo leggiamo noi</p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const LINK_RE = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24})(?:[/?#][^\s]*)?/gi;

function shortHost(raw: string) {
  return raw.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0];
}

/** The message with every link turned into a compact domain chip. */
function MessageWithChips({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(text.slice(last, i));
    parts.push(
      <span key={i} className="rounded-md bg-accent/10 px-1 font-semibold text-accent [box-decoration-break:clone] [overflow-wrap:anywhere]">
        <IconLink width={9} height={9} strokeWidth={2.6} className="mr-0.5 inline align-[-1px]" />
        {shortHost(m[0])}
      </span>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function ScanPreview({ image, text }: { image: Img | null; text: string }) {
  const trimmed = text.trim();
  const onlyLink = !image && /^\S+$/.test(trimmed) && new RegExp(LINK_RE.source, "i").test(trimmed);

  return (
    <motion.div
      initial={{ rotate: -8, y: -30, scale: 1.1, opacity: 0 }}
      animate={{ rotate: -3, y: 0, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 180, damping: 16 }}
      className="relative h-52 w-40 shrink-0 overflow-hidden rounded-[22px] bg-paper text-left shadow-[0_18px_40px_-16px_rgb(11_18_32/0.45)] ring-1 ring-line"
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image.preview} alt="" className="size-full object-cover" />
      ) : onlyLink ? (
        /* A tiny browser window: the domain sits in the address bar, never cut mid-word. */
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-1 px-2.5 pt-2.5">
            <span className="size-1.5 rounded-full bg-stop/60" />
            <span className="size-1.5 rounded-full bg-wait/60" />
            <span className="size-1.5 rounded-full bg-go/60" />
          </div>
          <div className="mx-2 mt-2 flex items-start gap-1 rounded-xl bg-white px-2 py-1.5 text-[0.62rem] leading-tight font-semibold text-ink ring-1 ring-line">
            <IconLink width={10} height={10} strokeWidth={2.4} className="mt-px shrink-0 text-ink-mute" />
            <span className="[overflow-wrap:anywhere]">{shortHost(trimmed)}</span>
          </div>
          <div className="mt-3 space-y-1.5 px-3">
            <div className="h-10 rounded-lg bg-white ring-1 ring-line" />
            <div className="h-1.5 w-4/5 rounded-full bg-ink/10" />
            <div className="h-1.5 w-3/5 rounded-full bg-ink/10" />
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <div className="h-8 rounded-md bg-white ring-1 ring-line" />
              <div className="h-8 rounded-md bg-white ring-1 ring-line" />
            </div>
          </div>
        </div>
      ) : (
        /* A tiny chat: the message as a bubble, links as chips. */
        <div className="flex h-full flex-col justify-start gap-1.5 p-2.5 pt-3">
          <div className="mb-1 flex items-center gap-1.5 px-0.5">
            <span className="size-4 rounded-full bg-ink/15" />
            <span className="h-1.5 w-12 rounded-full bg-ink/15" />
          </div>
          <p className="line-clamp-[8] rounded-2xl rounded-tl-md bg-white px-2.5 py-2 text-[0.66rem] leading-snug text-ink [overflow-wrap:anywhere] shadow-[0_1px_2px_rgb(11_18_32/0.08)]">
            <MessageWithChips text={trimmed} />
          </p>
        </div>
      )}
      <span className="scanline absolute inset-x-0 h-[3px] bg-accent shadow-[0_0_18px_6px_rgb(31_86_245/0.45)]" />
    </motion.div>
  );
}

const STATUS: Record<CheckStatus, { icon: React.ReactNode; cls: string; sr: string }> = {
  pass: { icon: <IconCheck width={16} height={16} strokeWidth={2.4} />, cls: "bg-go/12 text-go", sr: "Superato" },
  fail: { icon: <IconX width={16} height={16} strokeWidth={2.4} />, cls: "bg-stop/12 text-stop", sr: "Problema" },
  warn: { icon: <IconAlert width={16} height={16} strokeWidth={2.2} />, cls: "bg-wait/15 text-wait", sr: "Attenzione" },
  skip: { icon: <IconDash width={16} height={16} strokeWidth={2.4} />, cls: "bg-paper text-ink-mute", sr: "Non verificabile" },
};

const TONE = {
  red: { chip: "bg-stop text-white", label: "Rosso", ring: "ring-stop/20" },
  yellow: { chip: "bg-wait text-white", label: "Giallo", ring: "ring-wait/25" },
  green: { chip: "bg-go text-white", label: "Verde", ring: "ring-go/20" },
};

function ResultCard({ result, onReset }: { result: CheckResult; onReset: () => void }) {
  const tone = TONE[result.verdict];
  return (
    <article className={`card-shadow overflow-hidden rounded-[28px] bg-card text-left ring-4 ${tone.ring}`}>
      <header className="flex items-start gap-5 p-6 sm:p-8">
        <TrafficLight verdict={result.verdict} size={20} />
        <div className="min-w-0 flex-1">
          <span className={`inline-flex rounded-full px-3 py-1 text-[0.78rem] font-semibold tracking-wide uppercase ${tone.chip}`}>
            {tone.label}
          </span>
          <h2 className="mt-3 text-[2rem] leading-[1.05] font-semibold tracking-[-0.02em] sm:text-[2.4rem]">{result.title}</h2>
          <p className="mt-3 text-[1.05rem] leading-relaxed text-ink-soft">{result.summary}</p>
        </div>
      </header>

      {result.seller && (
        <div className="mx-6 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.92rem] sm:mx-8">
          <span className="font-semibold text-ink">{result.seller.domain}</span>
          {result.seller.entry ? (
            <span className="text-ink-soft">
              {result.seller.entry.nome} · {result.seller.entry.comune} ({result.seller.entry.provincia})
            </span>
          ) : (
            <span className="text-ink-soft">non presente nell&apos;elenco consultato</span>
          )}
          {result.seller.entry?.simulato && (
            <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[0.75rem] font-semibold text-accent">dato simulato</span>
          )}
        </div>
      )}

      <ul className="divide-y divide-line px-6 sm:px-8">
        {result.checks.map((c, i) => {
          const s = STATUS[c.status];
          return (
            <motion.li
              key={c.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 + i * 0.07 }}
              className="flex gap-3.5 py-3.5"
            >
              <span className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${s.cls}`}>
                {s.icon}
                <span className="sr-only">{s.sr}</span>
              </span>
              <div>
                <p className="text-[0.98rem] font-semibold">{c.label}</p>
                <p className="mt-0.5 text-[0.93rem] leading-relaxed text-ink-soft">{c.detail}</p>
              </div>
            </motion.li>
          );
        })}
      </ul>

      {result.readText && (
        <details className="mx-6 mt-1 rounded-2xl bg-paper px-4 py-3 text-[0.88rem] text-ink-soft sm:mx-8">
          <summary className="cursor-pointer font-medium text-ink">Testo letto dallo screenshot</summary>
          <p className="mt-2 whitespace-pre-wrap">{result.readText}</p>
        </details>
      )}

      <div className="mt-4 border-t border-line bg-[linear-gradient(180deg,#fbfcfe,#f4f6fa)] p-6 sm:p-8">
        <p className="text-[1.2rem] font-semibold tracking-tight">Cosa fare adesso</p>
        <ul className="mt-3 space-y-2">
          {result.nextSteps.map((n) => (
            <li key={n} className="flex gap-2.5 text-[1rem] leading-relaxed">
              <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-ink" />
              {n}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-[0.95rem] font-semibold text-white">
            Chiedi al tuo farmacista
          </span>
          {result.verdict === "red" && result.kind !== "farmaco" && (
            <a
              href={AIFA_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-[0.95rem] font-semibold text-ink ring-1 ring-line transition hover:bg-white"
            >
              Segnala ad AIFA <IconArrow width={16} height={16} />
            </a>
          )}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event("clicgiusto:locate"))}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-[0.95rem] font-semibold text-ink ring-1 ring-line transition hover:bg-white"
          >
            Farmacie autorizzate vicino a te
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-11 items-center rounded-full px-5 text-[0.95rem] font-semibold text-accent transition hover:bg-accent/8"
          >
            Nuova verifica
          </button>
        </div>
        {result.shareText && <ShareBox text={result.shareText} />}
        <p className="mt-5 text-[0.8rem] leading-relaxed text-ink-mute">
          Fonte:{" "}
          {result.kind === "farmaco"
            ? "AIFA, anagrafica dei farmaci (regime di fornitura)"
            : `elenco delle farmacie autorizzate alla vendita online${result.seller?.entry ? ` (${result.seller.entry.fonte})` : ""}`}
          . Questo
          servizio non è diagnostico e non sostituisce medico o farmacista. In caso di malessere chiama il 112. {result.notice}
        </p>
      </div>
    </article>
  );
}
