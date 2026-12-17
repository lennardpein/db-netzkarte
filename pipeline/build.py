"""Build map data for the DB network map.

Inputs  (raw/):
  osm/rail.osm.pbf   OSM extract filtered to railway features (osmium tags-filter)
  gtfs_fv/x/         gtfs.de long-distance feed (unzipped)
  gtfs_rv/x/         gtfs.de regional feed (unzipped)
  ../data/closures.json  curated construction closures

Outputs (build/):
  tracks.geojsonl    one feature per track segment (speed, usage, trains/hour)
  stations.geojson   stations with departures
  closures.geojson   closure corridors traced on the network
  meta.json          build metadata (feed version, reference day, ...)
"""

import csv
import datetime as dt
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import osmium
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
OUT = ROOT / "build"
OUT.mkdir(exist_ok=True)

REF_DAY = dt.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else dt.date(2026, 12, 16)
WINDOW = (6 * 3600, 22 * 3600)  # count trains departing 06:00-22:00
WINDOW_H = (WINDOW[1] - WINDOW[0]) / 3600

# Local metric projection (good enough for Germany-scale distance work)
LAT0 = 51.0
KX = 111320.0 * math.cos(math.radians(LAT0))
KY = 110540.0


def proj(lon, lat):
    return lon * KX, lat * KY


# ---------------------------------------------------------------------------
# 1. OSM
# ---------------------------------------------------------------------------

def parse_speed(*vals):
    best = None
    for v in vals:
        if not v:
            continue
        for m in re.findall(r"\d+", v):
            n = int(m)
            if "mph" in v:
                n = round(n * 1.609)
            if 5 <= n <= 400:
                best = n if best is None else max(best, n)
    return best


class RailHandler(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways = []  # dicts
        self.stations = []

    def node(self, n):
        t = n.tags
        if (
            t.get("railway") in ("station", "halt")
            and n.location.valid()
            and t.get("station") not in ("subway", "light_rail", "tram", "monorail", "funicular")
            and t.get("subway") != "yes"
            and t.get("tram") != "yes"
        ):
            self.stations.append((n.location.lon, n.location.lat, t.get("name", ""), t.get("railway")))

    def way(self, w):
        t = w.tags
        rw = t.get("railway")
        if rw not in ("rail", "construction"):
            return
        if rw == "construction" and t.get("construction") not in ("rail", None):
            return
        gauge = t.get("gauge", "1435")
        if "1435" not in gauge:
            return  # narrow gauge, skip
        try:
            nodes = [(nd.ref, nd.location.lon, nd.location.lat) for nd in w.nodes if nd.location.valid()]
        except osmium.InvalidLocationError:
            return
        if len(nodes) < 2:
            return
        self.ways.append(
            dict(
                id=w.id,
                nodes=nodes,
                status="construction" if rw == "construction" else "active",
                service=t.get("service"),
                usage=t.get("usage"),
                hs=t.get("highspeed") == "yes",
                el=t.get("electrified", "no") not in ("no", "") ,
                speed=parse_speed(t.get("maxspeed"), t.get("maxspeed:forward"), t.get("maxspeed:backward")),
                ref=t.get("ref"),
                name=t.get("name"),
                tracks=t.get("tracks"),
            )
        )


def load_osm():
    h = RailHandler()
    h.apply_file(str(RAW / "osm" / "rail.osm.pbf"), locations=True)
    print(f"OSM: {len(h.ways)} ways, {len(h.stations)} station nodes")
    return h.ways, h.stations


# ---------------------------------------------------------------------------
# 2. GTFS
# ---------------------------------------------------------------------------

def read_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        yield from csv.DictReader(f)


def hms(s):
    h, m, sec = s.split(":")
    return int(h) * 3600 + int(m) * 60 + int(sec)


def classify_fv(short_name):
    s = (short_name or "").strip()
    if re.match(r"^(ICE|ECE|TGV|TGD|THA|RJX)\b", s) or re.match(r"^(82|83|84|90)$", s):
        return "ice"
    return "ic"


def classify_rv(short_name):
    s = (short_name or "").strip()
    if re.match(r"^S\s?\d", s):
        return "sb"
    return "rv"


def active_services(folder, day):
    ymd = day.strftime("%Y%m%d")
    wd = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"][day.weekday()]
    act = set()
    for r in read_csv(folder / "calendar.txt"):
        if r["start_date"] <= ymd <= r["end_date"] and r[wd] == "1":
            act.add(r["service_id"])
    for r in read_csv(folder / "calendar_dates.txt"):
        if r["date"] == ymd:
            if r["exception_type"] == "1":
                act.add(r["service_id"])
            else:
                act.discard(r["service_id"])
    return act


def load_gtfs(folder, classify, day):
    stops = {}
    parent = {}
    for r in read_csv(folder / "stops.txt"):
        stops[r["stop_id"]] = (float(r["stop_lon"]), float(r["stop_lat"]), r["stop_name"])
        parent[r["stop_id"]] = r.get("parent_station") or r["stop_id"]
    routes = {r["route_id"]: (r["route_short_name"], r["agency_id"]) for r in read_csv(folder / "routes.txt")}
    svc = active_services(folder, day)
    trips = {}
    for r in read_csv(folder / "trips.txt"):
        if r["service_id"] in svc:
            name, _ = routes[r["route_id"]]
            trips[r["trip_id"]] = (classify(name), name)
    seqs = defaultdict(list)
    for r in read_csv(folder / "stop_times.txt"):
        if r["trip_id"] in trips:
            t = r["departure_time"] or r["arrival_time"]
            seqs[r["trip_id"]].append((int(r["stop_sequence"]), parent[r["stop_id"]], hms(t) if t else None))
    print(f"GTFS {folder.name}: {len(trips)} trips active on {day}")
    return stops, parent, trips, seqs


# ---------------------------------------------------------------------------
# 3. Graph
# ---------------------------------------------------------------------------

def penalty(w):
    if w["status"] != "active":
        return None
    s = w["service"]
    if s in ("yard", "spur"):
        return 4.0
    if s in ("siding", "crossover"):
        return 1.3
    if w["usage"] in ("industrial", "military", "test"):
        return 3.0
    if w["usage"] == "tourism":
        return 2.0
    return 1.0


def build_segments(ways, split_nodes):
    """Split ways at junction nodes (and station snap nodes) into segments."""
    count = defaultdict(int)
    for w in ways:
        for i, (nid, _, _) in enumerate(w["nodes"]):
            count[nid] += 1 if 0 < i < len(w["nodes"]) - 1 else 2
    segs = []
    for wi, w in enumerate(ways):
        cur = [w["nodes"][0]]
        for nd in w["nodes"][1:]:
            cur.append(nd)
            if count[nd[0]] > 1 or nd[0] in split_nodes or nd is w["nodes"][-1]:
                if len(cur) >= 2:
                    segs.append((wi, cur))
                cur = [nd]
    return segs


def seg_length(coords):
    xy = np.array([proj(lon, lat) for _, lon, lat in coords])
    return float(np.sum(np.hypot(*np.diff(xy, axis=0).T)))


def main():
    ways, osm_stations = load_osm()

    fv = load_gtfs(RAW / "gtfs_fv" / "x", classify_fv, REF_DAY)
    rv = load_gtfs(RAW / "gtfs_rv" / "x", classify_rv, REF_DAY)

    # --- station snapping: candidate nodes on active, non-yard track
    cand = {}
    for w in ways:
        if w["status"] == "active" and w["service"] not in ("yard", "spur"):
            for nid, lon, lat in w["nodes"]:
                cand[nid] = (lon, lat)
    cand_ids = np.array(list(cand.keys()), dtype=np.int64)
    cand_xy = np.array([proj(*cand[i]) for i in cand_ids])
    tree = cKDTree(cand_xy)

    stop_node = {}  # gtfs parent station id -> osm node id
    stop_info = {}
    for feed in (fv, rv):
        stops, parent, trips, seqs = feed
        used = {s for seq in seqs.values() for _, s, _ in seq}
        for sid in used:
            if sid in stop_node or sid not in stops:
                continue
            lon, lat, name = stops[sid]
            d, idx = tree.query(proj(lon, lat))
            if d < 600:
                stop_node[sid] = int(cand_ids[idx])
                stop_info[sid] = (lon, lat, name)
    print(f"snapped {len(stop_node)} stations")

    segs = build_segments(ways, set(stop_node.values()))
    print(f"{len(segs)} segments")

    # --- routing graph over segment endpoints
    node_index = {}

    def ni(nid):
        if nid not in node_index:
            node_index[nid] = len(node_index)
        return node_index[nid]

    rows, cols, wts = [], [], []
    seg_len = np.zeros(len(segs))
    edge_seg = {}
    for si, (wi, coords) in enumerate(segs):
        seg_len[si] = seg_length(coords)
        p = penalty(ways[wi])
        if p is None:
            continue
        a, b = ni(coords[0][0]), ni(coords[-1][0])
        if a == b:
            continue
        wgt = max(seg_len[si], 0.5) * p
        key = (min(a, b), max(a, b))
        if key in edge_seg and edge_seg[key][1] <= wgt:
            continue
        edge_seg[key] = (si, wgt)
    for (a, b), (si, wgt) in edge_seg.items():
        rows += [a, b]
        cols += [b, a]
        wts += [wgt, wgt]
    N = len(node_index)
    G = csr_matrix((wts, (rows, cols)), shape=(N, N))
    print(f"graph: {N} nodes, {len(edge_seg)} edges")

    # --- collect stop pairs with train counts per category
    pair_counts = defaultdict(lambda: defaultdict(float))
    line_names = defaultdict(set)
    station_deps = defaultdict(lambda: defaultdict(int))
    for feed in (fv, rv):
        stops, parent, trips, seqs = feed
        for tid, seq in seqs.items():
            cat, lname = trips[tid]
            seq.sort()
            for (_, s1, t1), (_, s2, _) in zip(seq, seq[1:]):
                if s1 == s2:
                    continue
                if t1 is not None:
                    station_deps[s1][cat] += 1
                if t1 is None or not (WINDOW[0] <= t1 % 86400 < WINDOW[1]):
                    continue
                if s1 not in stop_node or s2 not in stop_node:
                    continue
                key = (s1, s2) if s1 < s2 else (s2, s1)
                pair_counts[key][cat] += 1
                line_names[key].add(lname)
    print(f"{len(pair_counts)} station pairs")

    # --- route pairs
    by_src = defaultdict(list)
    for (s1, s2) in pair_counts:
        a, b = node_index.get(stop_node[s1]), node_index.get(stop_node[s2])
        if a is None or b is None or a == b:
            continue
        by_src[a].append((b, (s1, s2)))

    node_xy = np.zeros((N, 2))
    for si, (wi, coords) in enumerate(segs):
        for c in (coords[0], coords[-1]):
            if c[0] in node_index:
                node_xy[node_index[c[0]]] = proj(c[1], c[2])

    pair_path = {}
    failed = 0
    for k, (a, lst) in enumerate(by_src.items()):
        straight = max(np.hypot(*(node_xy[b] - node_xy[a])) for b, _ in lst)
        limit = straight * 2.5 + 20000
        dist, pred = dijkstra(G, indices=a, limit=limit, return_predecessors=True)
        for b, key in lst:
            st = np.hypot(*(node_xy[b] - node_xy[a]))
            if not np.isfinite(dist[b]) or dist[b] > st * 2.5 + 15000:
                failed += 1
                continue
            path = []
            cur = b
            while cur != a:
                p = pred[cur]
                path.append(edge_seg[(min(p, cur), max(p, cur))][0])
                cur = p
            pair_path[key] = path
        if k % 2000 == 0:
            print(f"  routed sources {k}/{len(by_src)}")
    print(f"routed {len(pair_path)} pairs, failed {failed}")

    # --- rasterise train counts so parallel tracks share the corridor value
    CELL = 15.0
    cats = ["ice", "ic", "rv", "sb"]

    def seg_cells(si, dilate):
        coords = segs[si][1]
        xy = np.array([proj(lon, lat) for _, lon, lat in coords])
        pts = [xy[0:1]]
        for p, q in zip(xy, xy[1:]):
            n = max(1, int(np.hypot(*(q - p)) // (CELL / 2)))
            t = np.linspace(0, 1, n + 1)[1:, None]
            pts.append(p + (q - p) * t)
        pts = np.vstack(pts)
        c = np.floor(pts / CELL).astype(np.int64)
        if dilate:
            c = np.vstack([c + [dx, dy] for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
        return c[:, 0] * 1_000_000 + c[:, 1]

    cell_cache = {}
    keys_acc, w_acc = [], []
    for key, path in pair_path.items():
        cells = np.unique(np.concatenate([cell_cache.setdefault(si, seg_cells(si, True)) for si in path]))
        cnt = pair_counts[key]
        keys_acc.append(cells)
        w_acc.append(np.tile(np.array([cnt.get(c, 0.0) for c in cats]), (len(cells), 1)))
    allk = np.concatenate(keys_acc)
    allw = np.vstack(w_acc)
    uk, inv = np.unique(allk, return_inverse=True)
    totals = np.zeros((len(uk), len(cats)))
    np.add.at(totals, inv, allw)
    print(f"raster cells: {len(uk)}")

    used = set(si for p in pair_path.values() for si in p)
    lines_by_seg = defaultdict(set)
    for key, path in pair_path.items():
        for si in path:
            lines_by_seg[si].update(line_names[key])

    # --- write tracks
    n_out = 0
    with open(OUT / "tracks.geojsonl", "w") as f:
        for si, (wi, coords) in enumerate(segs):
            w = ways[wi]
            if w["service"] and si not in used:
                continue
            props = {
                "st": w["status"],
                "v": w["speed"],
                "u": w["usage"] or "",
                "hs": int(w["hs"]),
                "el": int(w["el"]),
                "ref": w["ref"] or "",
                "name": w["name"] or "",
            }
            if w["status"] == "active":
                c = seg_cells(si, False)
                idx = np.searchsorted(uk, c)
                idx = np.clip(idx, 0, len(uk) - 1)
                ok = uk[idx] == c
                vals = np.where(ok[:, None], totals[idx], 0.0)
                med = np.median(vals, axis=0)
                for ci, cat in enumerate(cats):
                    # per direction, per hour
                    tph = med[ci] / 2 / WINDOW_H
                    if tph >= 0.05:
                        props[cat] = round(float(tph), 2)
                if si in lines_by_seg:
                    ln = sorted(x for x in lines_by_seg[si] if x)
                    props["lines"] = ", ".join(ln[:40])
            geom = {"type": "LineString", "coordinates": [[round(lon, 6), round(lat, 6)] for _, lon, lat in coords]}
            f.write(json.dumps({"type": "Feature", "properties": props, "geometry": geom}, ensure_ascii=False) + "\n")
            n_out += 1
    print(f"wrote {n_out} track features")

    # --- stations (prefer clean OSM station names, e.g. "Hamburg Hbf")
    st_xy = np.array([proj(lon, lat) for lon, lat, _, _ in osm_stations])
    st_tree = cKDTree(st_xy)
    feats = []
    for sid, (lon, lat, name) in stop_info.items():
        best = None
        for d, i in zip(*st_tree.query(proj(lon, lat), k=4, distance_upper_bound=500)):
            if not np.isfinite(d) or i >= len(osm_stations):
                continue
            o = osm_stations[i]
            if not o[2]:
                continue
            score = d + (0 if o[3] == "station" else 150) + (300 if re.search(r"\((tief\w*|Tief\w*|S-Bahn|U-Bahn|Ringbahn|oben|unten)\)", o[2]) else 0)
            if best is None or score < best[0]:
                best = (score, o[2])
        if best:
            name = re.sub(r"\bHauptbahnhof\b", "Hbf", best[1])
        else:
            name = re.sub(r"\bHauptbahnhof\b", "Hbf", name)
            name = re.sub(r",?\s*Bahnhof$", "", name).strip(" ,")
        d = station_deps.get(sid, {})
        if not d:
            continue
        p = {"name": name}
        for c in cats:
            if d.get(c):
                p[c] = d[c]
        p["fv"] = int(bool(d.get("ice") or d.get("ic")))
        p["deps"] = sum(d.values())
        feats.append({"type": "Feature", "properties": p, "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]}})
    with open(OUT / "stations.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False)
    print(f"wrote {len(feats)} stations")

    # --- closures: trace via-stations on the graph
    closures_path = ROOT / "data" / "closures.json"
    if closures_path.exists():
        trace_closures(closures_path, stop_info, stop_node, node_index, G, edge_seg, segs, osm_stations)

    meta = {
        "built": dt.datetime.utcnow().isoformat(timespec="seconds") + "Z",
        "reference_day": REF_DAY.isoformat(),
        "window": "06:00-22:00",
        "feeds": [read_feed_version(RAW / "gtfs_fv" / "x"), read_feed_version(RAW / "gtfs_rv" / "x")],
    }
    (OUT / "meta.json").write_text(json.dumps(meta, indent=1))


def read_feed_version(folder):
    for r in read_csv(folder / "feed_info.txt"):
        return r.get("feed_version")


ABBR = {"hbf": "hbf", "bf": "bahnhof", "fernbf": "fernbahnhof", "pbf": "personenbahnhof", "str": "strasse"}


def norm(s):
    s = s.lower().replace("ß", "ss")
    s = re.sub(r"[()/,.\-]", " ", s)
    s = re.sub(r"\bhauptbahnhof\b", "hbf", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"( bahnhof| bf)$", "", s)
    return s


def tokens(s):
    return [ABBR.get(t, t) for t in norm(s).split(" ") if t]


def trace_closures(path, stop_info, stop_node, node_index, G, edge_seg, segs, osm_stations):
    closures = json.loads(path.read_text())
    # name index: GTFS stations first, then OSM station nodes
    name_idx = {}
    for sid, (lon, lat, name) in stop_info.items():
        name_idx.setdefault(norm(name), (lon, lat))
    for lon, lat, name, _ in osm_stations:
        if name:
            name_idx.setdefault(norm(name), (lon, lat))
    names = list(name_idx.keys())

    # nearest graph node lookup for arbitrary coordinates
    gnodes = {}
    for wi, coords in segs:
        for c in (coords[0], coords[-1]):
            if c[0] in node_index:
                gnodes[node_index[c[0]]] = proj(c[1], c[2])
    gidx = np.array(list(gnodes.keys()))
    gtree = cKDTree(np.array([gnodes[i] for i in gidx]))

    tok_idx = [(k, tokens(k)) for k in names]

    def locate(name):
        n = norm(name)
        if n in name_idx:
            return name_idx[n], n
        q = tokens(name)
        # try full name, then without parenthesised qualifier, then dropping trailing words
        tries = [q, tokens(re.sub(r"\(.*?\)", " ", name))]
        tries += [q[:i] for i in range(len(q) - 1, 0, -1)]
        for qq in tries:
            hit = match_tokens(qq)
            if hit:
                return name_idx[hit], hit
        return None, None

    def match_tokens(q):
        if not q:
            return None
        best = None
        for k, kt in tok_idx:
            # every query token must be a prefix of a distinct candidate token
            used, ok = set(), True
            for qt in q:
                j = next((j for j, t in enumerate(kt) if j not in used and t.startswith(qt)), None)
                if j is None:
                    ok = False
                    break
                used.add(j)
            if ok:
                score = len(kt) - len(q) - (1 if "hbf" in kt and "hbf" not in q else 0)
                if best is None or score < best[0]:
                    best = (score, k)
        return best[1] if best else None

    feats = []
    for c in closures:
        pts = []
        missing = []
        resolved = []
        for s in c.get("via", []):
            loc, hit = locate(s)
            if loc is None:
                missing.append(s)
            else:
                pts.append(loc)
                if hit != norm(s):
                    resolved.append(f"{s}->{hit}")
        lines = []
        for p, q in zip(pts, pts[1:]):
            _, ia = gtree.query(proj(*p))
            _, ib = gtree.query(proj(*q))
            a, b = int(gidx[ia]), int(gidx[ib])
            if a == b:
                continue
            dist, pred = dijkstra(G, indices=a, return_predecessors=True, limit=600000)
            if not np.isfinite(dist[b]):
                lines.append([list(p), list(q)])
                continue
            cur = b
            line = []
            while cur != a:
                pr = pred[cur]
                si = edge_seg[(min(pr, cur), max(pr, cur))][0]
                cc = [[round(lon, 5), round(lat, 5)] for _, lon, lat in segs[si][1]]
                if node_index[segs[si][1][0][0]] == cur:
                    cc = cc[::-1]
                # cc now runs pr -> cur; we walk backwards so prepend
                line = cc + line[1:] if line else cc
                cur = pr
            lines.append(line)
            leg = np.sum(np.hypot(*np.diff(np.array([proj(*q2) for q2 in line]), axis=0).T)) / 1000
            legc = np.hypot(*(np.array(proj(*q)) - np.array(proj(*p)))) / 1000
            if leg > legc * 1.6 + 3:
                print(f"    leg {p} -> {q}: {leg:.0f} km vs {legc:.0f} km direct")
        km = sum(np.sum(np.hypot(*np.diff(np.array([proj(*q) for q in l]), axis=0).T)) for l in lines if len(l) > 1) / 1000
        crow = sum(np.hypot(*(np.array(proj(*q)) - np.array(proj(*p)))) for p, q in zip(pts, pts[1:])) / 1000
        flag = "  <-- CHECK" if missing or (crow > 0 and km > crow * 1.6 + 5) else ""
        print(f"  {c['id']}: {km:.0f} km routed / {crow:.0f} km direct{flag}" + (f" fuzzy={resolved}" if resolved else "") + (f" MISSING={missing}" if missing else ""))
        # simplify geometry for the web
        from shapely.geometry import LineString
        lines = [[[round(x, 5), round(y, 5)] for x, y in LineString(l).simplify(0.0002).coords] if len(l) > 1 else l for l in lines]
        props = {k: v for k, v in c.items() if k not in ("via",)}
        props["via"] = " – ".join(c.get("via", []))
        props["sources"] = json.dumps(c.get("sources", []))
        props["db_lines"] = ", ".join(str(x) for x in c.get("db_lines", []))
        feats.append({"type": "Feature", "properties": props, "geometry": {"type": "MultiLineString", "coordinates": lines}})
    with open(OUT / "closures.geojson", "w") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False)
    print(f"wrote {len(feats)} closures")


if __name__ == "__main__":
    main()
