import { CallMe } from "./CallMe";
import { IconChat, IconGlobe, IconPhone, IconTelegram, Mark } from "./icons";

const CHANNELS = [
  { x: 12.5, label: "Web app", hint: "Incolla o trascina", icon: IconGlobe, color: "#1f56f5" },
  { x: 37.5, label: "WhatsApp", hint: "Inoltra il messaggio", icon: IconChat, color: "#0f9d58" },
  { x: 62.5, label: "Telegram", hint: "Scrivi al bot", icon: IconTelegram, color: "#229ed9" },
  { x: 87.5, label: "Telefono", hint: "Chiedi a voce", icon: IconPhone, color: "#d98e00" },
];

export function Channels() {
  return (
    <section id="canali" className="mx-auto max-w-3xl px-5 pt-28 pb-10 text-center">
      <div className="relative mx-auto aspect-[600/330] w-full max-w-[620px]">
        <svg viewBox="0 0 600 330" className="absolute inset-0 size-full" aria-hidden>
          <defs>
            {CHANNELS.map((c, i) => (
              <linearGradient key={i} id={`g${i}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={c.color} stopOpacity="0.15" />
                <stop offset="100%" stopColor={c.color} stopOpacity="0.95" />
              </linearGradient>
            ))}
          </defs>
          {CHANNELS.map((c, i) => {
            const x = (c.x / 100) * 600;
            const d = `M${x},96 C${x},200 300,170 300,262`;
            return (
              <g key={i}>
                <path d={d} stroke={`url(#g${i})`} strokeWidth="2" fill="none" />
                <path d={d} stroke={c.color} strokeWidth="2.4" fill="none" className="flow" opacity="0.55" />
              </g>
            );
          })}
        </svg>

        {CHANNELS.map((c) => (
          <div key={c.label} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${c.x}%` }}>
            <div className="glass flex size-[4.1rem] flex-col items-center justify-center gap-1 rounded-[22px] sm:size-[5.4rem]">
              <c.icon width={24} height={24} style={{ color: c.color }} />
              <span className="text-[0.66rem] font-semibold sm:text-[0.8rem]">{c.label}</span>
            </div>
            <span className="mt-2 hidden text-[0.85rem] text-ink-mute sm:block">{c.hint}</span>
          </div>
        ))}

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          <div className="relative size-[5.2rem] sm:size-[5.8rem]">
            <div
              className="engine-ring absolute -inset-3 rounded-[34px] opacity-70 blur-xl"
              style={{ background: "conic-gradient(from 0deg, #e0352b, #d98e00, #0f9d58, #1f56f5, #e0352b)" }}
            />
            <div className="relative flex size-full items-center justify-center rounded-[26px] bg-white shadow-[0_0_0_1px_rgb(11_18_32/0.06),0_20px_40px_-16px_rgb(11_18_32/0.4)]">
              <Mark size={44} />
            </div>
          </div>
        </div>
      </div>

      <h2 className="mt-12 text-[2.1rem] leading-[1.05] font-medium tracking-[-0.03em] sm:text-[2.8rem]">
        Un motore. <span className="text-ink-mute">Quattro porte d&apos;ingresso.</span>
      </h2>
      <p className="mx-auto mt-4 max-w-lg text-[1.05rem] leading-relaxed text-ink-soft">
        Dal browser, da WhatsApp, da Telegram o con una telefonata, anche per chi non usa internet. Stesse regole, stesse fonti ufficiali,
        stessa risposta: verde, giallo o rosso.
      </p>
      <CallMe />
    </section>
  );
}
