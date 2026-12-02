# Build the interactive Rockport map (map/) from the district-map data.
#
#   python -I tools/build_map.py              # data + images (needs the game install for the map texture and icons)
#   python -I tools/build_map.py --data-only  # only refresh map/data.json from the JSON files
#
# Reads D:/nfsmw-district-map/{neighbourhoods,locations}.json at build time; nothing is copied by hand.
# Images: the game's own map texture (MINI_MAP.BIN), borough lines from the borough-unlock maps,
# hatching for road areas inside no neighbourhood, and the game's own map icons.
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw

SRC = r"D:/nfsmw-district-map"
GAME = r"D:/Games/Need for Speed Most Wanted"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "map")
ASSETS = os.path.join(OUT, "assets")
SZ = 4096                      # coordinate space of the data (px_4096)
IMG = 2048                     # size of the raster layers we ship
X0, Y0, W = -1224.889, -1591.145, 6659.332   # TrackInfo L2RA calibration (see NOTES.md)

def w2p(x, y, s=SZ):
    return ((x - X0) / W * s, (1 - (y - Y0) / W) * s)

# Same colours as districts.png (tools/render.py and tools/features.py)
COL = {"OCEAN HILLS": (255, 92, 92), "DOWNTOWN ROCKPORT": (80, 160, 255), "NORTH ROSEWOOD": (110, 230, 90),
       "SOUTH ROSEWOOD": (240, 220, 70), "CENTRAL ROSEWOOD": (235, 100, 235), "NORTH GRAY POINT": (70, 230, 230),
       "SOUTH GRAY POINT": (255, 160, 50), "POINT CAMDEN": (190, 150, 255)}
# Borough title spots, as placed on districts.png (the only hand-placed positions there)
BPOS = {"ROSEWOOD": (1000, 290), "CAMDEN BEACH": (3420, 300), "ROCKPORT": (1300, 2760)}
KINDS = {  # key in locations.json -> (legend label, colour, icon)
    "pursuit_breakers": ("Pursuit breaker", (255, 70, 70), "MINIMAP_ICON_PURSUIT_BR"),
    "hiding_spots": ("Hiding spot", (80, 235, 120), "MINIMAP_ICON_HIDING_SPO"),
    "jumps": ("Jump", (255, 225, 60), "triangle"),
    "safehouses": ("Safehouse", (90, 140, 255), "MINIMAP_ICON_SAFE_HOUSE"),
    "shops": ("Customization shop", (200, 110, 255), "MINIMAP_ICON_CHOP_SHOP"),
    "car_lots": ("Car lot", (255, 140, 200), "MINIMAP_ICON_CAR_LOT"),
    "tollbooths": ("Tollbooth", (255, 150, 40), "TOLLBOOTH_ICON"),
    "garages": ("Garage", (90, 220, 255), "square"),
}
hexc = lambda c: "#%02x%02x%02x" % tuple(c)
r1 = lambda v: round(v, 1)

nb = json.load(open(f"{SRC}/neighbourhoods.json", encoding="utf-8"))
loc = json.load(open(f"{SRC}/locations.json", encoding="utf-8"))
nb.sort(key=lambda n: n["order"])

# ---- neighbourhood raster, first match wins (as the game's FindZone)
def zone_raster(s):
    lab = np.full((s, s), -1, np.int16)
    for i in reversed(range(len(nb))):
        m = Image.new("L", (s, s), 0)
        ImageDraw.Draw(m).polygon([w2p(*p, s) for p in nb[i]["world_xy"]], fill=1)
        lab[np.asarray(m) > 0] = i
    return lab
LS = 512
lab = zone_raster(LS)
def zone_at(x, y):
    u, v = w2p(x, y, LS)
    return int(lab[int(v), int(u)]) if 0 <= u < LS and 0 <= v < LS else -1

from scipy import ndimage
neigh = []
for i, n in enumerate(nb):
    m = lab == i
    dt = ndimage.distance_transform_edt(np.pad(m, 1))[1:-1, 1:-1]
    y, x = np.unravel_index(np.argmax(dt), dt.shape)
    neigh.append(dict(name=n["name"].title(), key=n["name"], borough=n["borough"], color=hexc(COL[n["name"]]),
                      pts=[[r1(a) for a in w2p(*p)] for p in n["world_xy"]],
                      label=[round((x + .5) * SZ / LS), round((y + .5) * SZ / LS)]))

# ---- streets: chain segments into polylines, colour by the neighbourhood most of the road lies in
def chains(segs):
    out = []
    for a, b in segs:
        a, b = tuple(a), tuple(b)
        if out and out[-1][-1] == a: out[-1].append(b)
        else: out.append([a, b])
    return out
def lighten(c, k=.45): return tuple(int(v + (255 - v) * k) for v in c)
streets = []
for s in loc["streets"]["items"]:
    segs = s.get("segments_world") or []
    if not segs: continue
    zs = [zone_at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in segs]
    zs = [z for z in zs if z >= 0]
    base = COL[nb[max(set(zs), key=zs.count)]["name"]] if zs else (200, 200, 200)
    paths = [[r1(v) for p in c for v in w2p(*p)] for c in chains(segs)]
    # label runs along the longest chain, left to right
    best = max(paths, key=lambda q: sum(np.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) for i in range(0, len(q) - 2, 2)))
    if best[0] > best[-2]: best = [v for i in range(len(best) - 2, -1, -2) for v in best[i:i + 2]]
    sign = (s.get("highway_sign") or {}).get("text")
    # where a "checked" name was confirmed: race names, scenery near the road, a Blacklist bio
    cb = (s.get("checked_by") or "").lower()
    via = [w for k, w in (("race name", "race list"), ("scenery", "game scenery"), ("blacklist", "Blacklist bio"), ("sign", "road sign")) if k in cb]
    streets.append(dict(id=s["street_id"], name=s.get("name"), conf=s.get("name_confidence"), sign=sign,
                        kind=s.get("place_kind") or "street", radio=s.get("radio_name"), via=via, color=hexc(lighten(base)), paths=paths, label=best))

# ---- places: area names that are not streets (neighbourhoods, parks, a stadium...), from the community check
# of the street names (locations.json "community") plus street-area names whose place_kind is not "street".
# confidence "community" = known from players only, not found in the game files; shown with a "community" tag.
areas = []
for c in (loc.get("community") or {}).get("items", []):
    x, y = c.get("px_4096") or [round(v) for v in w2p(*c["world_xy"])]
    areas.append(dict(name=c["name"], kind=c.get("kind", "place"), community=c.get("confidence") == "community",
                       note=c.get("note"), x=int(x), y=int(y)))
# a community name that is a street is shown on the street itself; a landmark of the same name gives way to the place
street_names = {s["name"] for s in streets if s["kind"] == "street"}
areas = [a for a in areas if not (a["kind"] == "street" and a["name"] in street_names)]
have = {p["name"] for p in areas}
for s in streets:
    if s["kind"] != "street" and s["name"] and s["name"] not in have:
        q = s["label"]; mid = len(q) // 4 * 2
        areas.append(dict(name=s["name"], kind=s["kind"], community=False, note=None, x=round(q[mid]), y=round(q[mid + 1])))

# ---- area names: neighbourhoods inside the game's districts, drawn as district-style labels (no border is known).
# Player feedback on the map (r/nfsmw, Kitchen-Durian-3698): Heritage Heights and Hillcrest are neighbourhoods,
# not streets; Petersburg is the south of Rosewood (windmills, bus station, Vic's home; on road signs);
# Ironwood Estates is the mansions by the forest near Highlander Stadium (the player was not sure: shown with "?").
AREA_NAMES = {  # name -> (source shown in the tooltip, tentative, position or None = keep the place's own)
    "Heritage Heights": ("road sign, players", False, None),
    "Hillcrest": ("road sign, players", False, None),
    "Petersburg": ("road sign, players", False, (1700, 2265)),
    "Ironwood Estates": ("players (unsure), race name", True, (1190, 465)),
}
area_labels = []
for name, (src, tentative, pos) in AREA_NAMES.items():
    p = next((a for a in areas if a["name"] == name), None)
    x, y = pos or (p["x"], p["y"])
    z = zone_at(X0 + x / SZ * W, Y0 + (1 - y / SZ) * W)   # the district it lies in gives the colour
    area_labels.append(dict(name=name, x=x, y=y, source=src, tentative=tentative,
                            district=nb[z]["name"].title() if z >= 0 else None, color=hexc(COL[nb[z]["name"]]) if z >= 0 else "#e6e6e6"))
areas = [a for a in areas if a["name"] not in AREA_NAMES]
# landmark names corrected by players: the game's own name is kept in the tooltip
LANDMARK_FIX = {"Park Trails": ("Highland Trails", "players (in-game sign)")}

# ---- points
gp = loc["gameplay_places"]
pts = {k: [[round(v) for v in w2p(*f["world_xyz"][:2])] for f in gp[k]] for k in
       ("pursuit_breakers", "hiding_spots", "jumps", "safehouses", "shops", "car_lots")}
mk = loc["markers"]["items"]
pts["tollbooths"] = [[round(v) for v in w2p(*m["world_xyz"][:2])] for m in mk if m["type"] == "TollboothMarker"]
pts["garages"] = [[round(v) for v in w2p(*m["world_xyz"][:2])] for m in mk if m["type"] == "GarageMarker"]
landmarks = [dict(name=l["name"], x=round(w2p(*l["world_xy"])[0]), y=round(w2p(*l["world_xy"])[1]))
             for l in loc["landmarks"]["items"] if l["name"] not in have]
for l in landmarks:
    if l["name"] in LANDMARK_FIX:
        l["game_name"], (l["name"], l["source"]) = l["name"], LANDMARK_FIX[l["name"]]
nozone = [dict(x=round(w2p(*s["world_xy"])[0]), y=round(w2p(*s["world_xy"])[1]), road_m=s["road_m"],
               next_to=[t.title() for t in s["next_to"]], streets=s["street_ids"])
          for s in loc["no_zone_roads"]["spots"]]

# ---- events (locations.json "events", read from gameplay.bin and L2RA.BUN by the district-map tools).
# Each point is [x, y, title, subtitle]; px_4096 is already in our coordinate space.
ev = loc.get("events") or {}
EL = ev.get("legend", {})
rivals = ev.get("rivals", {})
EVENT_KINDS = {}            # key -> (label, colour, icon, points); icon "gi:NAME" = game icon, else a drawn shape
def add_kind(key, leg, label, pts):
    if not pts: return
    L = EL.get(leg, {})
    EVENT_KINDS[key] = (label, tuple(L.get("rgb", (220, 220, 220))), L.get("icon", "dot"), pts)
P = lambda e: [int(e["px_4096"][0]), int(e["px_4096"][1])]
races = ev.get("races", [])
def race_sub(r):
    bits = [EL.get(r["type"], {}).get("label", r["type"].title())]
    if r.get("reverse"): bits.append("reversed")
    if r.get("blacklist"):
        bits.append("Blacklist " + ", ".join(f"#{b}" for b in r["blacklist"]))
    return " · ".join(bits)
for t in ("circuit", "sprint", "lap knockout", "drag", "tollbooth", "speedtrap"):
    rs = [r for r in races if r["type"] == t and not r.get("rival_race")]
    add_kind("race-" + t.replace(" ", "-"), t, EL.get(t, {}).get("label", t.title()) + "s",
             [P(r) + [r["name"], race_sub(r)] for r in rs])
add_kind("race-rival", "rival", "Blacklist rival races",
         [P(r) + [r["name"], race_sub(r) + " · vs " + " / ".join(r.get("rival") or ["?"])]
          for r in races if r.get("rival_race")])
add_kind("cameras", "camera", "Speed cameras",
         [P(c) + ["Speed camera", f"Free roam · from Blacklist #{c['blacklist']}"] for c in ev.get("speed_cameras", [])])
add_kind("challenges", "challenge", "Challenge Series",
         # vault numbers are internal, not the in-game Challenge Series order, so they are not shown
         [P(c) + [c["name"], "Challenge Series" + (" · tollbooth time trial" if "tollbooth" in c["vault"].lower() else "")]
          for c in ev.get("challenges", [])])
places = ev.get("named_places", [])
is_police = lambda p: "police" in p["name"].lower()
is_fire = lambda p: "fire" in p["name"].lower()
add_kind("police", "police", "Police stations", [P(p) + [p["name"], "Police station"] for p in places if is_police(p)])
add_kind("fire", "fire", "Fire halls", [P(p) + [p["name"], "Fire hall"] for p in places if is_fire(p)])
add_kind("places", "story", "Named places",
         [P(p) + [p["name"], "Named place"] for p in places if not is_police(p) and not is_fire(p)])
add_kind("story", "story", "Story points", [P(s) + [s["name"], "Story"] for s in ev.get("story_points", [])])
add_kind("busted", "busted", "Busted spots", [P(b) + ["Busted spot", "Where the game stages a bust"] for b in ev.get("busted_spots", [])])
EVENT_KINDS["places"] = ("Named places", (255, 255, 255), "diamond", EVENT_KINDS["places"][3]) if "places" in EVENT_KINDS else None
EVENT_KINDS = {k: v for k, v in EVENT_KINDS.items() if v}

# highway signs: the real in-game sign texts, each at every spot where that sign stands
signs = [dict(text=h["text"], borough=h.get("borough"), pts=[[round(v) for v in w2p(*p)] for p in h["world_xy"]])
         for h in (loc.get("highway_signs") or {}).get("items", [])]

data = dict(size=SZ, image=IMG, signs=signs, places=areas, areas=area_labels,
            boroughs=[dict(name=k.title(), x=x, y=y) for k, (x, y) in BPOS.items()],
            neighbourhoods=neigh, streets=streets, landmarks=landmarks, nozone=nozone,
            kinds={k: dict(label=v[0], color=hexc(v[1]), icon=v[2], pts=pts[k]) for k, v in KINDS.items()},
            events={k: dict(label=v[0], color=hexc(v[1]), icon=v[2].replace("gi:", "") if v[2].startswith("gi:") else v[2], pts=v[3])
                    for k, v in EVENT_KINDS.items()})
os.makedirs(ASSETS, exist_ok=True)
with open(os.path.join(OUT, "data.json"), "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print("data.json:", len(neigh), "neighbourhoods,", len(streets), "streets,", len(landmarks), "landmarks,",
      len(signs), "signs at", sum(len(s["pts"]) for s in signs), "spots,",
      ", ".join(f"{len(v)} {k}" for k, v in pts.items()))
print("events:", ", ".join(f"{len(v[3])} {k}" for k, v in EVENT_KINDS.items()))

# ---- images from the game install
sys.path.insert(0, os.path.join(SRC, "tools"))
import gameicons

def event_icons():
    for k, (_, col, ic, _p) in EVENT_KINDS.items():
        if ic.startswith("gi:"):
            gameicons.tinted(ic[3:], col, 48).save(os.path.join(ASSETS, f"icon-{k}.png"), optimize=True)

if "--data-only" in sys.argv:
    if "--icons" in sys.argv: event_icons(); print("event icons written")
    sys.exit()
event_icons()
import minimap, roads

def tex(fn):
    t = minimap.tiles(f"{GAME}/TRACKS/L2RA/{fn}")
    img = np.zeros((1024, 1024, 4), np.uint8)
    for i, tile in t.items():
        r, c = divmod(i, 8); img[r*128:(r+1)*128, c*128:(c+1)*128] = tile
    return img
full, un1, un2 = tex("MINI_MAP.BIN"), tex("MINI_MAP_Unlock_1.BIN"), tex("MINI_MAP_Unlock_2.BIN")
Image.fromarray(full[..., :3]).resize((IMG, IMG), Image.LANCZOS).save(os.path.join(ASSETS, "base.webp"), quality=86, method=6)

# borough lines: same rule as districts.png (neighbourhood -> borough; unlock-map fog edge outside polygons)
lum = lambda a: a[..., :3].astype(float).mean(-1)
def reveal(u):
    r = lum(u) / np.maximum(lum(full), 8)
    r = ndimage.gaussian_filter(np.clip(r, 0, 1), 4)
    r = np.asarray(Image.fromarray((r * 255).astype(np.uint8)).resize((IMG, IMG), Image.BILINEAR)) > 127
    l, n = ndimage.label(r); sizes = ndimage.sum(r, l, range(1, n + 1))
    return l == (1 + int(np.argmax(sizes)))
ros = reveal(un1); cam = reveal(un2) & ~ros
bor = np.full((IMG, IMG), 2, np.int8); bor[ros] = 0; bor[cam] = 1
BI = {"Rosewood": 0, "Camden Beach": 1, "Rockport": 2}
zl = zone_raster(IMG)
for i, n in enumerate(nb): bor[zl == i] = BI[n["borough"]]
b = np.zeros((IMG, IMG), bool)
b[:, 1:] |= bor[:, 1:] != bor[:, :-1]; b[1:, :] |= bor[1:, :] != bor[:-1, :]
lo = np.zeros((IMG, IMG, 4), np.uint8)
lo[ndimage.binary_dilation(b, iterations=3)] = (10, 10, 14, 220); lo[ndimage.binary_dilation(b, iterations=1)] = (255, 255, 255, 255)
Image.fromarray(lo).save(os.path.join(ASSETS, "boroughs.png"), optimize=True)

# no-zone hatching near roads
rm = Image.new("L", (IMG, IMG), 0); rd = ImageDraw.Draw(rm)
for a, c, sid in roads.network(): rd.line([w2p(*a, IMG), w2p(*c, IMG)], fill=1, width=3)
road = np.asarray(rm) > 0
near = ndimage.distance_transform_edt(~road[::2, ::2]) < 38
near = np.asarray(Image.fromarray(near).resize((IMG, IMG), Image.NEAREST))
nz = (zl < 0) & near
yy, xx = np.mgrid[0:IMG, 0:IMG]
hz = np.zeros((IMG, IMG, 4), np.uint8)
hz[nz] = (0, 0, 0, 70); hz[nz & (((xx + yy) % 12) < 2)] = (235, 235, 235, 130)
Image.fromarray(hz).save(os.path.join(ASSETS, "nozone.png"), optimize=True)

# the game's own icons, tinted like districts.png
for k, (_, col, ic) in KINDS.items():
    if ic.isupper():
        gameicons.tinted(ic, col, 48).save(os.path.join(ASSETS, f"icon-{k}.png"), optimize=True)
print("images written to", ASSETS)
