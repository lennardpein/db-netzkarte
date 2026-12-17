# DB Netzkarte

Interactive map of the German rail network: **https://db.lpein.com**

- **Max speed** per line section, colour-coded (OpenStreetMap `maxspeed`)
- **ICE / long-distance frequency**: line width = trains per hour and direction (06:00–22:00)
- **Regional (RE/RB) and S-Bahn frequency**, same encoding
- **Construction & closures**: Generalsanierung corridors 2024–2036 plus other major closures, with a month slider
- Stations, lines under construction, popups with line numbers, speeds and the lines that use each section

## Data sources

| What | Source | Licence |
|---|---|---|
| Track geometry, speeds, electrification, line numbers | [OpenStreetMap](https://www.openstreetmap.org/copyright) via [Geofabrik](https://download.geofabrik.de/europe/germany.html) | ODbL |
| Timetables (long-distance + regional) | [gtfs.de](https://gtfs.de) / DELFI e.V. | CC BY 4.0 |
| Closures | Curated from DB InfraGO / Deutsche Bahn publications. See `sources` in [`data/closures.json`](data/closures.json) | – |
| Basemap | [OpenFreeMap](https://openfreemap.org) | – |

## How the frequencies are computed

1. All `railway=rail` ways in Germany are turned into a routing graph.
2. Each GTFS station is snapped to the nearest track (≤ 600 m).
3. For a normal weekday, every train run is split into stop-to-stop hops. Each hop is routed along the track graph (shortest path, with sidings and yards penalised).
4. Trains are counted on a 15 m raster, so that parallel tracks of the same line share the corridor total. The result is divided by 2 directions and 16 hours.

Limitations: where two lines run in parallel, the router picks the shorter one. Freight and empty runs are not included.

## Updating

- **Closures**: edit [`data/closures.json`](data/closures.json) and push. The workflow rebuilds the data (~10 min).
- **Timetable / OSM**: refreshed automatically every Monday by GitHub Actions, or run *Actions → Build & deploy → Run workflow*.
- **Locally**:

  ```sh
  brew install osmium-tool tippecanoe
  python3.11 -m venv pipeline/.venv && pipeline/.venv/bin/pip install -r pipeline/requirements.txt
  pipeline/make.sh                 # downloads ~5 GB OSM + GTFS, builds site/data
  npx http-server site -p 8765     # needs a server with HTTP range support
  ```

The site itself is static (`site/`): MapLibre GL + PMTiles, no backend.
