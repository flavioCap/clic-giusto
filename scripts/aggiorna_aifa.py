"""
Scarica l'Anagrafica farmaci AIFA e rigenera src/data/principi-attivi-con-ricetta.json.

Fonte: https://www.aifa.gov.it/liste-dei-farmaci  ("Lista aggiornata dei Farmaci")
File:  https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv  (circa 80 MB, aggiornato ogni giorno)

Uso (dalla cartella clic-giusto):   python3 scripts/aggiorna_aifa.py
Oppure con un file già scaricato:   python3 scripts/aggiorna_aifa.py ~/Downloads/confezioni_fornitura.csv

Metodo: si tengono le confezioni autorizzate, esclusi gli omeopatici. Un principio attivo entra
nella lista solo se compare SOLO in confezioni soggette a prescrizione medica: se esiste anche
una sola confezione vendibile senza ricetta (a qualunque dosaggio) è escluso.
"""
import collections, csv, datetime, json, pathlib, re, sys, tempfile, urllib.request

URL = "https://drive.aifa.gov.it/farmaci/confezioni_fornitura.csv"
OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "data" / "principi-attivi-con-ricetta.json"
# Lookup used to answer "does the medicine in this photo need a prescription?":
# AIC code (printed on every box) -> regime, and normalised name / active ingredient -> regime.
OUT_LOOKUP = OUT.with_name("aifa-farmaci.json")


def regime(fornitura: str) -> str:
    """r = con ricetta, s = senza ricetta (SOP), o = da banco (OTC)."""
    if fornitura.startswith("Medicinali soggetti"):
        return "r"
    if "non da banco" in fornitura:
        return "s"
    return "o" if "da banco" in fornitura else "s"


def name_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())

# Sali, idrati ed esteri: "sildenafil citrato" -> "sildenafil"
SALTS = set("""cloridrato dicloridrato idrocloruro bromidrato citrato sodico sodio potassico potassio calcio calcico magnesio
maleato besilato acetato fosfato solfato mesilato dimesilato tartrato emitartrato fumarato emifumarato succinato monoidrato
diidrato triidrato pentaidrato sesquiidrato emiidrato anidro anidra nitrato bitartrato disodico dipotassico propionato valerato
dipropionato butirrato cipionato enantato undecanoato decanoato palmitato pamoato lattato gluconato ialuronato tosilato esilato
edisilato monosodico trometamolo meglumina sale sali base idrogeno idrogenosolfato bisolfato ossalato ioduro bromuro cloruro
malato orotato aspartato glutammato estere etile metile benzoato stearato ciclopentilpropionato furoato pivalato""".split())

# Parole troppo comuni: darebbero falsi allarmi su frasi normali ("il ferro da stiro")
STOP = set("""acqua ossigeno glucosio aria azoto elio acetilene etanolo alcool saccarosio lattosio amido glicerolo vaselina paraffina
acido alanina ammonio bario benzile betaina betaine cromico cromo emina ferro ferroso fluoro glicina leucina lipidi lisina
metano prolina radamts rameico rdesat rosolia selenio serina taurina vietnam valina ittrio timolo""".split())
STOP_PREFIX = ("vaccino", "virus", "antigene", "anatossina", "tossina", "allergen", "estratto", "polisaccaride",
               "insulina umana", "albumina umana", "immunoglobulina umana")


def key(pa: str) -> str:
    return " ".join(w for w in re.sub(r"[^a-zà-ù ]", " ", pa.lower()).split() if w not in SALTS)


def main() -> None:
    if len(sys.argv) > 1:
        src = pathlib.Path(sys.argv[1]).expanduser()
    else:
        src = pathlib.Path(tempfile.gettempdir()) / "confezioni_fornitura.csv"
        print(f"Scarico {URL} …")
        req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0 (Macintosh) aggiorna-lista-aifa"})
        with urllib.request.urlopen(req, timeout=180) as r, open(src, "wb") as f:
            while chunk := r.read(1 << 20):
                f.write(chunk)

    rx: collections.Counter[str] = collections.Counter()
    nonrx: set[str] = set()
    packs = 0
    by_aic: dict[str, str] = {}
    by_name: dict[str, set[str]] = collections.defaultdict(set)
    by_pa: dict[str, set[str]] = collections.defaultdict(set)
    display: dict[str, str] = {}  # normalised name -> name as printed, for type-ahead suggestions
    with open(src, encoding="utf-8", errors="replace") as f:
        for r in csv.DictReader(f, delimiter=";"):
            if r["STATO_AMMINISTRATIVO"] != "Autorizzata" or r["FORNITURA"] in ("", "N.D.") or r["TIPO_PROCEDURA"] == "Omeopatico":
                continue
            packs += 1
            is_rx = r["FORNITURA"].startswith("Medicinali soggetti")
            reg = regime(r["FORNITURA"])
            by_aic[r["CODICE_AIC"].strip()] = reg
            if len(name_key(r["DENOMINAZIONE"])) >= 4:
                by_name[name_key(r["DENOMINAZIONE"])].add(reg)
                d = r["DENOMINAZIONE"].strip()
                display.setdefault(name_key(d), d.title() if d.isupper() else d)
            by_pa[key(r["PA_ASSOCIATI"].replace("/", " "))].add(reg)
            for pa in r["PA_ASSOCIATI"].split("/"):
                k = key(pa)
                if not k or k in ("n d", "nd"):
                    continue
                if is_rx:
                    rx[k] += 1
                else:
                    nonrx.add(k)

    only = sorted(k for k in rx if k not in nonrx and len(k) >= 5 and k not in STOP and not k.startswith(STOP_PREFIX))
    today = datetime.date.today().strftime("%d/%m/%Y")
    OUT.write_text(json.dumps({
        "fonte": f"AIFA – Anagrafica farmaci (drive.aifa.gov.it/farmaci/confezioni_fornitura.csv), campo FORNITURA, scaricato il {today}",
        "nota": "Principi attivi presenti solo in confezioni autorizzate soggette a prescrizione medica (omeopatici esclusi). "
                "Se un principio attivo è venduto anche senza ricetta a qualche dosaggio, è escluso.",
        "principi_attivi": only,
    }, ensure_ascii=False), encoding="utf-8")
    collapse = lambda regs: "".join(sorted(regs))  # e.g. "r", "s", "os", "ors" (mixed)
    OUT_LOOKUP.write_text(json.dumps({
        "fonte": f"AIFA – Anagrafica farmaci, campo FORNITURA, scaricato il {today}",
        "legenda": {"r": "con ricetta", "s": "senza ricetta (SOP)", "o": "da banco (OTC)"},
        "aic": by_aic,
        "nomi": {k: collapse(v) for k, v in by_name.items()},
        "etichette": display,
        "principi": {k: collapse(v) for k, v in by_pa.items() if k},
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(by_aic)} codici AIC, {len(by_name)} nomi -> {OUT_LOOKUP}")
    print(f"{packs} confezioni lette, {len(only)} principi attivi con ricetta -> {OUT}")


if __name__ == "__main__":
    main()
