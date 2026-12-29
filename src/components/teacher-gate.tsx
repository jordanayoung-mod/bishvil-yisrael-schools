/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { request } from "@/lib/client";
import { KITOT, type Kita } from "@/lib/types";

const CLASS_KEY = "bishvil-teacher-class";
// Two separate ways in: class teachers (code, then "which class is yours?") and admins (their own code).
export function TeacherGate({ done }: { done: () => void }) {
  const [mode, setMode] = useState<"teacher" | "admin">("teacher");
  const [step, setStep] = useState<"code" | "class">("code");
  const [pin, setPin] = useState(""), [kita, setKita] = useState<Kita | "">(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  // Setup is remembered on this device, so the teacher only has to choose their class once.
  useEffect(() => { try { const saved = localStorage.getItem(CLASS_KEY); if (saved && (KITOT as readonly string[]).includes(saved)) setKita(saved as Kita); } catch { /* optional */ } }, []);
  function switchMode(next: "teacher" | "admin") { setMode(next); setStep("code"); setPin(""); setError(""); }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (mode === "admin") { await request("/api/teacher/session", { role: "admin", pin }, undefined, true); done(); return; }
      if (step === "code") {
        await request("/api/teacher/session", { role: "teacher", pin }, undefined, true);
        setStep("class");
        return;
      }
      if (!kita) throw new Error("בחרו את הכיתה שלכם.");
      await request("/api/teacher/session", { role: "teacher", pin, kita }, undefined, true);
      try { localStorage.setItem(CLASS_KEY, kita); } catch { /* optional */ }
      done();
    } catch (e) { setError(e instanceof Error ? e.message : "הכניסה נכשלה."); }
    finally { setBusy(false); }
  }
  return <main className="shabbat-page"><Link href="/" className="text-button">← למסע</Link><span className="section-eyebrow"><ShieldCheck size={18}/> מרחב הצוות</span>
    <h1>מאחורי המסע.</h1><p>כלים למחנכים ולצוות אמי״ת מודיעין.</p>
    <div className="gate-tabs" role="tablist" aria-label="סוג כניסה">
      <button type="button" role="tab" aria-selected={mode === "teacher"} className={mode === "teacher" ? "active" : ""} onClick={() => switchMode("teacher")}>מחנכ/ת כיתה</button>
      <button type="button" role="tab" aria-selected={mode === "admin"} className={mode === "admin" ? "active" : ""} onClick={() => switchMode("admin")}>הנהלה</button>
    </div>
    <form className="panel" onSubmit={submit}>
      {mode === "teacher" && step === "class"
        ? <>
          <span className="section-eyebrow">הגדרה ראשונה</span>
          <h2>איזו כיתה שלך?</h2>
          <p className="small muted">תראו ותשלחו הודעות רק לכיתה שתבחרו. הבחירה נשמרת במכשיר הזה.</p>
          <div className="class-picker" role="radiogroup" aria-label="הכיתה שלי">{KITOT.map(k => <button type="button" key={k} role="radio" aria-checked={kita === k} className={kita === k ? "active" : ""} onClick={() => setKita(k)}>{k}</button>)}</div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="primary" disabled={busy || !kita} style={{ marginTop: 20 }}>{busy ? "מכינים..." : "זו הכיתה שלי"}<ArrowLeft size={17}/></button>
          <button type="button" className="text-button gate-back" onClick={() => { setStep("code"); setError(""); }}>חזרה</button>
        </>
        : <>
          <label className="input-label" htmlFor="teacher-pin">{mode === "admin" ? "קוד הנהלה" : "קוד מחנכים"}</label>
          <input id="teacher-pin" type="password" autoComplete="current-password" value={pin} onChange={e => setPin(e.target.value)} minLength={4} maxLength={128} required/>
          <p className="small muted">{mode === "admin" ? "הנהלה רואה את כל הכיתות ושולחת הודעות לכל השכבה או לכיתה אחת." : "מחנכ/ת רואה ושולח/ת הודעות לכיתה שלהם בלבד. אחרי הקוד תבחרו את הכיתה."}</p>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="primary" disabled={busy} style={{ marginTop: 20 }}>{busy ? "מאמתים..." : mode === "admin" ? "כניסת הנהלה" : "המשך"}<ArrowLeft size={17}/></button>
        </>}
    </form>
  </main>;
}
