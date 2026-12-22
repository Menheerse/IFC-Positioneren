"""Onafhankelijke controle van IFC-exports met IfcOpenShell.

  python tests/ifcopenshell/controle.py                  maakt exports van de testmodellen en controleert die (npm run test:ifc)
  python tests/ifcopenshell/controle.py a.ifc b.ifc      controleert losse bestanden, bijvoorbeeld een eigen export (blijft lokaal)

Per bestand: is het schema goed ingevuld (ook de WHERE-regels), zijn de GlobalId's uniek, is van elk object de vorm te
berekenen, en staan de objecten waar ze volgens de bron en de verplaatsing horen (afwijking hooguit 1 mm).
"""
import collections
import json
import os
import re
import subprocess
import sys
import tempfile

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.validate

HIER = os.path.dirname(os.path.abspath(__file__))
MM = 1.0  # toegestane afwijking

# Gevonden, maar nog niet opgelost: wel getoond, geen reden om te mislukken. Regel weghalen zodra het is opgelost.
BEKEND = [
    ("omzetter-samen.ifc", r"IfcApplication\.UR[12]", "samenvoegen van omgezette modellen: IfcApplication staat er per model in"),
    ("kopersopties-alle-soorten.ifc", r"3x IFCBUILDINGELEMENTPROXY heeft 8 velden", "vlak en draairichting deur: laatste veld (CompositionType) ontbreekt"),
    ("kopersopties-alle-soorten.ifc", r"5x bijzondere tekens", "het streepje in ObjectType bij sloop, vlak en deuren"),
    ("kopersopties-alle-soorten.ifc", r"1x IfcLocalPlacement\.PlacesObject", "oude en nieuwe draairichting delen een plaatsing"),
]


def meldingen(f):
    """Schemafouten en overtreden regels, als {soort: (aantal, voorbeeld)}."""
    log = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(f, log, express_rules=True)
    uit = collections.OrderedDict()
    for s in log.statements:
        inst = s.get("instance")
        tekst = " ".join(re.sub(r"\^{2,}", " ", str(s["message"])).split())
        regel = re.search(r"Rule (\w+\.\w+)", tekst)
        k = str(s.get("attribute") or (regel.group(1) if regel else tekst[:120]))
        n, vb = uit.get(k, (0, None))
        uit[k] = (n + 1, vb or f"{('#%d: ' % inst.id()) if hasattr(inst, 'id') else ''}{tekst[:200]}")
    return uit


def regels(pad, f):
    """Wat IfcOpenShell stilzwijgend goed leest, maar strengere programma's niet: aantal velden per regel en kale tekens."""
    with open(pad, "rb") as h:
        tekst = h.read().decode("latin1")
    schema = ifcopenshell.schema_by_name(f.schema_identifier)
    uit, moet, n_teken, vb_teken = collections.OrderedDict(), {}, 0, None
    data = re.sub(r"'(?:[^']|'')*'|/\*.*?\*/", lambda m: "''" if m.group(0)[0] == "'" else "", tekst, flags=re.S)
    for m in re.finditer(r"#(\d+)\s*=\s*(\w+)\s*\(([^;]*)\)\s*;", data):
        t = m.group(2)
        if t not in moet:
            try:
                moet[t] = schema.declaration_by_name(t).as_entity().attribute_count()
            except Exception:  # onbekende entiteit: dat meldt de validatie al
                moet[t] = None
        diepte, n = 0, 1 if m.group(3).strip() else 0
        for c in m.group(3):
            diepte += (c == "(") - (c == ")")
            n += c == "," and not diepte
        if moet[t] is not None and n != moet[t]:
            k = f"{t} heeft {n} velden in plaats van {moet[t]}"
            uit[k] = (uit.get(k, (0,))[0] + 1, "#" + m.group(1))
    for m in re.finditer(r"^#(\d+)\s*=.*$", tekst, flags=re.M):
        if re.search(r"[^\x20-\x7e\r\t]", m.group(0)):
            n_teken, vb_teken = n_teken + 1, vb_teken or "#" + m.group(1)
    if n_teken:
        uit["bijzondere tekens niet gecodeerd (moet als \\X2\\..\\X0\\)"] = (n_teken, vb_teken)
    return uit


def vormen(f):
    """Omhullende per object in mm (wereld) en de objecten waarvan de vorm niet lukt."""
    moet = {p.id(): p for p in f.by_type("IfcProduct") if p.Representation and not p.is_a("IfcFeatureElementSubtraction")
            and any(r.RepresentationIdentifier in ("Body", "Facetation") and r.Items for r in p.Representation.Representations)}
    if not moet:
        return {}, []
    s = ifcopenshell.geom.settings()
    s.set("use-world-coords", True)
    it, uit = ifcopenshell.geom.iterator(s, f, 1, include=list(moet.values())), {}
    if it.initialize():
        while True:
            q = it.get()
            v = q.geometry.verts
            if v and q.geometry.faces:
                uit[q.id] = [[v[i] * 1000, v[i + 1] * 1000, v[i + 2] * 1000] for i in range(0, len(v), 3)]
            if not it.next():
                break
    for i, p in moet.items():  # de iterator kan na een kapotte vorm stoppen; dan de rest per stuk
        if i not in uit:
            try:
                v = ifcopenshell.geom.create_shape(s, p).geometry
                if v.verts and v.faces:
                    uit[i] = [[v.verts[j + k] * 1000 for k in range(3)] for j in range(0, len(v.verts), 3)]
            except RuntimeError:
                pass
    return uit, [p for i, p in moet.items() if i not in uit]


def omhullende(punten, T=None):
    if T:
        punten = [[sum(T[3 * k + r] * p[k] for k in range(3)) + T[9 + r] for r in range(3)] for p in punten]
    return [min(p[r] for p in punten) for r in range(3)] + [max(p[r] for p in punten) for r in range(3)]


def soort(k):
    """Dezelfde fout na omzetten naar een ander schema of nummer herkennen."""
    return k.upper()


def controleer(pad, info, bron):
    fouten = []
    try:
        f = ifcopenshell.open(pad)
    except Exception as e:  # onleesbaar bestand is de uitslag, geen reden om te stoppen
        return [f"bestand niet te openen: {e}"], "", None
    if info.get("schema") and f.schema != info["schema"]:
        fouten.append(f"schema is {f.schema}, verwacht {info['schema']}")

    bekend = set()
    for d in [d["bron"] for d in info.get("delen", [])] + info.get("bronnen", []):
        bekend |= {soort(k) for k in bron[d]["meldingen"]}
    M = {**meldingen(f), **regels(pad, f)}
    al = 0
    for k, (n, vb) in M.items():
        if info.get("bron") or soort(k) in bekend:
            al += n
        else:
            fouten.append(f"{n}x {k}: {vb}")

    dubbel = [g for g, n in collections.Counter(r.GlobalId for r in f.by_type("IfcRoot")).items() if n > 1]
    if dubbel:
        fouten.append(f"{len(dubbel)} dubbele GlobalId's, bijv. {dubbel[0]}: " + ", ".join(str(r)[:70] for r in f.by_type("IfcRoot") if r.GlobalId == dubbel[0]))

    V, mis = vormen(f)
    if mis:
        fouten.append(f"{len(mis)} objecten zonder berekenbare vorm, bijv. {str(mis[0])[:120]}")
    if info.get("producten") is not None and len(V) != info["producten"]:
        fouten.append(f"{len(V)} objecten met vorm, verwacht {info['producten']}")
    if info.get("delen"):
        over = [omhullende(p) for p in V.values()]
        verwacht = [omhullende(p, d.get("T")) for d in info["delen"] for p in bron[d["bron"]]["vormen"].values()]
        if len(over) != len(verwacht):
            fouten.append(f"{len(over)} objecten met vorm, verwacht {len(verwacht)}")
        weg = 0
        for w in verwacht:
            i = next((i for i, b in enumerate(over) if all(abs(x - y) <= MM for x, y in zip(w, b))), None)
            if i is None:
                weg += 1
            else:
                over.pop(i)
        if weg:
            fouten.append(f"{weg} objecten staan niet op de verwachte plek of hebben een andere maat")
    uitleg = f"{f.schema}, {len(V)} vormen" + (f", {al} meldingen die al in de bron zitten" if al and not info.get("bron") else f", {al} meldingen in het testmodel zelf" if al else "")
    return fouten, uitleg, {"meldingen": M, "vormen": V}


def main(paden):
    tmp = None
    if paden:
        map_, lijst = "", [{"bestand": p} for p in paden]
    else:
        tmp = tempfile.TemporaryDirectory()
        map_ = tmp.name
        r = subprocess.run(["node", os.path.join(HIER, "maak-exports.js"), map_], capture_output=True, text=True)
        if r.returncode:
            print("FOUT  exports maken mislukt\n" + r.stdout + r.stderr)
            return 1
        with open(os.path.join(map_, "lijst.json"), encoding="utf-8") as h:
            lijst = json.load(h)
    print(f"IfcOpenShell {ifcopenshell.version}")
    bron, slecht, open_ = {}, 0, 0
    for info in lijst:
        fouten, uitleg, res = controleer(os.path.join(map_, info["bestand"]), info, bron)
        bron[info["bestand"]] = res
        regels_ = [r for r in BEKEND if r[0] == info["bestand"] and tmp]
        bekend = [(x, r[2]) for x in fouten for r in regels_ if re.search(r[1], x)]
        fouten = [x for x in fouten if x not in {b[0] for b in bekend}]
        slecht += bool(fouten)
        open_ += len(bekend)
        print(f"{'FOUT' if fouten else 'goed'}  {info['bestand']}  ({uitleg})")
        for x, r in bekend:
            print(f"      bekend: {r}")
        for r in regels_:
            if r[2] not in {b[1] for b in bekend}:
                print(f"      opgelost? haal uit BEKEND: {r[2]}")
        for x in fouten:
            print("      " + x)
    print(f"\n{slecht} van {len(lijst)} bestanden met fouten." if slecht else f"\nAlle {len(lijst)} bestanden in orde" + (f", op {open_} bekende punten na." if open_ else "."))
    return 1 if slecht else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
