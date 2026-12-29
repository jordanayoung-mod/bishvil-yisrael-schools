/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { request } from "@/lib/client";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - base64.length % 4) % 4)).replaceAll("-", "+").replaceAll("_", "/");
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

type PushState = "hidden" | "ask" | "on" | "blocked" | "needs-install";
// Shared by the setup screen and the home card. iPhone only supports notifications from the home-screen app.
function usePush(target = { endpoint: "/api/push/subscribe", teacher: false }) {
  const [state, setState] = useState<PushState>("hidden");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !PUBLIC_KEY || !("serviceWorker" in navigator) || !("Notification" in window)) return;
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    if (!("PushManager" in window)) { if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) setState("needs-install"); return; }
    if (Notification.permission === "denied") { setState("blocked"); return; }
    navigator.serviceWorker.ready.then(reg => reg.pushManager.getSubscription()).then(sub => {
      setState(sub && Notification.permission === "granted" ? "on" : "ask");
    }).catch(() => setState("hidden"));
  }, []);
  async function enable() {
    setBusy(true); setError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setState(permission === "denied" ? "blocked" : "ask"); return false; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) });
      await request(target.endpoint, sub.toJSON(), undefined, target.teacher);
      setState("on");
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "לא הצלחנו להפעיל התראות. נסה שוב."); return false; }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true); setError("");
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) { await request(target.endpoint, { endpoint: sub.endpoint }, "DELETE", target.teacher); await sub.unsubscribe(); }
      setState("ask");
    } catch (e) { setError(e instanceof Error ? e.message : "לא הצלחנו לכבות. נסה שוב."); }
    finally { setBusy(false); }
  }
  return { state, busy, error, enable, disable };
}

// Setup step: shown once, right after sign-in, with one big button. Skipping it leaves the home card as a second chance.
export function PushSetup({ user }: { user: string }) {
  const key = `bishvil-push-setup:${user}`;
  const { state, busy, error, enable } = usePush();
  const [closed, setClosed] = useState(true), [thanks, setThanks] = useState(false);
  useEffect(() => { try { setClosed(localStorage.getItem(key) === "done"); } catch { setClosed(false); } }, [key]);
  function close() { try { localStorage.setItem(key, "done"); } catch { /* the step may simply show again */ } setClosed(true); }
  if (closed || state !== "ask") return null;
  return <div className="push-setup" role="dialog" aria-modal="true" aria-labelledby="push-setup-title">
    <div className="push-setup-card">
      <span className="push-setup-bell" aria-hidden="true"><Bell size={44}/></span>
      <span className="section-eyebrow">שלב אחרון בהכנה</span>
      <h1 id="push-setup-title">שלא תפספסו כלום.</h1>
      <p>נשלח לכם התראה רק כשיש משהו שחשוב לדעת: הודעה מהצוות, שעת זהב עם נקודות כפולות, או הפתעה. אפשר לכבות בכל רגע.</p>
      {thanks
        ? <><p className="push-setup-done">✓ מעולה, ההתראות פעילות.</p><button className="primary" onClick={close}>יוצאים לדרך</button></>
        : <>
          <button className="primary" disabled={busy} onClick={async () => { if (await enable()) setThanks(true); }}><Bell size={18}/> {busy ? "מפעילים..." : "הפעלת התראות"}</button>
          <p className="small muted">הטלפון ישאל אם לאשר. לוחצים ״אפשר״.</p>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="text-button" onClick={close}>אולי אחר כך</button>
        </>}
    </div>
  </div>;
}

// Home card: a second chance for anyone who skipped the setup step, and a way to turn notifications off.
export function PushOptIn() {
  const { state, busy, error, enable, disable } = usePush();
  if (state === "hidden") return null;
  return <section className="push-card panel">
    <span className="section-eyebrow"><Bell size={14}/> שלא תפספסו כלום</span>
    {state === "ask" && <>
      <h2>רוצים לשמוע ראשונים?</h2>
      <p className="small muted">קבלו התראה כשיש הודעה מהצוות, שעת זהב או הפתעה. אפשר לכבות בכל רגע.</p>
      <button className="secondary" onClick={enable} disabled={busy}><Bell size={16}/> {busy ? "מפעילים..." : "הפעלת התראות"}</button>
    </>}
    {state === "on" && <>
      <h2>ההתראות פעילות ✓</h2>
      <button className="text-button" onClick={disable} disabled={busy}><BellOff size={14}/> כיבוי התראות</button>
    </>}
    {state === "blocked" && <p className="small muted">ההתראות חסומות בטלפון. אפשר להפעיל אותן בהגדרות הטלפון, תחת האפליקציה.</p>}
    {state === "needs-install" && <p className="small muted">באייפון התראות עובדות רק מהאפליקציה שנשמרה במסך הבית. שמרו אותה קודם (ראו למעלה), ואז אפשר יהיה להפעיל.</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </section>;
}

// Teacher dashboard: a button to get the morning reminder on the phone.
export function StaffPushOptIn() {
  const { state, busy, error, enable, disable } = usePush({ endpoint: "/api/teacher/push", teacher: true });
  if (state === "hidden") return null;
  return <div className="staff-push">
    {state === "ask" && <button className="secondary small-button" onClick={enable} disabled={busy}><Bell size={14}/> {busy ? "מפעילים..." : "קבלת תזכורת בוקר לטלפון"}</button>}
    {state === "on" && <span className="small">✓ תזכורת הבוקר פעילה <button className="text-button" onClick={disable} disabled={busy}>כיבוי</button></span>}
    {state === "blocked" && <span className="small muted">ההתראות חסומות בטלפון.</span>}
    {state === "needs-install" && <span className="small muted">באייפון צריך קודם לשמור את האתר למסך הבית.</span>}
    {error && <span className="field-error" role="alert">{error}</span>}
  </div>;
}
