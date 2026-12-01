import { IconCheck } from "./icons";

const FEATURES = [
  "L'icona si colora da sola sul sito di una farmacia",
  "Tasto destro su un link, un testo o un'immagine",
  "Screenshot della scheda in un clic",
];

/** A static replica of the extension popup, so the section shows the real thing. */
function PopupMock() {
  return (
    <div className="glass mx-auto w-full max-w-[340px] rounded-[26px] p-3 text-left">
      <div className="flex items-center gap-1.5 px-1 pb-3">
        <span className="size-2.5 rounded-full bg-stop/70" />
        <span className="size-2.5 rounded-full bg-wait/70" />
        <span className="size-2.5 rounded-full bg-go/70" />
        <span className="ml-3 flex-1 truncate rounded-full bg-white/70 px-3 py-1 text-[0.72rem] text-ink-mute">farmaciaeuropea.it</span>
        <span className="flex size-6 items-center justify-center rounded-md bg-ink shadow-[0_0_0_3px_rgb(15_157_88/0.35)]">
          <span className="flex flex-col gap-[1.5px]">
            <span className="size-[3.5px] rounded-full bg-white/20" />
            <span className="size-[3.5px] rounded-full bg-white/20" />
            <span className="size-[3.5px] rounded-full bg-go" />
          </span>
        </span>
      </div>
      <div className="rounded-[18px] bg-[#f4f6fa] p-3.5">
        <div className="flex items-center gap-2 text-[0.8rem] font-semibold">
          <span className="flex flex-col gap-[2px] rounded-[5px] bg-ink px-[5px] py-[3px]">
            <span className="size-[4px] rounded-full bg-white/20" />
            <span className="size-[4px] rounded-full bg-white/20" />
            <span className="size-[4px] rounded-full bg-go" />
          </span>
          Clic Giusto
          <span className="ml-auto text-[0.7rem] font-normal text-ink-mute">farmaciaeuropea.it</span>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_0_0_1px_rgb(11_18_32/0.06)]">
          <span className="flex flex-col gap-1 rounded-full bg-ink p-[5px]">
            <span className="size-2 rounded-full bg-white/15" />
            <span className="size-2 rounded-full bg-white/15" />
            <span className="size-2 rounded-full bg-go shadow-[0_0_10px_2px_rgb(15_157_88/0.6)]" />
          </span>
          <div>
            <p className="text-[0.9rem] leading-tight font-semibold">Risulta autorizzata</p>
            <p className="mt-1 text-[0.75rem] leading-snug text-ink-soft">
              Nell&apos;elenco del Ministero della Salute per la vendita online di farmaci senza ricetta.
            </p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center rounded-full bg-white py-1.5 pr-1.5 pl-3 shadow-[0_0_0_1px_rgb(11_18_32/0.06)]">
          <span className="flex-1 text-[0.72rem] text-ink-mute">Link, annuncio o farmaco</span>
          <span className="flex size-6 items-center justify-center rounded-full bg-ink text-[0.7rem] text-white">→</span>
        </div>
      </div>
    </div>
  );
}

export function Extension() {
  return (
    <section id="estensione" className="mx-auto grid max-w-5xl items-center gap-10 px-5 py-16 md:grid-cols-2">
      <div className="text-center md:text-left">
        <h2 className="text-[2.1rem] leading-[1.05] font-medium tracking-[-0.03em] sm:text-[2.6rem]">
          Mentre navighi. <span className="text-ink-mute">Senza copiare niente.</span>
        </h2>
        <p className="mt-4 text-[1.05rem] leading-relaxed text-ink-soft">
          Con l&apos;estensione per Chrome il controllo arriva sul sito che stai guardando.
        </p>
        <ul className="mt-6 space-y-2.5 text-left">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-3 text-[0.95rem]">
              <span className="flex size-6 flex-none items-center justify-center rounded-full bg-go/10 text-go">
                <IconCheck width={14} height={14} strokeWidth={2.5} />
              </span>
              {f}
            </li>
          ))}
        </ul>
        <a
          href="/clic-giusto-estensione-chrome.zip"
          download
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3 text-[0.9rem] font-semibold text-white"
        >
          Scarica l&apos;estensione
        </a>
        <p className="mt-3 text-[0.78rem] leading-relaxed text-ink-mute">
          Estrai il file, apri <code>chrome://extensions</code>, attiva la modalità sviluppatore e scegli
          &laquo;Carica estensione non pacchettizzata&raquo;.
        </p>
      </div>
      <PopupMock />
    </section>
  );
}
