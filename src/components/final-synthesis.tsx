/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Download, Send } from "lucide-react";
import { request } from "@/lib/client";
import { getLocal, saveLocal } from "@/lib/offline";
import { FINAL_QUESTIONS, type Student, type Submission, type Summary } from "@/lib/types";
import { TextField } from "./voice-input";
import { WeekInNumbers } from "./week-in-numbers";
export function FinalSynthesis({ user, initial, back, saved, student, submissions }: { user: string; initial: Summary | null; back: () => void; saved: () => Promise<void>; student: Student | null; submissions: Submission[] }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState(initial);
  const [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const latest = useRef(values); latest.current = values;
  useEffect(() => {
    getLocal<Record<string, string>>(`summary:${user}`).then(local => {
      const initialValues = Object.fromEntries(FINAL_QUESTIONS.map(([key]) => [key, initial?.[key] ?? ""]));
      setValues(local ?? initialValues); setReady(true);
    }).catch(e => setError(`קריאת הטיוטה נכשלה: ${e.message}`));
  }, [user, initial]);
  async function submit() {
    setBusy(true); setError("");
    try {
      if (FINAL_QUESTIONS.some(([key]) => (values[key]?.trim().length ?? 0) < 5)) throw new Error("כתוב לפחות משפט קצר לכל אחת משש השאלות.");
      const { summary } = await request<{ summary: Summary }>("/api/grade-journal", values);
      setResult(summary); await saved();
    } catch (e) { setError(e instanceof Error ? e.message : "הבדיקה נכשלה."); }
    finally { setBusy(false); }
  }
  return <main className="mission-shell">
    <button className="text-button" onClick={back}><ArrowRight size={17}/> חזרה למסלול</button>
    <span className="section-eyebrow">התחנה האחרונה · הסיפור שלך</span><h1 className="mission-title">מהמסע — אל החיים.</h1>
    <p className="muted">שש שאלות. עשרה מפגשים. מבט אחד חדש.</p>
    {ready && FINAL_QUESTIONS.map(([key, label]) => <TextField key={key} id={key} label={label} value={values[key] ?? ""} disabled={busy}
      maxLength={key === "q4_my_role" ? 250 : 6000} hint={key === "q4_my_role" ? "משפט סיום אישי, עד 250 תווים." : undefined} onChange={value => {
      const next = { ...latest.current, [key]: value }; latest.current = next; setValues(next);
      saveLocal(`summary:${user}`, next).catch(e => setError(`השמירה בנייד נכשלה: ${e.message}`));
    }}/>)}
    {result && <section className="panel">
      <h2>היומן נקלט. כל הכבוד על המסע.</h2>
      <a href="/journal" className="secondary"><Download size={17}/> היומן שלי · שמירה כ־PDF</a>
    </section>}
    {result && student && <WeekInNumbers student={student} submissions={submissions}/>}
    {error && <p className="error-banner" role="alert">{error}</p>}
    <button className="primary" onClick={submit} disabled={busy || !ready}><Send size={16}/>{busy ? "שולחים את היומן..." : result ? "עדכון ושליחה מחדש" : "שליחת היומן"}</button>
  </main>;
}
