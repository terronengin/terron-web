/**
 * Poligon hover: feature-state yalnızca fill / line paint alanlarında (fill-color, fill-opacity, line-*).
 * Symbol layer layout ve çoğu layout alanında feature-state desteklenmez — MapPropertyLayers’ta symbol’de kullanılmaz.
 */

export function fillPaintRegionView(selectedPolyId: string | null) {
  return {
    "fill-color": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      "rgba(245,215,110,0.16)",
      ["boolean", ["feature-state", "hover"], false],
      "rgba(245,215,110,0.11)",
      [
        "match",
        ["get", "region"],
        "Marmara",
        "rgba(220,188,114,0.05)",
        "Ege",
        "rgba(220,188,114,0.05)",
        "Akdeniz",
        "rgba(220,188,114,0.05)",
        "İç Anadolu",
        "rgba(220,188,114,0.05)",
        "Karadeniz",
        "rgba(220,188,114,0.05)",
        "Doğu Anadolu",
        "rgba(220,188,114,0.05)",
        "Güneydoğu Anadolu",
        "rgba(220,188,114,0.05)",
        "Diğer",
        "rgba(220,188,114,0.05)",
        "rgba(245,215,110,0.06)",
      ],
    ],
    "fill-opacity": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      0.26,
      ["boolean", ["feature-state", "hover"], false],
      0.18,
      0.12,
    ],
  } as Record<string, unknown>;
}

export function fillPaintDefault(selectedPolyId: string | null) {
  return {
    "fill-color": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      "rgba(245,215,110,0.12)",
      ["boolean", ["feature-state", "hover"], false],
      "rgba(245,215,110,0.08)",
      "rgba(245,215,110,0.025)",
    ],
    "fill-opacity": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      0.22,
      ["boolean", ["feature-state", "hover"], false],
      0.14,
      0.08,
    ],
  } as Record<string, unknown>;
}

export function lineGlowPaint(selectedPolyId: string | null) {
  return {
    "line-color": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      "rgba(245,215,110,0.45)",
      ["boolean", ["feature-state", "hover"], false],
      "rgba(245,215,110,0.3)",
      "rgba(201,162,39,0)",
    ],
    // Rev.03/01: kalın altın parıltı dikkat dağıtıyordu; yalnızca seçili/üzerine gelinen sınırda ince bir hale kalır.
    "line-width": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      2.6,
      ["boolean", ["feature-state", "hover"], false],
      1.8,
      0,
    ],
    "line-blur": 0.8,
    "line-opacity": 1,
  } as Record<string, unknown>;
}

export function lineOutPaint(selectedPolyId: string | null) {
  return {
    "line-color": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      "rgba(255,240,180,0.92)",
      ["boolean", ["feature-state", "hover"], false],
      "rgba(245,215,110,0.85)",
      "rgba(220,188,114,0.5)",
    ],
    "line-width": [
      "case",
      ["==", ["get", "id"], selectedPolyId ?? ""],
      1.8,
      ["boolean", ["feature-state", "hover"], false],
      1.6,
      0.9,
    ],
    "line-opacity": 1,
  } as Record<string, unknown>;
}
