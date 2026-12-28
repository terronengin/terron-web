"use client";

export type MapOverlayPanelProps = {
  title: string;
  breadcrumb: string;
  subtitle: string;
  showBack: boolean;
  onBack: () => void;
};

/** Haritanın üst ortasındaki "neredesiniz" kutusu: başlık, konum yolu, kısa özet ve geri düğmesi. */
export function MapOverlayPanel({ title, breadcrumb, subtitle, showBack, onBack }: MapOverlayPanelProps) {
  return (
    <div
      className="t-map-where"
      style={{
        position: "absolute",
        top: 12,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 5,
        display: "flex",
        alignItems: "center",
        gap: 10,
        maxWidth: "min(92vw, 360px)",
        padding: showBack ? "8px 14px 8px 8px" : "9px 16px",
        borderRadius: 16,
        background: "color-mix(in srgb, var(--t-surface) 86%, transparent)",
        border: "1px solid var(--t-line-2)",
        backdropFilter: "blur(14px) saturate(1.2)",
        WebkitBackdropFilter: "blur(14px) saturate(1.2)",
        color: "var(--t-text)",
        boxShadow: "var(--t-shadow)",
      }}
    >
      {showBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="Geri"
          className="t-press"
          style={{
            flexShrink: 0,
            width: 34,
            height: 34,
            padding: 0,
            display: "grid",
            placeItems: "center",
            borderRadius: 11,
            background: "var(--t-surface-2)",
            border: "1px solid var(--t-line-2)",
            color: "inherit",
            cursor: "pointer",
            fontSize: 16,
            lineHeight: 1,
          }}
        >
          ←
        </button>
      )}

      <div style={{ display: "grid", gap: 1, minWidth: 0, lineHeight: 1.25 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 15, fontWeight: 650, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</span>
          <span
            style={{ fontSize: 11.5, color: "var(--t-text-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
            title={breadcrumb}
          >
            {breadcrumb}
          </span>
        </div>
        <div className="t-num" style={{ fontSize: 12.5, color: "var(--t-text-2)" }}>
          {subtitle}
        </div>
      </div>
    </div>
  );
}
