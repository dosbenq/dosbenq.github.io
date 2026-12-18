// Lowbridge web demo: map step.
// Data lives on Cloudflare R2. DATA_BASE is the public test address for now;
// switch it to the custom domain when there is one (nothing else changes).
const DATA_BASE = "https://pub-beb60f9e073c4c5d991bb0788acb0a90.r2.dev";
const ASSETS = "https://protomaps.github.io/basemaps-assets";

const statusEl = document.getElementById("status");
function showStatus(msg) { statusEl.textContent = msg; statusEl.hidden = !msg; }

document.getElementById("note-close").addEventListener("click", () => {
  document.getElementById("note").hidden = true;
});

const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
const flavor = dark ? "dark" : "light";

async function loadManifest() {
  const res = await fetch(DATA_BASE + "/world.json", { cache: "no-cache" });
  if (!res.ok) throw new Error("manifest " + res.status);
  return res.json();
}

function buildStyle(tilesUrl) {
  return {
    version: 8,
    glyphs: ASSETS + "/fonts/{fontstack}/{range}.pbf",
    sprite: ASSETS + "/sprites/v4/" + flavor,
    sources: {
      protomaps: {
        type: "vector",
        url: "pmtiles://" + tilesUrl,
        attribution:
          '<a href="https://protomaps.com">Protomaps</a> © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    },
    layers: basemaps.layers("protomaps", basemaps.namedFlavor(flavor), { lang: "en" }),
  };
}

async function start() {
  const protocol = new pmtiles.Protocol();
  maplibregl.addProtocol("pmtiles", protocol.tile);

  let manifest;
  try {
    manifest = await loadManifest();
  } catch (e) {
    showStatus("Could not reach the map data server (" + e.message + "). Try again in a minute.");
    console.error(e);
    return;
  }
  const us = manifest.basemaps.find((b) => b.id === "us");
  const tilesUrl = DATA_BASE + "/" + us.file;

  const map = new maplibregl.Map({
    container: "map",
    style: buildStyle(tilesUrl),
    center: [-78.9, 35.99], // Durham, NC
    zoom: 10,
    maxZoom: 18,
    hash: true,
    attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
  map.addControl(
    new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }),
    "bottom-right"
  );

  map.on("error", (ev) => {
    const m = (ev && ev.error && ev.error.message) || "";
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) {
      showStatus("Map tiles are not loading. The data server may be busy or blocking this page.");
    }
    console.warn("map error", ev.error);
  });
  map.on("idle", () => showStatus(""));

  window.lowbridge = { map, manifest, DATA_BASE };
}

start();
