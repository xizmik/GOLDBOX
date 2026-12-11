import { useState } from "react";
import { Box, X } from "lucide-react";
import { login, register, resendSignupCode, supabase, verifySignupCode } from "../backend";

export function AuthModal({ onClose, onAuth }: { onClose: () => void; onAuth: (user: any) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "register") {
        const result = await register(email, password);
        if (result.session) {
          onAuth(result.user);
          onClose();
        } else {
          setEmail(result.email);
          setNeedsVerification(true);
          setNotice("Код подтверждения отправлен на почту.");
        }
      } else {
        const result = await login(email, password);
        onAuth(result.user);
        onClose();
      }
    } catch (err: any) {
      setError(err.message || "Не удалось выполнить запрос");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await verifySignupCode(email, code);
      onAuth(result.user);
      onClose();
    } catch (err: any) {
      setError(err.message || "Не удалось подтвердить почту");
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await resendSignupCode(email);
      setNotice("Новый код отправлен.");
    } catch (err: any) {
      setError(err.message || "Не удалось отправить код");
    } finally {
      setBusy(false);
    }
  }

  function chooseDomain(domain: string) {
    const localPart = email.trim().split("@")[0];
    setEmail(localPart ? `${localPart}@${domain}` : `@${domain}`);
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <form className="auth-modal" onSubmit={needsVerification ? confirmCode : submit} onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="icon-btn close-modal" onClick={onClose}><X size={18} /></button>
        <div className="brand-mark large"><Box size={22} /></div>
        <h2>{needsVerification ? "Подтверди почту" : mode === "register" ? "Создать аккаунт" : "С возвращением"}</h2>
        <p>{needsVerification ? `Мы отправили код на ${email}` : "Твой мир начинается здесь."}</p>
        {needsVerification ? (
          <>
            <label>Код из письма
              <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Введи код" inputMode="numeric" autoComplete="one-time-code" required />
            </label>
            <button className="primary-btn full" disabled={busy || code.length < 6}>{busy ? "Проверяем..." : "Подтвердить почту"}</button>
            <button type="button" className="text-btn" disabled={busy} onClick={resendCode}>Отправить код ещё раз</button>
          </>
        ) : (
          <>
            <label>Электронная почта
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" required />
            </label>
            {mode === "register" && (
              <div className="email-domains"><span>Быстрый выбор домена</span><div>
                {["gmail.com", "outlook.com", "hotmail.com", "icloud.com", "yahoo.com"].map((domain) => (
                  <button type="button" key={domain} disabled={!email.trim()} onClick={() => chooseDomain(domain)}>@{domain}</button>
                ))}
              </div></div>
            )}
            <label>Пароль
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Минимум 8 символов" autoComplete={mode === "register" ? "new-password" : "current-password"} required />
            </label>
            <button className="primary-btn full" disabled={busy}>{busy ? "Подожди..." : mode === "register" ? "Зарегистрироваться" : "Войти"}</button>
            <button type="button" className="text-btn" onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); setNotice(""); }}>
              {mode === "register" ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Создать"}
            </button>
          </>
        )}
        {error && <div className="error">{error}</div>}
        {notice && <div className="auth-notice">{notice}</div>}
        {!supabase && <small className="warning">Supabase пока не подключён. Добавь ключи в .env.</small>}
      </form>
    </div>
  );
}

export default AuthModal;
