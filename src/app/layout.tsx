import type { Metadata, Viewport } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({ variable: "--font-instrument-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Clic Giusto · Verifica farmacie e annunci online",
  description:
    "Incolla un link o uno screenshot: ti diciamo se il venditore di farmaci è autorizzato dal Ministero della Salute. Solo fonti ufficiali, non salviamo i tuoi dati.",
};

export const viewport: Viewport = { themeColor: "#f4f6fa", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className={`${sans.variable} antialiased`}>
      <body className="min-h-dvh">
        <div className="backdrop" aria-hidden />
        {children}
      </body>
    </html>
  );
}
