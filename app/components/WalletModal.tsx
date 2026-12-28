"use client";

import React from "react";
import { formatTRY } from "../../lib/wallet";
import { useI18n } from "@/lib/i18n/I18nProvider";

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
  const { t } = useI18n();

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "70px 14px 14px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 380,
          borderRadius: 18,
          background: "rgba(9,14,26,0.98)",
          border: "1px solid rgba(255,255,255,0.1)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
          padding: 16,
          maxHeight: "80vh",
          overflowY: "auto",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontSize: 11, opacity: 0.5, fontWeight: 700, letterSpacing: 0.3 }}>
            {t("profile.walletBalance")}
          </div>
          <button
            onClick={onClose}
            style={{
              width: 26,
              height: 26,
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.12)",
              background: "rgba(255,255,255,0.06)",
              color: "white",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            ✕
          </button>
        </div>
        <div style={{ fontSize: 26, fontWeight: 800, marginBottom: 14, color: "#F5D76E" }}>
          {balance != null ? `₺${formatTRY(balance)}` : "—"}
        </div>

        <div
          style={{
            borderRadius: 12,
            border: "1px solid rgba(245,215,110,0.3)",
            background: "rgba(245,215,110,0.06)",
            padding: 12,
            fontSize: 12.5,
            lineHeight: 1.55,
          }}
        >
          <div style={{ fontWeight: 800, marginBottom: 6 }}>Para yatırma ve çekme geçici olarak kapalı</div>
          <div style={{ opacity: 0.8 }}>
            Bakiye yükleme şu an yalnızca banka havalesi ve admin onayıyla yapılıyor. Havale bilgileri ve
            para çekme talepleri için lütfen destek ekibiyle iletişime geçin. Havale açıklamasına hesabınızın
            e-posta adresini yazmayı unutmayın.
          </div>
        </div>

        <p style={{ margin: "14px 0 0", fontSize: 10.5, opacity: 0.45, lineHeight: 1.5 }}>{t("profile.walletDisclaimer")}</p>
      </div>
    </div>
  );
}
