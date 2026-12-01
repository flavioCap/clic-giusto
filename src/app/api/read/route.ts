import { readInput, aiAvailable } from "@/lib/engine/ai";

const MEDIA = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/**
 * POST /api/read { image } → what the AI read from a photo, WITHOUT a verdict.
 * Used to ask "is this the name?" before searching AIFA. Nothing is stored.
 */
export async function POST(req: Request) {
  if (!aiAvailable()) return Response.json({ available: false });
  let body: { image?: { data?: unknown; mediaType?: unknown } };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Richiesta non valida" }, { status: 400 });
  }
  const { data, mediaType } = body.image ?? {};
  if (typeof data !== "string" || typeof mediaType !== "string" || !MEDIA.has(mediaType) || data.length > 4_000_000) {
    return Response.json({ error: "Immagine non valida" }, { status: 400 });
  }
  const read = await readInput({ image: { data, mediaType: mediaType as "image/jpeg" } });
  if (!read) return Response.json({ available: true, read: null });
  return Response.json({
    available: true,
    read: { kind: read.kind, name: read.medicine.name, aic: read.medicine.aic, principle: read.medicine.principle, category: read.medicine.category },
  });
}
