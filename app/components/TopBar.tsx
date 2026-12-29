"use client";

import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { ensureAndLoadWallet, formatTRY, WALLET_CHANGED_EVENT } from "../../lib/wallet";
import { useI18n } from "@/lib/i18n/I18nProvider";
import { WalletModal } from "./WalletModal";
import { TerronLogo } from "./ui/brand";
import { ThemeToggle } from "@/lib/ui/theme";
import { DEMO_EVENT, demoStart, useDemoMode } from "@/lib/demo";

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [walletOpen, setWalletOpen] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const demoOn = useDemoMode();
  const [demoBal, setDemoBal] = useState<number | null>(null);
  useEffect(() => {
    if (!demoOn || !signedIn) return;
    const load = () =>
      demoStart()
        .then((d) => setDemoBal(Number(d.balance)))
        .catch(() => setDemoBal(null));
    load();
    window.addEventListener(DEMO_EVENT, load);
    return () => window.removeEventListener(DEMO_EVENT, load);
  }, [demoOn, signedIn, pathname]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      setSignedIn(Boolean(u));
      setDisplayName(
        (u?.user_metadata?.full_name as string) ||
          (u?.user_metadata?.name as string) ||
          (u?.email ? u.email.split("@")[0] : "")
      );
      setAvatarUrl((u?.user_metadata?.avatar_url as string) || (u?.user_metadata?.picture as string) || "");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      setSignedIn(Boolean(u));
      setDisplayName(
        (u?.user_metadata?.full_name as string) ||
          (u?.user_metadata?.name as string) ||
          (u?.email ? u.email.split("@")[0] : "")
      );
      setAvatarUrl((u?.user_metadata?.avatar_url as string) || (u?.user_metadata?.picture as string) || "");
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let alive = true;
    ensureAndLoadWallet().then((v) => {
      if (alive) setWalletBalance(v);
    });
    const refresh = () => {
      ensureAndLoadWallet().then((v) => {
        if (alive) setWalletBalance(v);
      });
    };
    const timer = setInterval(refresh, 20000);
    window.addEventListener(WALLET_CHANGED_EVENT, refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener(WALLET_CHANGED_EVENT, refresh);
    };
    // Sekme değişiminde de tazele — bir işlem sonrası başka tab'a geçildiğinde bakiye güncel görünsün.
  }, [pathname]);

  return (
    <div
      style={{
        position: "relative",
        zIndex: 30,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "calc(9px + env(safe-area-inset-top, 0px)) 14px 9px",
        background: "color-mix(in srgb, var(--t-bg) 92%, transparent)",
        borderBottom: "1px solid var(--t-line)",
        backdropFilter: "blur(12px)",
      }}
    >
      <button
        onClick={() => router.push("/dashboard")}
        aria-label="Terron ana sayfa"
        style={{ all: "unset", cursor: "pointer", flexShrink: 0, display: "flex" }}
      >
        <TerronLogo size={20} wordSize={19} />
      </button>

      {demoOn && signedIn ? (
        <button
          onClick={() => router.push("/demo")}
          title="Demo modundasınız. Bakiye sanaldır; çekilemez ve gerçek hesaba aktarılamaz."
          style={{
            fontSize: 11.5,
            fontWeight: 800,
            letterSpacing: 0.4,
            color: "#fff",
            background: "#b4382f",
            padding: "5px 10px",
            borderRadius: 999,
            border: "none",
            cursor: "pointer",
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          DEMO • Gerçek para değil
        </button>
      ) : null}

      <div style={{ flex: 1 }} />

      <ThemeToggle />

      {signedIn === false ? (
        <button
          onClick={() => router.push("/login")}
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: "var(--t-accent-ink)",
            padding: "7px 14px",
            borderRadius: 10,
            background: "var(--t-accent)",
            border: "none",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          Giriş yap
        </button>
      ) : (
      <>

      <button
        onClick={() => (demoOn ? router.push("/demo") : setWalletOpen(true))}
        style={{
          fontSize: 12.5,
          fontWeight: 700,
          color: "var(--t-text)",
          padding: "6px 12px",
          borderRadius: 10,
          background: "var(--t-surface)",
          border: "1px solid var(--t-line-2)",
          whiteSpace: "nowrap",
          flexShrink: 0,
          fontVariantNumeric: "tabular-nums",
          cursor: "pointer",
        }}
        title={t("topbar.walletTooltip")}
      >
        {demoOn ? (demoBal != null ? `Sanal ₺${formatTRY(demoBal)}` : "Sanal —") : walletBalance != null ? `₺${formatTRY(walletBalance)}` : "—"}
      </button>

      <WalletModal
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        balance={walletBalance}
        onBalanceChange={setWalletBalance}
      />

      <button
        onClick={() => router.push("/profile")}
        style={{
          width: 30,
          height: 30,
          borderRadius: 9,
          overflow: "hidden",
          background: "var(--t-surface-2)",
          border: "1px solid var(--t-line-2)",
          display: "grid",
          placeItems: "center",
          fontWeight: 700,
          color: "var(--t-text)",
          flexShrink: 0,
          cursor: "pointer",
          padding: 0,
        }}
        title={t("topbar.profileTooltip")}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <span style={{ opacity: 0.85, fontSize: 12.5 }}>{(displayName?.[0] ?? "A").toUpperCase()}</span>
        )}
      </button>
      </>
      )}
    </div>
  );
}
