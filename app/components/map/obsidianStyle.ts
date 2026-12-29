import type { Map as MapboxMap } from "mapbox-gl";

/**
 * "Obsidyen" — Terron'un kendi harita görünümü (Mapbox dark-v11 altlığı üzerine).
 * Uzaktan: simsiyah, sade, dağ kabartmalı bir dünya. Yaklaştıkça gerçek harita açılır:
 * şehir/semt adları, yol ağı, parklar, cami / okul / hastane gibi yerler ve 3B binalar.
 * Hiçbir ayrıntı gizlenmez, yalnızca siyah + şampanya altını paletine boyanır.
 */
const DEM_SOURCE = "terron-dem";
const HILLSHADE_LAYER = "terron-hillshade";
const BUILDINGS_3D = "terron-3d-buildings";

function safe(fn: () => void) {
  try {
    fn();
  } catch {
    /* katman bu özelliği desteklemiyor ya da stil henüz hazır değil */
  }
}

/** Yol çizgisi rengi: otoyol/ana yol altın tonlu, diğerleri gümüş-gri. */
function roadColor(id: string): string | null {
  if (/case|casing|outline|-bg/.test(id)) return "#000000";
  if (/motorway|trunk/.test(id)) return "rgba(220,188,114,0.55)";
  if (/primary/.test(id)) return "rgba(220,188,114,0.32)";
  if (/secondary|tertiary/.test(id)) return "rgba(255,255,255,0.24)";
  if (/street|minor|service|path|pedestrian|steps|track/.test(id)) return "rgba(255,255,255,0.14)";
  return "rgba(255,255,255,0.14)";
}

export function applyObsidianStyle(m: MapboxMap) {
  const style = m.getStyle();
  if (!style?.layers) return;
  let firstSymbol: string | undefined;
  let buildingLayer: string | undefined;

  for (const layer of style.layers) {
    const id = layer.id;
    // Kendi katmanlarımıza dokunma.
    if (/^(prov|dist|count|focus|selected|parcel|terron)-/.test(id)) continue;
    if (layer.type === "symbol" && !firstSymbol) firstSymbol = id;

    switch (layer.type) {
      case "background":
        safe(() => m.setPaintProperty(id, "background-color", ["interpolate", ["linear"], ["zoom"], 1, "#1b1a18", 5, "#121211", 9, "#0a0a0b"]));
        break;

      case "fill":
        if (/water/.test(id)) {
          // Deniz: kara ile ayırt edilsin diye çok hafif lacivert-siyah.
          safe(() => m.setPaintProperty(id, "fill-color", "#010205"));
        } else if (/building/.test(id)) {
          buildingLayer = buildingLayer ?? id;
          // 2B bina tabanı: düşük yakınlıkta ince doku, 3B katman üstüne gelir.
          safe(() => m.setPaintProperty(id, "fill-color", "#17171a"));
          safe(() => m.setPaintProperty(id, "fill-opacity", ["interpolate", ["linear"], ["zoom"], 13, 0, 14.5, 1]));
        } else if (/park|national|wood|grass|scrub|cemetery|pitch|golf/.test(id)) {
          safe(() => m.setPaintProperty(id, "fill-color", "#0c1410"));
          safe(() => m.setPaintProperty(id, "fill-opacity", 0.9));
        } else if (/landuse|landcover|sand|glacier|crop/.test(id)) {
          safe(() => m.setPaintProperty(id, "fill-color", "#101012"));
          safe(() => m.setPaintProperty(id, "fill-opacity", 0.7));
        } else if (/aeroway|airport/.test(id)) {
          safe(() => m.setPaintProperty(id, "fill-color", "#121214"));
        } else if (/land/.test(id)) {
          // Uzaktan (küre) kara denizden belirgin açık olsun; yaklaştıkça koyulaşır.
          safe(() => m.setPaintProperty(id, "fill-color", ["interpolate", ["linear"], ["zoom"], 1, "#1b1a18", 5, "#121211", 9, "#0b0b0c"]));
        }
        break;

      case "line":
        if (/admin-0.*bg|admin-1.*bg|disputed/.test(id)) {
          safe(() => m.setLayoutProperty(id, "visibility", "none"));
        } else if (/admin-0/.test(id)) {
          safe(() => m.setPaintProperty(id, "line-color", ["interpolate", ["linear"], ["zoom"], 1, "rgba(220,188,114,0.42)", 6, "rgba(255,255,255,0.2)"]));
        } else if (/admin-1/.test(id)) {
          safe(() => m.setPaintProperty(id, "line-color", "rgba(255,255,255,0.08)"));
        } else if (/water/.test(id)) {
          safe(() => m.setPaintProperty(id, "line-color", "#06090f"));
        } else if (/road|bridge|tunnel|street|path|aeroway/.test(id)) {
          const c = roadColor(id);
          if (c) safe(() => m.setPaintProperty(id, "line-color", c));
        } else if (/rail|transit/.test(id)) {
          safe(() => m.setPaintProperty(id, "line-color", "rgba(255,255,255,0.1)"));
        }
        break;

      case "symbol": {
        const country = /country-label/.test(id);
        const water = /water|marine|sea|ocean/.test(id);
        const settlementMajor = /settlement-major|settlement-label|place-city/.test(id);
        const settlement = /settlement|place/.test(id);
        const poi = /poi/.test(id);
        const road = /road|street/.test(id);

        let text = "rgba(236,233,226,0.62)";
        if (country) text = "rgba(236,233,226,0.72)";
        else if (water) text = "rgba(130,150,185,0.42)";
        else if (settlementMajor) text = "rgba(246,243,236,0.92)";
        else if (settlement) text = "rgba(236,233,226,0.72)";
        else if (poi) text = "rgba(220,188,114,0.9)";
        else if (road) text = "rgba(236,233,226,0.5)";

        safe(() => m.setPaintProperty(id, "text-color", text));
        safe(() => m.setPaintProperty(id, "text-halo-color", "rgba(0,0,0,0.95)"));
        safe(() => m.setPaintProperty(id, "text-halo-width", 1.2));
        safe(() => m.setPaintProperty(id, "icon-opacity", poi ? 0.85 : 0.6));

        // Türkiye'de yerel (Türkçe) adlar: "Blue Mosque" değil "Sultan Ahmet Camii".
        if (!country && !water) {
          safe(() => m.setLayoutProperty(id, "text-field", [
            "case",
            ["all", ["has", "iso_3166_1"], ["!=", ["get", "iso_3166_1"], "TR"]],
            ["coalesce", ["get", "name_en"], ["get", "name"]],
            ["coalesce", ["get", "name"], ["get", "name_en"]],
          ]));
        }
        if (country) {
          safe(() => m.setLayoutProperty(id, "text-transform", "uppercase"));
          safe(() => m.setLayoutProperty(id, "text-letter-spacing", 0.22));
        }
        break;
      }
    }
  }

  // Dağ kabartması: siyah üzerine sıcak, çok hafif ışık — "kabartma baskı" hissi.
  safe(() => {
    if (!m.getSource(DEM_SOURCE)) {
      m.addSource(DEM_SOURCE, { type: "raster-dem", url: "mapbox://mapbox.mapbox-terrain-dem-v1", tileSize: 512, maxzoom: 12 });
    }
    if (!m.getLayer(HILLSHADE_LAYER)) {
      m.addLayer(
        {
          id: HILLSHADE_LAYER,
          type: "hillshade",
          source: DEM_SOURCE,
          maxzoom: 15,
          paint: {
            "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 12, 0.35],
            "hillshade-shadow-color": "#000000",
            "hillshade-highlight-color": "rgba(255,244,220,0.18)",
            "hillshade-accent-color": "#000000",
            "hillshade-illumination-direction": 315,
          },
        } as never,
        firstSymbol
      );
    }
  });

  // 3B binalar: 15. yakınlıktan itibaren yükselir; yükseklik arttıkça hafif altın ışık alır.
  safe(() => {
    if (m.getLayer(BUILDINGS_3D) || !m.getSource("composite")) return;
    m.addLayer(
      {
        id: BUILDINGS_3D,
        type: "fill-extrusion",
        source: "composite",
        "source-layer": "building",
        filter: ["==", ["get", "extrude"], "true"],
        minzoom: 14,
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["get", "height"],
            0,
            "#18171a",
            30,
            "#211f1d",
            120,
            "#2e2820",
          ],
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14, 0, 15.2, ["get", "height"]],
          "fill-extrusion-base": ["interpolate", ["linear"], ["zoom"], 14, 0, 15.2, ["get", "min_height"]],
          "fill-extrusion-opacity": 0.92,
          "fill-extrusion-vertical-gradient": true,
        },
      } as never,
      firstSymbol
    );
    if (buildingLayer) safe(() => m.setPaintProperty(buildingLayer!, "fill-opacity", ["interpolate", ["linear"], ["zoom"], 13, 0, 14.5, 0.9]));
  });

  // Gece aydınlatması hissi: 3B binalara üstten sıcak bir ışık.
  safe(() => m.setLight({ anchor: "viewport", color: "#fff1dc", intensity: 0.5, position: [1.3, 200, 35] } as never));
}
