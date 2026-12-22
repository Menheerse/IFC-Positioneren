"""Minimal EXPRESS parser for IFC schemas -> compact JSON used by the converter.

Output:
{ "schema": "IFC2X3",
  "types": { name: {"k":"enum","v":[...]} | {"k":"select","v":[...]} | {"k":"def","t":<typeexpr>} },
  "entities": { name: {"s": super|None, "a": abstract(bool), "attrs": [[name, typeexpr, optional]],
                       "redecl": {attrname: typeexpr}, "derived": [attrnames redeclared as derived]} }
}
typeexpr: string (named type or simple type) or ["SET"|"LIST"|"ARRAY"|"BAG", inner]
"""
import re, json, sys

SIMPLE = {"REAL", "INTEGER", "NUMBER", "STRING", "BOOLEAN", "LOGICAL", "BINARY"}


def strip_comments(t):
    return re.sub(r"\(\*.*?\*\)", "", t, flags=re.S)


def parse_type_expr(s):
    s = s.strip()
    s = re.sub(r"^OPTIONAL\s+", "", s)
    s = re.sub(r"\bUNIQUE\s+", "", s)
    m = re.match(r"^(SET|LIST|ARRAY|BAG)\s*\[\s*(\w+)\s*:\s*(\??\w*)\s*\]\s*OF\s+(.*)$", s, re.S)
    if m:
        lo = int(m.group(2)) if m.group(2).isdigit() else 0
        return [m.group(1), parse_type_expr(m.group(4)), lo]
    m = re.match(r"^(STRING|BINARY)\b", s)
    if m:
        return m.group(1)
    return s.split()[0].rstrip(";")


def parse(path):
    txt = strip_comments(open(path, encoding="latin-1").read())
    schema = re.search(r"SCHEMA\s+(\w+)\s*;", txt).group(1)
    types, ents = {}, {}
    for m in re.finditer(r"\bTYPE\s+(\w+)\s*=\s*(.*?);\s*(?:WHERE.*?)?END_TYPE;", txt, re.S):
        name, body = m.group(1), m.group(2).strip()
        if body.startswith("ENUMERATION"):
            vals = re.findall(r"\w+", body[body.index("(") :])
            types[name] = {"k": "enum", "v": vals}
        elif body.startswith("SELECT"):
            vals = re.findall(r"\w+", body[body.index("(") :])
            types[name] = {"k": "select", "v": vals}
        else:
            types[name] = {"k": "def", "t": parse_type_expr(body)}
    for m in re.finditer(r"\bENTITY\s+(\w+)(.*?)END_ENTITY;", txt, re.S):
        name, body = m.group(1), m.group(2)
        head_end = body.index(";")
        head, rest = body[:head_end], body[head_end + 1 :]
        abstract = bool(re.search(r"\bABSTRACT\b", head))
        sm = re.search(r"SUBTYPE\s+OF\s*\(\s*(\w+)\s*\)", head)
        sup = sm.group(1) if sm else None
        # explicit section ends at first section keyword
        sec = re.split(r"\n\s*(DERIVE|INVERSE|WHERE|UNIQUE)\b", rest)
        explicit = sec[0]
        attrs, redecl, derived = [], {}, []
        for stmt in explicit.split(";"):
            stmt = " ".join(stmt.split())
            if not stmt or ":" not in stmt:
                continue
            lhs, rhs = stmt.split(":", 1)
            lhs = lhs.strip()
            opt = rhs.strip().startswith("OPTIONAL")
            te = parse_type_expr(rhs)
            if lhs.startswith("SELF\\"):
                redecl[lhs.split(".")[-1]] = te
                continue
            for an in [x.strip() for x in lhs.split(",")]:
                attrs.append([an, te, opt])
        # derived redeclarations
        i = 1
        while i < len(sec):
            if sec[i] == "DERIVE":
                for dm in re.finditer(r"SELF\\\w+\.(\w+)\s*:", sec[i + 1]):
                    derived.append(dm.group(1))
            i += 2
        inv = []
        i2 = 1
        while i2 < len(sec):
            if sec[i2] == "INVERSE":
                for st in sec[i2 + 1].split(";"):
                    st = " ".join(st.split())
                    im = re.match(r"(\w+)\s*:\s*(?:(SET|BAG)\s*\[\s*(\d+)\s*:\s*(\??\d*)\s*\]\s*OF\s+)?(\w+)\s+FOR\s+(\w+)", st)
                    if im:
                        hi = im.group(4)
                        inv.append([im.group(1), im.group(5), im.group(6), int(im.group(3)) if im.group(2) else 1, (-1 if hi in ("?", "") else int(hi)) if im.group(2) else 1, im.group(2) or "ONE"])
            i2 += 2
        e = {"s": sup, "a": abstract, "attrs": attrs}
        if inv:
            e["inv"] = inv
        if redecl:
            e["redecl"] = redecl
        if derived:
            e["derived"] = derived
        ents[name] = e
    return {"schema": schema, "types": types, "entities": ents}


if __name__ == "__main__":
    out = {}
    for key, p in (("IFC4", sys.argv[1]), ("IFC2X3", sys.argv[2])):
        out[key] = parse(p)
    json.dump(out, open(sys.argv[3], "w"), separators=(",", ":"))
    for k, v in out.items():
        print(k, v["schema"], len(v["entities"]), "entities", len(v["types"]), "types")
