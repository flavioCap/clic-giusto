import { Channels } from "@/components/Channels";
import { Checker } from "@/components/Checker";
import { Extension } from "@/components/Extension";
import { NearbyPharmacies } from "@/components/NearbyPharmacies";
import { IconCheck, IconLock, IconScale, IconShield, IconX, Mark } from "@/components/icons";

function Nav() {
  return (
    <nav className="glass fixed top-4 left-1/2 z-[1200] flex -translate-x-1/2 items-center gap-1 rounded-full py-1.5 pr-1.5 pl-2">
      <a href="#" className="flex items-center gap-2 pr-3 text-[0.95rem] font-semibold tracking-tight whitespace-nowrap">
        <Mark size={30} />
        Clic Giusto
      </a>
      <a href="#come-funziona" className="hidden rounded-full px-3 py-1.5 text-[0.88rem] whitespace-nowrap text-ink-soft transition hover:text-ink sm:block">
        Come funziona
      </a>
      <a href="#mappa" className="hidden rounded-full px-3 py-1.5 text-[0.88rem] whitespace-nowrap text-ink-soft transition hover:text-ink sm:block">
        Mappa
      </a>
      <a href="#canali" className="hidden rounded-full px-3 py-1.5 text-[0.88rem] whitespace-nowrap text-ink-soft transition hover:text-ink sm:block">
        Canali
      </a>
      <a href="#estensione" className="hidden rounded-full px-3 py-1.5 text-[0.88rem] whitespace-nowrap text-ink-soft transition hover:text-ink md:block">
        Estensione
      </a>
      <a href="#verifica" className="rounded-full bg-ink px-4 py-2 text-[0.85rem] font-semibold text-white">
        Verifica
      </a>
    </nav>
  );
}

/** Inline 3D-ish capsule, sits inside the headline like the references' inline pills. */
function CapsuleChip() {
  return (
    <span
      aria-hidden
      className="float relative mx-[0.12em] inline-flex h-[0.78em] w-[1.6em] translate-y-[0.06em] overflow-hidden rounded-full align-baseline shadow-[0_10px_24px_-8px_rgb(31_86_245/0.55),inset_0_-4px_8px_rgb(0_0_0/0.12)]"
      style={{ ["--r" as string]: "-14deg", transform: "rotate(-14deg)" }}
    >
      <span className="h-full w-1/2 bg-[linear-gradient(160deg,#ffffff,#dfe7f5)]" />
      <span className="h-full w-1/2 bg-[linear-gradient(160deg,#5b8cff,#1f56f5)]" />
      <span className="absolute top-[14%] left-[12%] h-[22%] w-[60%] rounded-full bg-white/70 blur-[1px]" />
    </span>
  );
}

function LightChip() {
  return (
    <span
      aria-hidden
      className="relative mx-[0.12em] inline-flex h-[0.72em] translate-y-[0.02em] items-center gap-[0.09em] rounded-full bg-ink px-[0.14em] align-baseline shadow-[0_10px_24px_-8px_rgb(11_18_32/0.6)]"
    >
      <span className="size-[0.36em] rounded-full bg-white/15" />
      <span className="size-[0.36em] rounded-full bg-white/15" />
      <span className="size-[0.36em] rounded-full bg-go shadow-[0_0_14px_3px_rgb(15_157_88/0.75)]" />
    </span>
  );
}

function FloatingCards() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden xl:block">
      <div
        className="float glass absolute top-[24%] -left-56 w-52 rounded-[22px] p-4 text-left"
        style={{ ["--r" as string]: "-7deg", transform: "rotate(-7deg)" }}
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-go text-white">
          <IconCheck width={18} height={18} strokeWidth={2.5} />
        </span>
        <p className="mt-3 text-[0.9rem] leading-snug font-semibold">Risulta nell&apos;elenco del Ministero della Salute</p>
        <p className="mt-1 text-[0.78rem] text-ink-mute">farmaciadelborgo.demo</p>
      </div>
      <div
        className="float-slow absolute top-[31%] -right-56 w-52 rounded-[22px] bg-ink p-4 text-left text-white shadow-[0_30px_60px_-24px_rgb(11_18_32/0.7)]"
        style={{ ["--r" as string]: "6deg", transform: "rotate(6deg)" }}
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-stop">
          <IconX width={18} height={18} strokeWidth={2.5} />
        </span>
        <p className="mt-3 text-[0.9rem] leading-snug font-semibold">&ldquo;Senza ricetta, scrivimi in DM&rdquo;</p>
        <p className="mt-1 text-[0.78rem] text-white/60">Online in Italia è vietato</p>
      </div>
      <div
        className="float glass absolute top-[6%] -right-40 rounded-full px-4 py-2 text-[0.82rem] font-semibold"
        style={{ ["--r" as string]: "4deg", transform: "rotate(4deg)", animationDelay: "-3s" }}
      >
        Solo fonti ufficiali
      </div>
    </div>
  );
}

const PRINCIPLES = [
  {
    icon: IconShield,
    title: "Solo fonti ufficiali",
    text: "Il venditore si verifica sull'elenco del Ministero della Salute delle farmacie autorizzate alla vendita online (D.Lgs. 17/2014).",
  },
  {
    icon: IconScale,
    title: "L'AI legge, le regole decidono",
    text: "L'intelligenza artificiale legge screenshot e messaggi. Il verdetto viene da regole fisse e trasparenti, mai da un modello.",
  },
  {
    icon: IconLock,
    title: "Non salviamo i tuoi dati",
    text: "Nessun account, nessuna pubblicità, niente archivi. Per rispondere usiamo alcuni servizi esterni (Google Gemini per leggere le immagini, Twilio per telefono e WhatsApp, ElevenLabs per la voce, OpenStreetMap per gli indirizzi), che ricevono solo quello che serve.",
  },
];

export default function Home() {
  return (
    <>
      <Nav />
      <main>
        <section id="verifica" className="relative mx-auto max-w-[46rem] px-5 pt-36 pb-6 text-center sm:pt-44">
          <FloatingCards />
          <p className="glass mx-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[0.82rem] font-medium text-ink-soft">
            <span className="size-1.5 rounded-full bg-go" />
            Il 57% degli annunci illegali di farmaci non viene riconosciuto
          </p>
          <h1 className="mt-6 text-[2.65rem] leading-[1.02] font-medium tracking-[-0.04em] text-balance sm:text-[4.2rem]">
            Quel farmaco online <CapsuleChip /> è davvero <LightChip /> sicuro?
          </h1>
          <p className="mx-auto mt-5 max-w-md text-[1.15rem] leading-relaxed text-ink-soft sm:text-[1.25rem]">
            Incolla un link o trascina uno screenshot. Ti rispondiamo con le fonti ufficiali.
          </p>
          <div className="mt-10">
            <Checker />
          </div>
        </section>

        <NearbyPharmacies />

        <Channels />

        <Extension />

        <section id="come-funziona" className="mx-auto grid max-w-5xl gap-4 px-5 py-16 md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="glass rounded-[26px] p-6">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-ink text-white">
                <p.icon width={22} height={22} />
              </span>
              <h3 className="mt-5 text-[1.15rem] font-semibold tracking-tight">{p.title}</h3>
              <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-soft">{p.text}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mx-auto max-w-5xl px-5 pt-6 pb-14 text-center text-[0.66rem] leading-relaxed text-ink-mute">
        <p>
          Clic Giusto non è diagnostico e non sostituisce medico o farmacista. Non vende, non consiglia e non confronta farmaci.
          <br className="hidden sm:block" /> In caso di malessere chiama il <strong className="text-ink">112</strong>. Progetto non commerciale ·
          Beautiful Hack 2026.
        </p>
      </footer>
    </>
  );
}
