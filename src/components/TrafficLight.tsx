"use client";

import { motion } from "motion/react";
import type { Verdict } from "@/lib/engine/types";

const LAMPS: { key: Verdict; on: string; glow: string }[] = [
  { key: "red", on: "bg-stop", glow: "lamp-glow-stop" },
  { key: "yellow", on: "bg-wait", glow: "lamp-glow-wait" },
  { key: "green", on: "bg-go", glow: "lamp-glow-go" },
];

export function TrafficLight({ verdict, size = 22 }: { verdict: Verdict | null; size?: number }) {
  return (
    <div
      className="flex flex-col items-center gap-2.5 rounded-[999px] bg-ink p-2.5 shadow-[inset_0_2px_6px_rgb(0_0_0/0.6),0_14px_30px_-12px_rgb(11_18_32/0.6)]"
      aria-hidden
    >
      {LAMPS.map((l, i) => {
        const active = verdict === l.key;
        return (
          <motion.span
            key={l.key}
            className={`block rounded-full ${active ? `${l.on} ${l.glow}` : "bg-white/10"}`}
            style={{ width: size, height: size }}
            initial={false}
            animate={active ? { scale: [0.6, 1.15, 1], opacity: 1 } : { scale: 1, opacity: verdict ? 0.6 : 1 }}
            transition={{ duration: 0.55, delay: active ? 0.15 + i * 0.05 : 0 }}
          />
        );
      })}
    </div>
  );
}
