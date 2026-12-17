#!/usr/bin/env bash
# Rebuild all map data: download sources -> build.py -> tippecanoe -> site/data
# Usage: pipeline/make.sh [--no-download] [REFERENCE_DAY YYYY-MM-DD]
set -euo pipefail
cd "$(dirname "$0")/.."

DOWNLOAD=1
if [[ "${1:-}" == "--no-download" ]]; then DOWNLOAD=0; shift; fi
REF_DAY="${1:-}"
PY="${PYTHON:-pipeline/.venv/bin/python}"

mkdir -p raw/osm raw/gtfs_fv raw/gtfs_rv build site/data

if [[ $DOWNLOAD == 1 ]]; then
  echo "== downloading GTFS (gtfs.de)"
  curl -fsSL -o raw/gtfs_fv/fv.zip https://download.gtfs.de/germany/fv_free/latest.zip
  curl -fsSL -o raw/gtfs_rv/rv.zip https://download.gtfs.de/germany/rv_free/latest.zip
  echo "== downloading OSM Germany extract (Geofabrik, ~5 GB)"
  curl -fsSL -o raw/osm/germany.osm.pbf https://download.geofabrik.de/europe/germany-latest.osm.pbf
fi

rm -rf raw/gtfs_fv/x raw/gtfs_rv/x
unzip -oq raw/gtfs_fv/fv.zip -d raw/gtfs_fv/x
unzip -oq raw/gtfs_rv/rv.zip -d raw/gtfs_rv/x

if [[ $DOWNLOAD == 1 || ! -f raw/osm/rail.osm.pbf ]]; then
  echo "== filtering rail features"
  osmium tags-filter raw/osm/germany.osm.pbf \
    w/railway=rail,construction n/railway=station,halt \
    -o raw/osm/rail.osm.pbf --overwrite
fi

if [[ -z "$REF_DAY" ]]; then
  # next Wednesday at least 2 days ahead – a normal weekday inside the feed window
  REF_DAY=$("$PY" -I -c "import datetime as d; t=d.date.today()+d.timedelta(days=2); print(t+d.timedelta(days=(2-t.weekday())%7))")
fi
echo "== building (reference day $REF_DAY)"
"$PY" -I pipeline/build.py "$REF_DAY"

echo "== tiling"
tippecanoe -q -f -r1 -o site/data/network.pmtiles -n "DB Netzkarte" \
  -A "© OpenStreetMap contributors, DELFI e.V./gtfs.de" \
  -Z4 -z13 --simplification=6 --no-tile-size-limit \
  -L tracks:build/tracks.geojsonl -L stations:build/stations.geojson \
  -j '{"tracks":["any",[">=","$zoom",9],["==","u","main"],["has","ice"],["has","ic"],["has","rv"],["has","sb"],["==","hs",1]],"stations":["any",[">=","$zoom",9],["==","fv",1],[">=","deps",150]]}'

cp build/meta.json site/data/meta.json
[[ -f build/closures.geojson ]] && cp build/closures.geojson site/data/closures.geojson
ls -la site/data
