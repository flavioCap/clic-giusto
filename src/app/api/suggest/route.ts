import { suggestMedicines } from "@/lib/engine/medicine";

/** GET /api/suggest?q=tach → medicine names and active ingredients from AIFA's register. */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 40) ?? "";
  return Response.json({ suggestions: suggestMedicines(q) }, { headers: { "cache-control": "public, max-age=300" } });
}
