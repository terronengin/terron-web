"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { supabase } from "../../lib/supabaseClient";
import { ContourBackdrop, TerronLogo } from "../components/ui/brand";

const TerronHeroGlobe = dynamic(() => import("../components/login/TerronHeroGlobe"), { ssr: false });

/** Küre koyu temalara göre tasarlandı; açık temada çok silik kalır. */
function useDarkTheme() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const read = () => setDark(document.documentElement.dataset.tema === "gece");
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

type ViewMode = "login" | "register" | "forgot";

/** Girişten sonra gidilecek yer: ?sonra=demo ile gelindiyse demo sayfası, yoksa harita. */
/** Şifre sıfırlama e-postasındaki bağlantı #...type=recovery ile döner (sayfa açılır açılmaz okunur; kütüphane adresi temizler). */
const RECOVERY_AT_LOAD = typeof window !== "undefined" && window.location.hash.includes("type=recovery");

function afterLoginPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  // Şifre sıfırlama bağlantısından gelindiyse doğrudan yeni şifre ekranı.
  if (RECOVERY_AT_LOAD) return "/profile?sifre=yeni";
  return new URLSearchParams(window.location.search).get("sonra") === "demo" ? "/demo" : "/dashboard";
}

/** Supabase'in İngilizce hata mesajlarını kullanıcının anlayacağı Türkçeye çevirir. */
function trError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-posta veya şifre hatalı.";
  if (m.includes("email not confirmed")) return "E-posta adresiniz henüz doğrulanmamış. Gelen kutunuzu kontrol edin.";
  if (m.includes("user already registered")) return "Bu e-posta ile zaten bir hesap var. Giriş yapmayı deneyin.";
  if (m.includes("password should be at least")) return "Şifre en az 6 karakter olmalı.";
  if (m.includes("rate limit") || m.includes("too many")) return "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar deneyin.";
  if (m.includes("invalid email") || m.includes("unable to validate email") || (m.includes("email address") && m.includes("is invalid"))) return "Geçerli bir e-posta adresi girin.";
  if (m.includes("network") || m.includes("fetch")) return "Bağlantı kurulamadı. İnternetinizi kontrol edin.";
  return message;
}

export default function LoginPage() {
  const router = useRouter();

  const [mode, setMode] = useState<ViewMode>("login");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showPw, setShowPw] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [resetEmail, setResetEmail] = useState("");

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerPasswordConfirm, setRegisterPasswordConfirm] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [riskOk, setRiskOk] = useState(false);
  const darkTheme = useDarkTheme();

  useEffect(() => {
    const remembered = localStorage.getItem("terron_remember_me");
    const savedEmail = localStorage.getItem("terron_saved_email");
    if (remembered !== null) setRememberMe(remembered === "true");
    if (savedEmail) setLoginEmail(savedEmail);
    // Ana sayfadaki "Hesap oluştur" düğmesi /login?mod=kayit ile gelir.
    if (new URLSearchParams(window.location.search).get("mod") === "kayit") setMode("register");
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.push(afterLoginPath());
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") router.push("/profile?sifre=yeni");
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  function showMessage(text: string, error = false) {
    setMsg(text);
    setIsError(error);
  }

  function switchMode(m: ViewMode) {
    setMode(m);
    setMsg(null);
  }

  async function signIn(e?: React.FormEvent) {
    e?.preventDefault();
    if (!loginEmail.trim() || !loginPassword) {
      showMessage("E-posta ve şifrenizi girin.", true);
      return;
    }
    try {
      setLoading(true);
      setMsg(null);
      const { error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword });
      if (error) {
        showMessage(trError(error.message), true);
        return;
      }
      localStorage.setItem("terron_remember_me", String(rememberMe));
      if (rememberMe) localStorage.setItem("terron_saved_email", loginEmail.trim());
      else localStorage.removeItem("terron_saved_email");
      router.push(afterLoginPath());
    } finally {
      setLoading(false);
    }
  }

  async function signUp(e?: React.FormEvent) {
    e?.preventDefault();
    try {
      setLoading(true);
      setMsg(null);
      if (!fullName || !username || !registerEmail || !registerPassword || !registerPasswordConfirm) {
        showMessage("Lütfen zorunlu alanları doldurun.", true);
        return;
      }
      if (registerPassword.length < 6) {
        showMessage("Şifre en az 6 karakter olmalı.", true);
        return;
      }
      if (registerPassword !== registerPasswordConfirm) {
        showMessage("Şifreler uyuşmuyor.", true);
        return;
      }
      if (!riskOk) {
        showMessage("Devam etmek için risk bilgilendirmesini onaylayın.", true);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email: registerEmail.trim(),
        password: registerPassword,
        options: { data: { full_name: fullName, username, city, district } },
      });
      if (error) {
        showMessage(trError(error.message), true);
        return;
      }
      const userId = data.user?.id;
      if (userId) {
        await supabase.from("profiles").upsert({ id: userId, full_name: fullName, username, email: registerEmail.trim(), city, district });
      }
      showMessage("Hesabınız oluşturuldu. Şimdi giriş yapabilirsiniz.");
      setMode("login");
      setLoginEmail(registerEmail.trim());
      setLoginPassword("");
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword(e?: React.FormEvent) {
    e?.preventDefault();
    try {
      setLoading(true);
      setMsg(null);
      if (!resetEmail.trim()) {
        showMessage("Lütfen e-posta adresinizi girin.", true);
        return;
      }
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) {
        showMessage(trError(error.message), true);
        return;
      }
      showMessage("Şifre sıfırlama bağlantısı e-posta adresinize gönderildi.");
    } finally {
      setLoading(false);
    }
  }

  const steps = [
    { t: "Arsa sahibi ilan verir", d: "Arsa tapu ve imar bilgileriyle yüklenir, yayından önce incelenir." },
    { t: "Siz m² alırsınız", d: "1 m²’den başlayarak istediğiniz kadar alırsınız. Ücret, ödemeden önce görünür." },
    { t: "Değer artarsa kazanırsınız", d: "m² fiyatı artabilir ya da düşebilir. Satmak istediğinizde satış, alıcı bulunmasına bağlıdır." },
  ];

  return (
    <main
      style={{
        minHeight: "100dvh",
        background: "var(--t-bg)",
        color: "var(--t-text)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Arka plan: dünya */}
      {darkTheme ? (
        <div aria-hidden style={{ position: "absolute", top: 0, bottom: 0, right: "-12%", width: "70%", opacity: 0.6, pointerEvents: "none" }}>
          <TerronHeroGlobe bare />
        </div>
      ) : (
        <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          <ContourBackdrop opacity={0.5} />
        </div>
      )}
      <div
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          background:
            "linear-gradient(90deg, var(--t-bg) 0%, color-mix(in srgb, var(--t-bg) 82%, transparent) 45%, color-mix(in srgb, var(--t-bg) 55%, transparent) 100%)",
        }}
      />

      <div
        style={{
          position: "relative",
          maxWidth: 1160,
          margin: "0 auto",
          padding: "28px 22px 40px",
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <TerronLogo size={24} wordSize={23} />
          <div style={{ fontSize: 12.5, color: "var(--t-text-3)" }}>Arsada paylı yatırım</div>
        </header>

        <div
          style={{
            flex: 1,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 400px), 1fr))",
            gap: "40px 64px",
            alignItems: "center",
            padding: "40px 0 10px",
          }}
        >
          {/* Sol: anlatım */}
          <section style={{ maxWidth: 540 }}>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 12px",
                borderRadius: 999,
                border: "1px solid var(--t-line-2)",
                background: "var(--t-surface)",
                fontSize: 12.5,
                color: "var(--t-text-2)",
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: 6, background: "var(--t-accent)" }} />
              1 m²’den başlayan arsa yatırımı
            </div>
            <h1 className="t-display" style={{ fontSize: "clamp(36px, 4.8vw, 60px)", lineHeight: 1.04, letterSpacing: -1.4, fontWeight: 500, margin: "18px 0 0" }}>
              <span style={{ whiteSpace: "nowrap" }}>Arsanın tamamını değil,</span>
              <br />
              <span style={{ color: "var(--t-accent)", fontStyle: "italic" }}>istediğiniz kadarını</span> alın.
            </h1>
            <p style={{ fontSize: 16.5, lineHeight: 1.6, color: "var(--t-text-2)", margin: "16px 0 0", maxWidth: 470 }}>
              Türkiye’nin dört bir yanındaki arsalardan m² bazında pay alın, değerini haritada takip edin. Satış, alıcı bulunmasına bağlıdır.
            </p>

            <ol style={{ listStyle: "none", padding: 0, margin: "28px 0 0", display: "grid", gap: 14 }}>
              {steps.map((s, i) => (
                <li key={s.t} style={{ display: "flex", gap: 14 }}>
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 7,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                      fontSize: 13,
                      fontWeight: 700,
                      background: i === steps.length - 1 ? "var(--t-accent)" : "var(--t-accent-soft)",
                      color: i === steps.length - 1 ? "var(--t-accent-ink)" : "var(--t-accent)",
                      border: "1px solid color-mix(in srgb, var(--t-accent) 35%, transparent)",
                    }}
                  >
                    {i + 1}
                  </span>
                  <span>
                    <span style={{ display: "block", fontWeight: 650, fontSize: 15 }}>{s.t}</span>
                    <span style={{ display: "block", fontSize: 13.5, color: "var(--t-text-2)", marginTop: 2, lineHeight: 1.5 }}>{s.d}</span>
                  </span>
                </li>
              ))}
            </ol>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 26 }}>
              <Fact k="Alım ücreti" v="%0,5" />
              <Fact k="Satış ücreti" v="%1" />
              <Fact k="En az alım" v="1 m²" />
              <Fact k="Gizli ücret" v="Yok" />
            </div>
          </section>

          {/* Sağ: form */}
          <section style={{ width: "100%", maxWidth: 430, justifySelf: "center" }}>
            <div
              style={{
                borderRadius: 26,
                background: "color-mix(in srgb, var(--t-surface) 92%, transparent)",
                border: "1px solid var(--t-line-2)",
                boxShadow: "var(--t-shadow)",
                backdropFilter: "blur(14px)",
                padding: 26,
              }}
            >
              {mode !== "forgot" && (
                <div
                  role="tablist"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    padding: 4,
                    borderRadius: 14,
                    background: "var(--t-surface-2)",
                    border: "1px solid var(--t-line)",
                    marginBottom: 22,
                  }}
                >
                  {(["login", "register"] as const).map((m) => (
                    <button
                      key={m}
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => switchMode(m)}
                      className="t-press"
                      style={{
                        height: 38,
                        borderRadius: 11,
                        border: "none",
                        cursor: "pointer",
                        fontSize: 14,
                        fontWeight: 650,
                        background: mode === m ? "var(--t-surface-3)" : "transparent",
                        color: mode === m ? "var(--t-text)" : "var(--t-text-3)",
                        boxShadow: mode === m ? "0 1px 2px rgba(0,0,0,0.2)" : "none",
                      }}
                    >
                      {m === "login" ? "Giriş yap" : "Hesap oluştur"}
                    </button>
                  ))}
                </div>
              )}

              {mode === "login" && (
                <form onSubmit={signIn} style={{ display: "grid", gap: 14 }}>
                  <div>
                    <div className="t-display" style={{ fontSize: 27, fontWeight: 500, letterSpacing: -0.4 }}>Tekrar hoş geldiniz</div>
                    <div style={{ fontSize: 13.5, color: "var(--t-text-2)", marginTop: 4 }}>Hesabınıza giriş yapın.</div>
                  </div>
                  <Field label="E-posta">
                    <Input type="email" autoComplete="email" value={loginEmail} onChange={setLoginEmail} placeholder="ornek@eposta.com" />
                  </Field>
                  <Field
                    label="Şifre"
                    right={
                      <button type="button" onClick={() => switchMode("forgot")} style={linkBtn}>
                        Şifremi unuttum
                      </button>
                    }
                  >
                    <div style={{ position: "relative" }}>
                      <Input
                        type={showPw ? "text" : "password"}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={setLoginPassword}
                        placeholder="Şifreniz"
                        style={{ paddingRight: 70 }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        style={{ ...linkBtn, position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)" }}
                      >
                        {showPw ? "Gizle" : "Göster"}
                      </button>
                    </div>
                  </Field>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--t-text-2)", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      style={{ accentColor: "var(--t-accent)", width: 16, height: 16 }}
                    />
                    E-postamı hatırla
                  </label>
                  <Message msg={msg} isError={isError} />
                  <Primary loading={loading}>Giriş yap</Primary>
                </form>
              )}

              {mode === "register" && (
                <form onSubmit={signUp} style={{ display: "grid", gap: 12 }}>
                  <div>
                    <div className="t-display" style={{ fontSize: 27, fontWeight: 500, letterSpacing: -0.4 }}>Hesap oluşturun</div>
                    <div style={{ fontSize: 13.5, color: "var(--t-text-2)", marginTop: 4 }}>Bir dakikanızı alır. Üyelik ücretsizdir.</div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <Field label="Ad soyad *">
                      <Input value={fullName} onChange={setFullName} autoComplete="name" placeholder="Ad Soyad" />
                    </Field>
                    <Field label="Kullanıcı adı *">
                      <Input value={username} onChange={setUsername} autoComplete="username" placeholder="kullaniciadi" />
                    </Field>
                  </div>
                  <Field label="E-posta *">
                    <Input type="email" value={registerEmail} onChange={setRegisterEmail} autoComplete="email" placeholder="ornek@eposta.com" />
                  </Field>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <Field label="Şifre *">
                      <Input type="password" value={registerPassword} onChange={setRegisterPassword} autoComplete="new-password" placeholder="En az 6 karakter" />
                    </Field>
                    <Field label="Şifre tekrar *">
                      <Input
                        type="password"
                        value={registerPasswordConfirm}
                        onChange={setRegisterPasswordConfirm}
                        autoComplete="new-password"
                        placeholder="Tekrar"
                      />
                    </Field>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <Field label="İl">
                      <Input value={city} onChange={setCity} placeholder="İstanbul" />
                    </Field>
                    <Field label="İlçe">
                      <Input value={district} onChange={setDistrict} placeholder="Kadıköy" />
                    </Field>
                  </div>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: 12.5, color: "var(--t-text-2)", lineHeight: 1.5, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={riskOk}
                      onChange={(e) => setRiskOk(e.target.checked)}
                      style={{ accentColor: "var(--t-accent)", width: 16, height: 16, marginTop: 2, flexShrink: 0 }}
                    />
                    Arsa değerinin artabileceği gibi düşebileceğini ve geçmiş fiyatların gelecek için garanti olmadığını anlıyorum.
                  </label>
                  <Message msg={msg} isError={isError} />
                  <Primary loading={loading}>Hesabımı oluştur</Primary>
                </form>
              )}

              {mode === "forgot" && (
                <form onSubmit={resetPassword} style={{ display: "grid", gap: 14 }}>
                  <div>
                    <div className="t-display" style={{ fontSize: 27, fontWeight: 500, letterSpacing: -0.4 }}>Şifrenizi sıfırlayın</div>
                    <div style={{ fontSize: 13.5, color: "var(--t-text-2)", marginTop: 4 }}>
                      E-posta adresinize bir sıfırlama bağlantısı göndereceğiz.
                    </div>
                  </div>
                  <Field label="E-posta">
                    <Input type="email" value={resetEmail} onChange={setResetEmail} autoComplete="email" placeholder="ornek@eposta.com" />
                  </Field>
                  <Message msg={msg} isError={isError} />
                  <Primary loading={loading}>Bağlantı gönder</Primary>
                  <button type="button" onClick={() => switchMode("login")} style={{ ...linkBtn, justifySelf: "center", fontSize: 13.5 }}>
                    ← Girişe dön
                  </button>
                </form>
              )}
            </div>
            <p style={{ fontSize: 12, color: "var(--t-text-3)", textAlign: "center", margin: "14px 0 0", lineHeight: 1.5 }}>
              Giriş bilgileriniz şifreli bağlantıyla iletilir. Şifrenizi kimseyle paylaşmayın.
            </p>
          </section>
        </div>

        <footer style={{ fontSize: 12, color: "var(--t-text-3)", lineHeight: 1.55, maxWidth: 760 }}>
          Terron bir yatırım danışmanlığı hizmeti değildir. Arsa değerleri piyasa koşullarına göre artabilir veya düşebilir; yatırım kararınızı kendi
          değerlendirmenizle verin.
        </footer>
      </div>
    </main>
  );
}

const linkBtn: React.CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
  color: "var(--t-accent)",
  fontSize: 12.5,
  fontWeight: 600,
};

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div
      style={{
        padding: "9px 14px",
        borderRadius: 14,
        border: "1px solid var(--t-line)",
        background: "color-mix(in srgb, var(--t-surface) 80%, transparent)",
      }}
    >
      <div style={{ fontSize: 11.5, color: "var(--t-text-3)" }}>{k}</div>
      <div className="t-num" style={{ fontSize: 15, fontWeight: 700, marginTop: 1 }}>
        {v}
      </div>
    </div>
  );
}

function Field({ label, right, children }: { label: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label style={{ display: "grid", gap: 6, minWidth: 0 }}>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, fontWeight: 600, color: "var(--t-text-2)" }}>
        {label}
        {right}
      </span>
      {children}
    </label>
  );
}

function Input({
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
  style,
}: {
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  style?: React.CSSProperties;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete={autoComplete}
      className="t-focus"
      style={{
        width: "100%",
        height: 48,
        borderRadius: 13,
        border: "1px solid var(--t-line-2)",
        background: "var(--t-surface-2)",
        color: "var(--t-text)",
        padding: "0 14px",
        fontSize: 15,
        outline: "none",
        minWidth: 0,
        ...style,
      }}
    />
  );
}

function Primary({ loading, children }: { loading: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="t-press"
      style={{
        height: 50,
        borderRadius: 14,
        border: "none",
        cursor: loading ? "wait" : "pointer",
        background: "var(--t-accent)",
        color: "var(--t-accent-ink)",
        fontSize: 15.5,
        fontWeight: 700,
        opacity: loading ? 0.7 : 1,
        marginTop: 2,
      }}
    >
      {loading ? "Lütfen bekleyin…" : children}
    </button>
  );
}

function Message({ msg, isError }: { msg: string | null; isError: boolean }) {
  if (!msg) return null;
  return (
    <div
      role={isError ? "alert" : "status"}
      style={{
        fontSize: 13,
        lineHeight: 1.45,
        padding: "10px 12px",
        borderRadius: 12,
        background: isError ? "var(--t-down-soft)" : "var(--t-up-soft)",
        color: isError ? "var(--t-down)" : "var(--t-up)",
      }}
    >
      {msg}
    </div>
  );
}
