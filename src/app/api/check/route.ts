import { checkMedicine, runCheck, type CheckInput } from "@/lib/engine";

const MEDIA = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function POST(req: Request) {
  let body: {
    text?: unknown;
    image?: { data?: unknown; mediaType?: unknown };
    medicine?: { name?: unknown; aic?: unknown; principle?: unknown; category?: unknown };
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Richiesta non valida" }, { status: 400 });
  }

  // Photo flow, step 2: the person confirmed the medicine's name (and AIC code if any).
  if (body.medicine && typeof body.medicine === "object") {
    const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 120) : null);
    const m = body.medicine;
    if (!str(m.name)?.trim() && !str(m.aic)?.trim()) {
      return Response.json({ error: "Scrivi il nome del farmaco o il codice AIC" }, { status: 400 });
    }
    return Response.json(checkMedicine({ name: str(m.name), aic: str(m.aic), principle: str(m.principle), category: str(m.category) }, true));
  }

  const input: CheckInput = { channel: "web" };
  if (typeof body.text === "string") input.text = body.text.slice(0, 8000);
  if (body.image && typeof body.image.data === "string" && typeof body.image.mediaType === "string") {
    if (!MEDIA.has(body.image.mediaType)) return Response.json({ error: "Formato immagine non supportato" }, { status: 415 });
    if (body.image.data.length > 4_000_000) return Response.json({ error: "Immagine troppo grande" }, { status: 413 });
    input.image = { data: body.image.data, mediaType: body.image.mediaType as NonNullable<CheckInput["image"]>["mediaType"] };
  }
  if (!input.text?.trim() && !input.image) {
    return Response.json({ error: "Incolla un link, un testo o carica uno screenshot" }, { status: 400 });
  }

  // Nothing is stored: the input lives only for the duration of this request.
  const result = await runCheck(input);
  return Response.json(result);
}
