#!/usr/bin/env python3
"""Universele IFC-bibliotheek voor elektra-opties (merkloos).

    pip install ifcopenshell
    python maak_elektra_ifc.py [uitvoermap]

Maakt per component een IFC2x3- en een IFC4-bestand, plus een verzamelbestand.
Eenheid mm. Invoegpunt = 0,0,0:
  wand    hart van het element, op het afgewerkte wandvlak; voorkant kijkt naar -Y, inbouwdoos in +Y
  plafond hart van het element, op de onderkant van het plafond; inbouw in +Z
  vloer   hart van het element, op de afgewerkte vloer; inbouw in -Z
De montagehoogte staat als eigenschap in het bestand, niet in de plaatsing.
"""
import sys, math, uuid
from pathlib import Path
import ifcopenshell, ifcopenshell.guid

KLEUR = {"wit": (.93, .93, .91), "wit2": (.85, .85, .83), "donker": (.13, .13, .14), "metaal": (.68, .69, .71),
         "doos": (.95, .55, .15), "rood": (.80, .12, .10), "grijs": (.55, .57, .59), "blauw": (.15, .35, .65),
         "groen": (.20, .55, .25), "licht": (1, .93, .70), "glas": (.75, .85, .90), "pv": (.06, .09, .18)}
DOORZICHTIG = {"glas": .6}
RAAM, HART, INZET = 81, 71, 55      # afdekraam, hartafstand, inzetmaat


# ---------- 2D-profielen ----------
def rh(b, h, x=0, y=0, r=0):
    """Rechthoek met middelpunt x,y en optionele hoekstraal."""
    if not r:
        return [(x-b/2, y-h/2), (x+b/2, y-h/2), (x+b/2, y+h/2), (x-b/2, y+h/2)]
    p = []
    for cx, cy, a0 in ((b/2-r, -h/2+r, -90), (b/2-r, h/2-r, 0), (-b/2+r, h/2-r, 90), (-b/2+r, -h/2+r, 180)):
        p += [(x+cx+r*math.cos(math.radians(a0+i*22.5)), y+cy+r*math.sin(math.radians(a0+i*22.5))) for i in range(5)]
    return p


def ci(r, x=0, y=0, n=32):
    return [(x+r*math.cos(2*math.pi*i/n), y+r*math.sin(2*math.pi*i/n)) for i in range(n)]


class Vorm:
    """Verzamelt extrusies: (vlak, startniveau, diepte, kleur, buitenlijn, gaten)."""
    def __init__(self): self.d = []
    def w(self, p, uit, dik, kleur, *gaten):
        """Wand: voorvlak ligt `uit` mm voor de wand, dikte `dik` naar achteren."""
        self.d.append(("w", uit-dik, dik, kleur, p, gaten))
    def z(self, p, onder, dik, kleur, *gaten):
        """Plafond/vloer: extrusie omhoog vanaf niveau `onder`."""
        self.d.append(("z", onder, dik, kleur, p, gaten))


# ---------- bouwstenen voor wandmateriaal ----------
def xs(n): return [(i-(n-1)/2)*HART for i in range(n)]

def raam(v, n, dozen=True):
    v.w(rh(RAAM+HART*(n-1), RAAM, r=4), 8, 8, "wit", *[rh(INZET, INZET, x) for x in xs(n)])
    if dozen:
        for x in xs(n): v.w(ci(33, x), 0, 50, "doos")

def wcd(v, x=0, y=0, uit=10):
    v.w(rh(INZET, INZET, x, y), uit, uit, "wit", ci(20, x, y))
    v.w(ci(20, x, y), 1.5, 1.5, "wit2")
    for s in (-1, 1):
        v.w(ci(2.6, x+s*9.5, y, 12), 2, .5, "donker")
        v.w(rh(5, 3, x, y+s*17.5), uit-1, uit-2.5, "metaal")

def wip(v, x=0, delen=1):
    b = INZET/delen
    for i in range(delen):
        cx = x-INZET/2+b*(i+.5)
        v.w(rh(b-1, 27, cx, 13.7), 13, 13, "wit")
        v.w(rh(b-1, 27, cx, -13.7), 11, 11, "wit2")

def blind(v, x=0): v.w(rh(INZET, INZET, x), 10, 10, "wit")

def rj45(v, x=0):
    blind(v, x)
    for s in (-1, 1):
        v.w(rh(17, 15, x+s*11, -4), 10.6, .6, "wit2"); v.w(rh(12, 9, x+s*11, -4), 11, .4, "donker")

def coax(v, x=0):
    blind(v, x)
    for s in (-1, 1):
        v.w(ci(6.5, x+s*11, 0), 14, 4, "metaal"); v.w(ci(3, x+s*11, 0, 16), 14.4, .4, "donker")


# ---------- componenten ----------
def wcds(n):
    def f(v):
        raam(v, n)
        for x in xs(n): wcd(v, x)
    return f

def wcd_duo(v):
    v.w(rh(106, RAAM, r=4), 12, 12, "wit", ci(20, -24), ci(20, 24))
    for x in (-24, 24):
        v.w(ci(20, x), 1.5, 1.5, "wit2")
        for s in (-1, 1):
            v.w(ci(2.6, x+s*9.5*.71, s*9.5*.71, 12), 2, .5, "donker")
            v.w(rh(4, 4, x-s*12.4, s*12.4), 10, 8, "metaal")
    v.w(ci(33), 0, 50, "doos")

def wcd_wip(v): raam(v, 2); wip(v, xs(2)[0]); wcd(v, xs(2)[1])

def opbouw(kol, rij):
    def f(v):
        pos = [(x, (j-(rij-1)/2)*HART) for j in range(rij) for x in xs(kol)]
        v.w(rh(HART*kol+12, HART*rij+12, r=5), 40, 40, "wit")
        for x, y in pos:
            v.w(rh(INZET, INZET, x, y), 46, 6, "wit", ci(20, x, y)); v.w(ci(20, x, y), 41, 1, "wit2")
            for s in (-1, 1): v.w(ci(2.6, x+s*9.5, y, 12), 41.5, .5, "donker")
            for s in (-1, 1): v.w(rh(5, 3, x, y+s*17.5), 45, 4, "metaal")     # aardcontacten
    return f

def spatwater(n):
    def f(v):
        v.w(rh(70*n+6, 82, r=6), 42, 42, "grijs")
        for i in range(n):
            x = (i-(n-1)/2)*70
            v.w(rh(62, 66, x, -4, r=5), 56, 14, "wit2"); v.w(rh(50, 6, x, 33), 52, 10, "grijs")
        v.w(ci(10, 0, -47, 16), 30, 20, "donker")
    return f

def perilex(n):
    def f(v):
        v.w(rh(RAAM, RAAM, r=4), 12, 12, "wit", ci(25)); v.w(ci(25), 3, 3, "wit2"); v.w(ci(33), 0, 50, "doos")
        v.w(rh(4, 12, 0, 0), 3.6, .6, "donker")
        for i in range(n):
            a = math.radians(45+i*360/n); v.w(rh(7, 7, 15*math.cos(a), 15*math.sin(a)), 3.6, .6, "donker")
    return f

def vloerpot(n, *extra):
    def f(v):
        v.z(ci(80, n=48), -90, 2, "metaal")
        v.z(ci(80, n=48), -88, 88, "metaal", ci(76, n=48))
        v.z(ci(88, n=48), 0, 4, "metaal", ci(70, n=48))
        v.z(ci(70, n=48), 1, 3, "glas")
        for x in ([0] if n == 1 else [-27, 27]):
            v.z(rh(50, 50, x, 18), -45, 8, "wit", ci(20, x, 18)); v.z(ci(20, x, 18), -45, 2, "wit2")
            for s in (-1, 1): v.z(ci(2.6, x+s*9.5, 18, 12), -43, .6, "donker")
            for s in (-1, 1): v.z(rh(5, 3, x, 18+s*17.5), -43, 5, "metaal")   # aardcontacten
        for i, e in enumerate(extra):
            x = (i-(len(extra)-1)/2)*44
            v.z(rh(40, 30, x, -30), -45, 8, "wit")
            for s in (-1, 1):
                if e == "data": v.z(rh(12, 9, x+s*9, -30), -37, .6, "donker")
                else: v.z(ci(5, x+s*9, -30, 16), -37, 5, "metaal")
    return f

def lp_plafond(v):
    v.z(ci(40), 0, 70, "doos"); v.z(ci(48), -4, 4, "wit"); v.z(ci(6, n=16), -14, 10, "wit2")
    v.z(ci(2, n=12), -44, 30, "metaal")

def lp_wand(v):
    v.w(ci(33), 0, 50, "doos"); v.w(ci(39), 4, 4, "wit"); v.w(ci(5, n=16), 12, 8, "wit2")
    for x, k in ((-2.5, "blauw"), (2.5, "donker")): v.w(ci(1.5, x, 0, 10), 45, 33, k)

def lp_buiten(v):
    v.w(rh(90, 90), 6, 6, "donker"); v.w(rh(80, 180, r=8), 86, 80, "donker")
    v.w(rh(62, 4, 0, 92), 76, 60, "licht"); v.w(rh(62, 4, 0, -92), 76, 60, "licht")

def verhuisfitting(v):
    v.z(ci(30), -12, 12, "wit"); v.z(ci(20), -50, 38, "wit"); v.z(ci(14), -62, 12, "metaal")
    for o, h, r in ((-72, 10, 20), (-84, 12, 27), (-104, 20, 30), (-114, 10, 26), (-121, 7, 17)): v.z(ci(r), o, h, "licht")

def schak(delen=1):
    def f(v): raam(v, 1); wip(v, 0, delen)
    return f

def sch_1x2(v):
    raam(v, 2)
    for x in xs(2): wip(v, x)

def dimmer(v): raam(v, 1); blind(v); v.w(ci(20), 26, 16, "wit2"); v.w(rh(2, 8, 0, 14), 26.6, .6, "donker")

def trek(v):
    v.w(ci(38), 30, 30, "wit"); v.w(rh(16, 12, 0, -36), 24, 14, "wit2")
    v.w(rh(2, 300, 0, -192), 18, 2, "wit2"); v.w(rh(10, 26, 0, -355, r=3), 22, 10, "wit2")

def bewegingsmelder(v):
    v.z(ci(33), 0, 45, "doos"); v.z(ci(45), -8, 8, "wit")
    for o, h, r in ((-16, 8, 27), (-22, 6, 22), (-26, 4, 14)): v.z(ci(r), o, h, "wit2")

def rookmelder(v):
    v.z(ci(50), -12, 12, "wit"); v.z(ci(44), -20, 8, "donker"); v.z(ci(52), -36, 16, "wit")
    v.z(ci(8, n=20), -38, 2, "wit2"); v.z(ci(2, 28, 0, 12), -37, 1, "rood")

def data(v): raam(v, 1); rj45(v)
def cai(v): raam(v, 1); coax(v)

def deksel(kleur):
    def f(v): v.w(ci(33), 0, 50, "doos"); v.w(ci(40), 4, 4, "wit"); v.w(ci(5, n=16), 5, 1, kleur)
    return f

def aardpunt(v):
    v.w(rh(85, 85, r=5), 35, 35, "grijs"); v.w(rh(60, 10), 37, 2, "metaal")
    for x in (-20, 0, 20): v.w(ci(4, x, 0, 12), 41, 4, "metaal")
    v.w(ci(5, 25, 28, 16), 36, 1, "groen")

def zonwering(v): v.w(ci(12), 6, 6, "donker"); v.w(ci(5, n=16), 500, 620, "donker")

def ev_punt(v):
    v.w(rh(120, 120, r=8), 60, 60, "grijs"); v.w(rh(104, 104, r=5), 64, 4, "wit2")
    v.w(ci(12, 0, -66, 16), 42, 24, "donker")

def ev_lader(v):
    v.w(rh(230, 340, r=30), 110, 110, "wit2"); v.w(rh(190, 300, r=24), 122, 12, "donker")
    v.w(ci(34, 0, -50), 150, 28, "grijs"); v.w(ci(28, 0, -50), 151, 1, "donker"); v.w(rh(90, 5, 0, 90), 123, 1, "groen")

def grondkabel(v):
    v.w(rh(85, 85, r=5), 45, 45, "grijs"); v.w(rh(74, 74, r=4), 49, 4, "wit2")
    for i in range(4): v.w(ci(200-i*12, 290, 0, 48), 60, 55, "donker", ci(191-i*12, 290, 0, 48))
    v.w(rh(48, 9, 66, 0), 30, 9, "donker")

def gong(v):
    v.w(rh(130, 180, r=12), 45, 45, "wit")
    for i in range(5): v.w(rh(80, 4, 0, -50+i*12), 45.6, .6, "grijs")

def videofoon(v):
    v.w(rh(130, 190, r=8), 25, 25, "wit"); v.w(rh(100, 75, 0, 42), 25.8, .8, "donker")
    for x in (-32, 0, 32): v.w(ci(9, x, -30, 20), 26.5, 1.5, "wit2")
    for i in range(3): v.w(rh(40, 3, 0, -62-i*8), 25.6, .6, "grijs")

def aardlek(v):
    v.w(rh(35, 85), 44, 44, "wit"); v.w(rh(35, 45), 60, 16, "wit"); v.w(rh(14, 10, 5, 4), 70, 10, "blauw")
    v.w(rh(7, 7, -10, 4), 61.5, 1.5, "licht")
    for x in (-9, 9):
        for y in (-32, 32): v.w(ci(3.5, x, y, 14), 44.6, .6, "metaal")

def brandwerend(v):
    v.w(ci(33), 0, 50, "rood"); v.w(ci(38), 2, 2, "rood", ci(31)); v.w(ci(31), 1, 1, "doos")

def pv(v):
    v.z(rh(1134, 1762), 0, 30, "donker", rh(1104, 1732)); v.z(rh(1104, 1732), 22, 5, "pv")
    for i in range(1, 6): v.z(rh(2, 1732, -552+i*184), 27, .5, "grijs")
    v.z(rh(1104, 6), 27, .5, "grijs")

def omvormer(v):
    v.w(rh(365, 400, r=15), 150, 140, "wit2"); v.w(rh(300, 300), 10, 10, "metaal"); v.w(rh(120, 60, 0, 90), 151, 1, "donker")
    for x in (-100, -50, 50, 100): v.w(ci(9, x, -206, 16), 90, 18, "donker")

def wcd_2v(v):
    v.w(rh(RAAM, RAAM+HART, r=4), 8, 8, "wit", rh(INZET, INZET, 0, HART/2), rh(INZET, INZET, 0, -HART/2))
    for y in (-HART/2, HART/2): v.w(ci(33, 0, y), 0, 50, "doos"); wcd(v, 0, y)

def wcd_2x(v):
    for x in (-50, 50):
        v.w(rh(RAAM, RAAM, x, r=4), 8, 8, "wit", rh(INZET, INZET, x)); v.w(ci(33, x), 0, 50, "doos"); wcd(v, x)

def wcd_mk(v): opbouw(2, 1)(v)

def cee(water):
    """CEE-form 400V 5-polig, opbouw (rood). Pennen om de 72 graden, aarde onderaan."""
    def f(v):
        b, h, d = (100, 135, 75) if water else (88, 115, 65)
        v.w(rh(b, h, r=8), d, d, "grijs")
        v.w(ci(39, 0, -12), d+42, 42, "rood", ci(32, 0, -12)); v.w(ci(32, 0, -12), d+12, 12, "donker")
        for i in range(5):
            a = math.radians(-90+i*72); r = 5 if i == 0 else 4
            v.w(ci(r, 20*math.cos(a), -12+20*math.sin(a), 16), d+30, 18, "metaal")
        v.w(rh(34, 12, 0, h/2-14), d+46, 46, "rood")                       # scharnier
        v.w(ci(42, 0, -12), d+50, 7, "rood") if not water else None         # klapdeksel
        if water:
            v.w(ci(46, 0, -12), d+34, 16, "grijs", ci(39, 0, -12))         # bajonetring
            v.w(ci(44, 0, -12), d+52, 9, "rood")
        v.w(ci(13, 0, -h/2-9, 20), 45, 26, "donker")                        # wartel
    return f

def thermostaat(v):
    v.w(ci(33), 0, 50, "doos"); v.w(rh(85, 85, r=6), 22, 22, "wit"); v.w(rh(52, 30, 0, 12), 22.8, .8, "donker")
    for x in (-18, 18): v.w(ci(6, x, -24, 20), 23.5, 1.5, "wit2")

def co2(v):
    v.w(ci(33), 0, 50, "doos"); v.w(rh(85, 85, r=6), 25, 25, "wit"); v.w(ci(4, 28, 28, 16), 25.8, .8, "groen")
    for i in range(5): v.w(rh(46, 3, 0, -22+i*8), 25.6, .6, "grijs")

def wtw(v):
    raam(v, 1); blind(v)
    for i, k in enumerate(("wit2", "wit2", "wit2")): v.w(rh(44, 13, 0, 16-i*16), 12, 2, k)
    v.w(ci(2, 18, 24, 12), 12.6, .6, "groen")

def beldrukker(v): v.w(rh(32, 85, r=5), 18, 18, "metaal"); v.w(ci(10, 0, -10), 22, 4, "wit"); v.w(rh(22, 10, 0, 22), 18.6, .6, "wit2")

def lap(v): raam(v, 1); blind(v); v.w(ci(11), 14, 4, "wit2"); v.w(ci(6, n=20), 14.5, .5, "donker")

def ventiel(uit):
    def f(v):
        v.z(ci(60), 0, 60, "metaal", ci(58)); v.z(ci(80, n=48), -10, 10, "wit", ci(56, n=48))
        if uit: v.z(ci(50, n=40), -16, 12, "wit"); v.z(ci(5, n=16), -22, 6, "wit2")
        else: v.z(ci(66, n=48), -34, 5, "wit"); v.z(ci(8, n=16), -29, 29, "metaal")
    return f

def ram(n): return lambda v: raam(v, n, False)


OUT, SW, SE, LF, JB = "Outlet", "SwitchingDevice", "Sensor", "LightFixture", "JunctionBox"
P = "POWEROUTLET"
# symbool, naam, IFC-klasse, type, montage, hoogte (mm), NL-SfB, vorm
COMPONENTEN = [
 ("wcd-1", "Wandcontactdoos enkel", OUT, P, "wand", 300, "62", wcds(1)),
 ("wcd-2", "Wandcontactdoos dubbel, 2-voudig afdekraam", OUT, P, "wand", 300, "62", wcds(2)),
 ("wcd-2-duo", "Wandcontactdoos dubbel, op enkele inbouwdoos", OUT, P, "wand", 300, "62", wcd_duo),
 ("wcd-2v", "Wandcontactdoos dubbel, verticaal", OUT, P, "wand", 300, "62", wcd_2v),
 ("wcd-2x", "Wandcontactdoos 2x enkel, naast elkaar", OUT, P, "wand", 300, "62", wcd_2x),
 ("wcd-3", "Wandcontactdoos dubbel en enkel, 3-voudig afdekraam", OUT, P, "wand", 300, "62", wcds(3)),
 ("wcd-mk", "Wandcontactdoos dubbel, opbouw (meterkast)", OUT, P, "wand", None, "62", opbouw(2, 1)),
 ("wcd-4", "Wandcontactdoos 4-voudig, opbouw", OUT, P, "wand", None, "62", opbouw(2, 2)),
 ("wcd-1-sw", "Wandcontactdoos enkel, spatwaterdicht", OUT, P, "wand", 400, "62", spatwater(1)),
 ("wcd-2-sw", "Wandcontactdoos dubbel, spatwaterdicht", OUT, P, "wand", 400, "62", spatwater(2)),
 ("wcd-s", "Wandcontactdoos enkel, geschakeld", OUT, P, "wand", 300, "62", wcds(1)),
 ("wcd-oven", "Wandcontactdoos oven, aparte groep", OUT, P, "wand", None, "62", wcds(1)),
 ("wcd-q", "Wandcontactdoos quooker of close-in boiler, aparte groep", OUT, P, "wand", None, "62", wcds(1)),
 *[(f"wcd-{k}", f"Wandcontactdoos {n}", OUT, P, "wand", None, "62", wcds(1)) for k, n in (
   ("wd", "droger"), ("wm", "wasmachine"), ("er", "elektrische radiator"), ("ak", "wasemkap"), ("kk", "koelkast"), ("mv", "MV-box"),
   ("vw", "vaatwasser"), ("combi", "combi-oven"), ("cd", "condensdroger"), ("wp", "warmtepomp"))],
 ("cee", "CEE-form 400V 5-polig, opbouw", OUT, P, "wand", None, "62", cee(False)),
 ("cee-sw", "CEE-form 400V 5-polig, waterdicht, opbouw", OUT, P, "wand", None, "62", cee(True)),
 ("wcd-sch", "Schakelaar en wandcontactdoos, 2-voudig afdekraam", OUT, P, "wand", 1050, "62", wcd_wip),
 ("perilex", "Kookaansluiting 2x230V", OUT, P, "wand", 300, "62", perilex(4)),
 ("kook3f", "Kookaansluiting 3-fase", OUT, P, "wand", 300, "62", perilex(5)),
 ("vloerpot-1", "Vloerpot met enkele wandcontactdoos", OUT, P, "vloer", 0, "62", vloerpot(1)),
 ("vloerpot-2", "Vloerpot met dubbele wandcontactdoos", OUT, P, "vloer", 0, "62", vloerpot(2)),
 ("vloerpot-2d", "Vloerpot met dubbele wandcontactdoos en data", OUT, P, "vloer", 0, "62", vloerpot(2, "data")),
 ("vloerpot-2c", "Vloerpot met dubbele wandcontactdoos en CAI", OUT, P, "vloer", 0, "62", vloerpot(2, "cai")),
 ("vloerpot-2dc", "Vloerpot met dubbele wandcontactdoos, data en CAI", OUT, P, "vloer", 0, "62", vloerpot(2, "data", "cai")),
 ("lp-plafond", "Plafondlichtpunt", JB, "POWER", "plafond", 2600, "63", lp_plafond),
 ("lp-wand", "Wandlichtpunt", JB, "POWER", "wand", 1800, "63", lp_wand),
 ("lp-buiten", "Buitenlichtpunt met armatuur", LF, "POINTSOURCE", "wand", 1800, "63", lp_buiten),
 ("lp-verhuisfitting", "Verhuisfitting met LED-lamp", LF, "POINTSOURCE", "plafond", 2600, "63", verhuisfitting),
 ("sch-1", "Schakelaar enkelpolig", SW, "TOGGLESWITCH", "wand", 1050, "63", schak()),
 ("sch-2", "Serieschakelaar", SW, "TOGGLESWITCH", "wand", 1050, "63", schak(2)),
 ("sch-1x2", "Twee enkele schakelaars, 2-voudig afdekraam", SW, "TOGGLESWITCH", "wand", 1050, "63", sch_1x2),
 ("sch-w", "Wisselschakelaar", SW, "TOGGLESWITCH", "wand", 1050, "63", schak()),
 ("sch-k", "Kruisschakelaar", SW, "TOGGLESWITCH", "wand", 1050, "63", schak()),
 ("sch-t", "Trekschakelaar", SW, "TOGGLESWITCH", "wand", 1050, "63", trek),
 ("sch-dim", "Dimmer", SW, "DIMMERSWITCH", "wand", 1050, "63", dimmer),
 ("bm", "Bewegingsmelder plafond", SE, "MOVEMENTSENSOR", "plafond", 2600, "63", bewegingsmelder),
 ("rm", "Rookmelder", SE, "SMOKESENSOR", "plafond", 2600, "65", rookmelder),
 ("data", "Data-aansluiting 2x RJ45", OUT, "DATAOUTLET", "wand", 300, "64", data),
 ("data-ll", "Inbouwdoos met datakabel, niet afgemonteerd", JB, "DATA", "wand", 300, "64", deksel("blauw")),
 ("cai", "CAI-aansluiting", OUT, "AUDIOVISUALOUTLET", "wand", 300, "64", cai),
 ("ll", "Loze leiding, inbouwdoos met deksel", JB, "USERDEFINED", "wand", 300, "61", deksel("grijs")),
 ("ibd-brandwerend", "Brandwerende inbouwdoos", JB, "POWER", "wand", None, "61", brandwerend),
 ("aard", "Centraal aardpunt", JB, "USERDEFINED", "wand", 300, "61", aardpunt),
 ("aardlek", "Aardlekschakelaar 2-polig", "ProtectiveDevice", "RESIDUALCURRENTCIRCUITBREAKER", "wand", None, "61", aardlek),
 ("zonw", "Aansluitpunt rolluik of zonwering", JB, "POWER", "wand", 2300, "62", zonwering),
 ("ev", "Aansluitpunt laadstation", JB, "POWER", "wand", 1200, "62", ev_punt),
 ("ev-lader", "Laadstation wandmodel", "ElectricAppliance", "USERDEFINED", "wand", 1200, "62", ev_lader),
 ("gk", "Grondkabel op rol met lasdoos", "CableSegment", "CABLESEGMENT", "wand", 300, "62", grondkabel),
 ("th", "Ruimtethermostaat", "Controller", "USERDEFINED", "wand", 1500, "56", thermostaat),
 ("co2", "CO2-sensor", SE, "CO2SENSOR", "wand", 1500, "57", co2),
 ("wtw", "Bediening WTW", "Controller", "USERDEFINED", "wand", 1050, "57", wtw),
 ("mv-in", "Toevoerventiel ventilatie", "AirTerminal", "DIFFUSER", "plafond", 2600, "57", ventiel(False)),
 ("mv-out", "Afvoerventiel ventilatie", "AirTerminal", "DIFFUSER", "plafond", 2600, "57", ventiel(True)),
 ("lap", "Lichtaansluitpunt wand", JB, "POWER", "wand", 1800, "63", lap),
 ("bel", "Beldrukker", SW, "MOMENTARYSWITCH", "wand", 1200, "64", beldrukker),
 ("gong", "Schel", "Alarm", "BELL", "wand", 2200, "64", gong),
 ("vf", "Videofoon", "CommunicationsAppliance", "USERDEFINED", "wand", 1500, "64", videofoon),
 ("pv-paneel", "PV-paneel", "SolarDevice", "SOLARPANEL", "vloer", None, "61", pv),
 ("pv-omvormer", "PV-omvormer", "Transformer", "INVERTER", "wand", None, "61", omvormer),
] + [(f"raam-{n}", f"Afdekraam {n}-voudig, los", "BuildingElementProxy", None, "wand", None, "61", ram(n)) for n in range(1, 6)]

# IFC2x3 kent geen losse klassen voor deze elementen, wel de bovenliggende klasse
IFC2X3 = {"Outlet": "FlowTerminal", "LightFixture": "FlowTerminal", "ElectricAppliance": "FlowTerminal",
          "SwitchingDevice": "FlowController", "ProtectiveDevice": "FlowController", "JunctionBox": "FlowFitting",
          "Sensor": "DistributionControlElement", "Controller": "DistributionControlElement", "AirTerminal": "FlowTerminal", "Alarm": "DistributionControlElement",
          "CableSegment": "FlowSegment", "Transformer": "EnergyConversionDevice",
          "CommunicationsAppliance": "BuildingElementProxy", "SolarDevice": "BuildingElementProxy",
          "BuildingElementProxy": "BuildingElementProxy"}
SFB = {"56": "Warmtedistributie", "57": "Luchtbehandeling", "61": "Centrale elektrotechnische voorzieningen", "62": "Krachtstroom", "63": "Verlichting",
       "64": "Communicatie", "65": "Beveiliging"}


class Model:
    def __init__(self, schema, naam):
        self.s, self.naam = schema, naam
        f = self.f = ifcopenshell.file(schema=schema)
        f.header.file_name.name = naam + ".ifc"
        c = f.create_entity
        app = c("IfcApplication", c("IfcOrganization", Name="Eigen bibliotheek"), "1.0", "Elektra IFC-bibliotheek", "elektra-ifc")
        wie = c("IfcPersonAndOrganization", c("IfcPerson", FamilyName="Bibliotheek"), app.ApplicationDeveloper)
        self.oh = c("IfcOwnerHistory", OwningUser=wie, OwningApplication=app, ChangeAction="NOCHANGE", CreationDate=1797552000)
        self.o = self.pt(0, 0, 0)
        self.ctx = c("IfcGeometricRepresentationContext", None, "Model", 3, 1e-4, c("IfcAxis2Placement3D", self.o))
        self.body = c("IfcGeometricRepresentationSubContext", "Body", "Model", ParentContext=self.ctx, TargetView="MODEL_VIEW")
        eh = c("IfcUnitAssignment", [c("IfcSIUnit", None, "LENGTHUNIT", "MILLI", "METRE"), c("IfcSIUnit", None, "AREAUNIT", None, "SQUARE_METRE"),
               c("IfcSIUnit", None, "VOLUMEUNIT", None, "CUBIC_METRE"), c("IfcSIUnit", None, "PLANEANGLEUNIT", None, "RADIAN")])
        pr = self.root("IfcProject", "project", Name=naam, RepresentationContexts=[self.ctx], UnitsInContext=eh)
        vorige, pl = pr, None
        for k, n in (("Site", "Terrein"), ("Building", "Bibliotheek"), ("BuildingStorey", "00 begane grond")):
            pl = self.plaats(pl)
            kw = {"Elevation": 0.} if k == "BuildingStorey" else {}
            e = self.root("Ifc"+k, k, Name=n, ObjectPlacement=pl, CompositionType="ELEMENT", **kw)
            self.root("IfcRelAggregates", "agg"+k, RelatingObject=vorige, RelatedObjects=[e]); vorige = e
        self.laag, self.laagpl, self.els, self.st, self.sfb = vorige, pl, [], {}, {}
    def pt(self, *a): return self.f.create_entity("IfcCartesianPoint", [float(x) for x in a])
    def ri(self, *a): return self.f.create_entity("IfcDirection", [float(x) for x in a])
    def gid(self, sleutel):
        # vaste GUID per bestand en onderdeel: opnieuw genereren levert dezelfde GUID's
        return ifcopenshell.guid.compress(uuid.uuid5(uuid.NAMESPACE_URL, f"elektra-ifc/{self.s}/{self.naam}/{sleutel}").hex)
    def root(self, t, sleutel, **kw): return self.f.create_entity(t, GlobalId=self.gid(sleutel), OwnerHistory=self.oh, **kw)
    def plaats(self, rel, x=0, y=0, z=0):
        return self.f.create_entity("IfcLocalPlacement", rel, self.f.create_entity("IfcAxis2Placement3D", self.pt(x, y, z)))
    def stijl(self, k):
        if k not in self.st:
            c = self.f.create_entity
            r = c("IfcSurfaceStyleRendering", SurfaceColour=c("IfcColourRgb", k, *map(float, KLEUR[k])),
                  Transparency=float(DOORZICHTIG.get(k, 0)), ReflectanceMethod="NOTDEFINED")
            s = c("IfcSurfaceStyle", k, "BOTH", [r])
            self.st[k] = c("IfcPresentationStyleAssignment", [s]) if self.s == "IFC2X3" else s
        return self.st[k]
    def lijn(self, p):
        q = [self.pt(*a) for a in p]
        return self.f.create_entity("IfcPolyline", q+[q[0]])
    def solide(self, vlak, n0, dik, kleur, p, gaten):
        c = self.f.create_entity
        if gaten: prof = c("IfcArbitraryProfileDefWithVoids", "AREA", None, self.lijn(p), [self.lijn(g) for g in gaten])
        else: prof = c("IfcArbitraryClosedProfileDef", "AREA", None, self.lijn(p))
        if vlak == "w": ax = c("IfcAxis2Placement3D", self.pt(0, -n0, 0), self.ri(0, -1, 0), self.ri(1, 0, 0))
        else: ax = c("IfcAxis2Placement3D", self.pt(0, 0, n0), self.ri(0, 0, 1), self.ri(1, 0, 0))
        s = c("IfcExtrudedAreaSolid", prof, ax, self.ri(0, 0, 1), float(dik))
        c("IfcStyledItem", s, [self.stijl(kleur)])
        return s
    def element(self, comp, pos=(0, 0, 0)):
        sym, naam, kl, pre, mont, hoogte, sfb, vorm = comp
        c = self.f.create_entity
        v = Vorm(); vorm(v)
        rep = c("IfcShapeRepresentation", self.body, "Body", "SweptSolid", [self.solide(*d) for d in v.d])
        kw = {}
        oud = self.s == "IFC2X3"
        klasse = "Ifc" + (IFC2X3[kl] if oud else kl)
        typeklasse = "IfcBuildingElementProxyType" if klasse == "IfcBuildingElementProxy" else f"Ifc{kl}Type"
        sch = ifcopenshell.schema_by_name(self.s)
        attr = [a for a in sch.declaration_by_name(typeklasse).all_attributes() if a.name() == "PredefinedType"][0]
        mag = attr.type_of_attribute().declared_type().enumeration_items()
        p = pre if pre in mag else ("COMMUNICATIONSOUTLET" if pre == "DATAOUTLET" else "USERDEFINED" if "USERDEFINED" in mag else "NOTDEFINED")
        if not oud: kw["PredefinedType"] = p
        e = self.root(klasse, sym, Name=naam, ObjectType=sym, ObjectPlacement=self.plaats(self.laagpl, *pos),
                      Representation=c("IfcProductDefinitionShape", None, None, [rep]), Tag=sym, **kw)
        t = self.root(typeklasse, sym+"type", Name=naam, Tag=sym, ElementType=sym, PredefinedType=p)
        self.root("IfcRelDefinesByType", sym+"rt", RelatedObjects=[e], RelatingType=t)
        w = lambda n, ty, x: c("IfcPropertySingleValue", n, None, c(ty, x))
        props = [w("Symbool", "IfcLabel", sym), w("Omschrijving", "IfcText", naam), w("Montage", "IfcLabel", mont), w("Merkgebonden", "IfcBoolean", False)]
        if hoogte is not None: props.append(w("Montagehoogte", "IfcLengthMeasure", float(hoogte)))
        ps = self.root("IfcPropertySet", sym+"ps", Name="Elektra_Optie", HasProperties=props)
        self.root("IfcRelDefinesByProperties", sym+"rp", RelatedObjects=[e], RelatingPropertyDefinition=ps)
        self.sfb.setdefault(sfb, []).append(e); self.els.append(e)
        return v
    def bewaar(self, pad):
        c = self.f.create_entity
        self.root("IfcRelContainedInSpatialStructure", "inhoud", RelatedElements=self.els, RelatingStructure=self.laag)
        bron = c("IfcClassification", Source="BIM Loket", Edition="NL/SfB", Name="NL/SfB")
        for code, els in self.sfb.items():
            ref = c("IfcClassificationReference", Name=SFB[code], ReferencedSource=bron)
            ref[1] = code   # ItemReference (2x3) / Identification (4)
            self.root("IfcRelAssociatesClassification", "sfb"+code, RelatedObjects=els, RelatingClassification=ref)
        pad.parent.mkdir(parents=True, exist_ok=True); self.f.write(str(pad))


def main(uit="elektra_ifc"):
    uit = Path(uit)
    for schema in ("IFC2X3", "IFC4"):
        alles = Model(schema, "elektra_bibliotheek")
        x = y = kol = 0
        for comp in COMPONENTEN:
            m = Model(schema, comp[0]); m.element(comp); m.bewaar(uit/schema.lower()/f"{comp[0]}.ifc")
            stap = 2000 if comp[0].startswith("pv") else 700
            alles.element(comp, (x, 0, y)); x += stap; kol += 1
            if kol == 9: kol = 0; x = 0; y -= 700
        alles.bewaar(uit/schema.lower()/"elektra_bibliotheek.ifc")
    print(f"{len(COMPONENTEN)} componenten x 2 schema's in {uit.resolve()}")


if __name__ == "__main__":
    main(*sys.argv[1:2])
