"""
Aggiunge le coordinate alle farmacie del registro (src/data/registro-italia.json).

Le coordinate vengono dagli open data del Ministero della Salute (dati.salute.gov.it):
  - Farmacie:      https://www.dati.salute.gov.it/it/dataset/farmacie/      (FRM_FARMA_*.csv)
  - Parafarmacie:  https://www.dati.salute.gov.it/it/dataset/parafarmacie/  (FRM_PFARMA_*.csv)
Abbinamento: partita IVA + CAP, poi partita IVA + comune, poi solo partita IVA.
Se non si trova, si usa il centro del comune (media delle farmacie del comune) e la voce è marcata "approssimata".

Uso: python3 scripts/coordinate_registro.py FRM_FARMA_xxx.csv FRM_PFARMA_xxx.csv data/ministero-salute-commercio-online-*.csv
"""
import collections, csv, json, math, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
REG = ROOT / "src" / "data" / "registro-italia.json"


def num(v):
    try:
        x = float(v.replace(",", "."))
        return x if x else None
    except (ValueError, AttributeError):
        return None


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def read(path, enc, delimiter=";"):
    with open(path, encoding=enc, errors="replace") as f:
        return list(csv.DictReader(f, delimiter=delimiter))


def main(farma_csv, pfarma_csv, ministero_csv):
    points = []  # (piva, cap, comune, lat, lon)
    for r in read(farma_csv, "latin-1"):
        if r.get("data_fine_validita", "-") not in ("-", ""):
            continue
        lat, lon = num(r["latitudine"]), num(r["longitudine"])
        if lat and lon:
            points.append((r["p_iva"].strip(), r["cap"].strip(), norm(r["comune"]), lat, lon))
    for r in read(pfarma_csv, "utf-8"):
        if r.get("data_fine_validita", "-") not in ("-", ""):
            continue
        lat, lon = num(r["latitudine"]), num(r["longitudine"])
        if lat and lon:
            points.append((r["partita_iva"].strip(), r["cap"].strip(), norm(r["comune"]), lat, lon))

    by_piva_cap, by_piva_com, by_piva, by_com = (collections.defaultdict(list) for _ in range(4))
    for piva, cap, com, lat, lon in points:
        by_piva_cap[(piva, cap)].append((lat, lon))
        by_piva_com[(piva, com)].append((lat, lon))
        by_piva[piva].append((lat, lon))
        by_com[com].append((lat, lon))

    # The online register has CAP and comune per row; the engine JSON is keyed by domain.
    rows = read(ministero_csv, "utf-8-sig", ",")
    info = {}
    for r in rows:
        web = re.sub(r"^[a-z]+://", "", r["Indirizzo (URL) web"].strip().lower())
        web = re.sub(r"^www\d?\.", "", web).split("/")[0].split("?")[0].strip(".")
        info.setdefault(web, (r["Partita IVA"].strip(), r["CAP"].strip(), norm(r["Comune"]), r["Indirizzo"].strip()))

    reg = json.loads(REG.read_text(encoding="utf-8"))
    stats = collections.Counter()
    for e in reg:
        piva, cap, com, addr = info.get(e["dominio"], ("", "", "", ""))
        e["indirizzo"] = addr.strip().capitalize() if addr else None
        e["cap"] = cap or None
        hit, quality = None, None
        for table, k, q in ((by_piva_cap, (piva, cap), "esatta"), (by_piva_com, (piva, com), "esatta"), (by_piva, piva, "esatta")):
            if piva and table.get(k):
                hit, quality = table[k][0], q
                break
        # Sanity check: some open-data rows carry a default point (e.g. the centre of Rome).
        # An "exact" point more than 30 km from its town's pharmacies is replaced by the town centre.
        if hit and by_com.get(com):
            pts = by_com[com]
            c = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
            if math.dist((hit[0], hit[1] * 0.75), (c[0], c[1] * 0.75)) * 111 > 30:
                hit, quality = c, "approssimata"
        if not hit and by_com.get(com):
            pts = by_com[com]
            hit, quality = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)), "approssimata"
        if hit:
            e["lat"], e["lon"], e["posizione"] = round(hit[0], 6), round(hit[1], 6), quality
        stats[quality or "mancante"] += 1
    # Several pharmacies on the very same point = a town-level geocode, not a real address.
    same = collections.Counter((e.get("lat"), e.get("lon")) for e in reg if e.get("posizione") == "esatta")
    for e in reg:
        if e.get("posizione") == "esatta" and same[(e["lat"], e["lon"])] >= 2:
            e["posizione"] = "approssimata"
            stats["esatta"] -= 1
            stats["approssimata"] += 1
    REG.write_text(json.dumps(reg, ensure_ascii=False), encoding="utf-8")
    print(dict(stats))


if __name__ == "__main__":
    main(*sys.argv[1:4])
