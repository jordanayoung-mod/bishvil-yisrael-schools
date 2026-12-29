/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null), [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false), [dismissed, setDismissed] = useState(false);
  const [inApp, setInApp] = useState(false), [copied, setCopied] = useState(false);
  const [error, setError] = useState(""), [android, setAndroid] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    const ua = navigator.userAgent;
    const iosDevice = /iPhone|iPad|iPod/.test(ua);
    setIos(iosDevice);
    setAndroid(/Android/i.test(ua));
    // Links opened from chats, mail or Teams use an in-app browser that has no "Add to Home Screen".
    setInApp(/FBAN|FBAV|Instagram|Line\/|MicroMessenger|Teams|Outlook|GSA\/|WhatsApp|; wv\)/i.test(ua) || (iosDevice && !/Safari/.test(ua)));
    const before = (event: Event) => {
      if ("prompt" in event && "userChoice" in event) {
        event.preventDefault();
        setPrompt(event as InstallEvent);
      }
    };
    const installed = () => setDismissed(true);
    window.addEventListener("beforeinstallprompt", before);
    window.addEventListener("appinstalled", installed);
    return () => { window.removeEventListener("beforeinstallprompt", before); window.removeEventListener("appinstalled", installed); };
  }, []);
  if ((!prompt && !ios && !android && !inApp) || dismissed) return null;
  const browser = android ? "Chrome" : "Safari";
  return <section className="install-card panel">
    <button className="close icon-button" aria-label="סגירת הצעת התקנה" onClick={() => setDismissed(true)}><X size={16}/></button>
    <span className="section-eyebrow">המסע בכיס שלך</span><h2>מוכנים גם בלי קליטה.</h2>
    <p className="small muted">שמור את המסע במסך הבית ופתח אותו בלחיצה אחת, כמו אפליקציה.</p>
    {!inApp && <button className="secondary" onClick={async () => {
      if (prompt) {
        try { await prompt.prompt(); if ((await prompt.userChoice).outcome === "accepted") setDismissed(true); setPrompt(null); }
        catch { setError("ההתקנה לא הושלמה. אפשר לנסות דרך תפריט הדפדפן."); }
        return;
      }
      setHelp(true);
    }}><Download size={16}/> שמירה למסך הבית</button>}
    {inApp && <div className="small">
      <p><strong>הקישור נפתח בתוך אפליקציה אחרת</strong> (וואטסאפ, מייל, Teams וכד׳), ושם אין ״הוסף למסך הבית״. צריך לפתוח אותו ב־{browser}.</p>
      <button className="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(window.location.origin); setCopied(true); }
        catch { setError("לא הצלחתי להעתיק. סמן את הכתובת למעלה והעתק ידנית."); }
      }}>{copied ? `✓ הקישור הועתק. הדבק אותו ב־${browser}` : "העתקת הקישור"}</button>
    </div>}
    {help && <div className="install-steps-box" role="status">
      {android ? <>
        <ol className="install-steps">
          <li>לחץ על שלוש הנקודות <strong>⋮</strong> בפינה של הדפדפן.</li>
          <li>לחץ <strong>״התקנת האפליקציה״</strong> (או <strong>״הוספה למסך הבית״</strong>).</li>
          <li>לחץ <strong>״התקן״</strong> או <strong>״הוסף״</strong>.</li>
        </ol>
        <p className="small muted">ב־Samsung Internet: לחץ על ☰ ואז <strong>״הוסף ל״ ← ״מסך הבית״</strong>.</p>
      </> : <>
        <ol className="install-steps">
          <li>לחץ על כפתור השיתוף <span className="install-icon"><Share size={22}/></span> בשורה התחתונה של Safari.</li>
          <li>גלול למטה ולחץ <strong>״הוסף למסך הבית״</strong>.</li>
          <li>לחץ <strong>״הוסף״</strong>.</li>
        </ol>
        <p className="small muted">אין כפתור כזה למטה? לחץ <strong>⋯</strong> ואז <strong>״שתף״</strong>.</p>
      </>}
    </div>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </section>;
}
