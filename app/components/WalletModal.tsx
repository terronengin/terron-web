"use client";

import React from "react";
import { formatTRY } from "../../lib/wallet";

/**
 * FAZ 1 ACİL DURDURMA: Bu pencere eskiden ödemesiz "Para Yatır" ve IBAN'a çekim talebi
 * formları içeriyordu. İkisi de güvenli değildi; gerçek ödeme altyapısı ve sunucu tarafı
 * para işlemleri (Faz 2-3) gelene kadar yalnızca bakiye ve bilgilendirme gösterilir.
 * Eski hali git geçmişindedir.
 */
export function WalletModal({
  open,
  onClose,
  balance,
}: {
  open: boolean;
  onClose: () => void;
  balance: number | null;
  /** Faz 1'de kullanılmıyor; çağıran bileşenler bozulmasın diye duruyor. */
  onBalanceChange?: (v: number) => void;
}) {
  if (!open) return null;

  const steps = [
    "Destek ekibinden Terron hesap bilgilerini isteyin.",
    "Havaleyi yaparken açıklamaya hesabınızın e-posta adresini yazın.",
    "Ödeme kontrol edilip onaylanınca bakiyenize eklenir.",
  ];

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        background: "rgba(0,0,0,0.5)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "70px 14px 14px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="t-fade-up"
        style={{
          width: "100%",
          maxWidth: 400,
          borderRadius: 22,
          background: "var(--t-surface)",
          border: "1px solid var(--t-line-2)",
          boxShadow: "var(--t-shadow)",
          color: "var(--t-text)",
          padding: 20,
          maxHeight: "80vh",
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ fontSize: 11.5, color: "var(--t-text-3)", fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase" }}>
            Kullanılabilir bakiye
          </div>
          <button
            onClick={onClose}
            aria-label="Kapat"
            style={{
              width: 30,
              height: 30,
              borderRadius: 10,
              border: "1px solid var(--t-line-2)",
              background: "var(--t-surface-2)",
              color: "var(--t-text)",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            ✕
          </button>
        </div>
        <div className="t-num" style={{ fontSize: 32, fontWeight: 700, letterSpacing: -0.8, margin: "6px 0 16px" }}>
          {balance != null ? `₺${formatTRY(balance)}` : "—"}
        </div>

        <div style={{ borderRadius: 16, border: "1px solid var(--t-line)", background: "var(--t-surface-2)", padding: 14 }}>
          <div style={{ fontWeight: 650, fontSize: 14 }}>Bakiye yükleme: banka havalesi</div>
          <div style={{ fontSize: 12.5, color: "var(--t-text-2)", marginTop: 4, lineHeight: 1.5 }}>
            Kartla ödeme henüz yok. Bakiye, havaleniz kontrol edildikten sonra yüklenir.
          </div>
          <ol style={{ margin: "12px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 10 }}>
            {steps.map((s, i) => (
              <li key={i} style={{ display: "flex", gap: 10, fontSize: 13, lineHeight: 1.45 }}>
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 7,
                    flexShrink: 0,
                    background: "var(--t-accent-soft)",
                    color: "var(--t-accent)",
                    display: "grid",
                    placeItems: "center",
                    fontWeight: 700,
                    fontSize: 12,
                  }}
                >
                  {i + 1}
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </div>

        <div style={{ fontSize: 12.5, color: "var(--t-text-2)", marginTop: 14, lineHeight: 1.5 }}>
          <strong style={{ color: "var(--t-text)" }}>Para çekme:</strong> Destek ekibine talep iletin; adınıza kayıtlı banka hesabına gönderilir.
        </div>
      </div>
    </div>
  );
}
