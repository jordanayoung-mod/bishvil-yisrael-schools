/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlarmClockOff, DoorOpen, LockKeyholeOpen } from "lucide-react";
import { request } from "@/lib/client";
import { EARLY_GAME } from "@/lib/rules";

type Reply =
  | { status: "none" }
  | { status: "read"; seconds: number }
  | { status: "question"; question: string; seconds_left: number }
  | { status: "passed"; penalty: number }
  | { status: "failed"; penalty: number };
type Phase = { name: "loading" } | { name: "read" } | { name: "question"; question: string } | { name: "passed" } | { name: "failed"; penalty: number; late: boolean };

const post = (data: { action: "begin" } | { action: "question" } | { action: "answer"; year: string }) => request<Reply>("/api/early-game", data);
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// A short timed question for students an admin chose: ten seconds to read, ten seconds to type a year, or points come off.
// The question and the answer live on the server; this screen only shows what the server sends.
export function EarlyGame({ onDone }: { onDone: () => void }) {
  // The parent passes a new onDone on every render. Keep one stable copy so a re-render never restarts the game.
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const finish = useCallback(() => doneRef.current(), []);
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [left, setLeft] = useState<number>(EARLY_GAME.readSeconds), [year, setYear] = useState(""), [problem, setProblem] = useState("");
  const deadline = useRef(0), sent = useRef(false), yearRef = useRef(""), phaseName = useRef("loading"), input = useRef<HTMLInputElement>(null);
  yearRef.current = year; phaseName.current = phase.name;

  const apply = useCallback((reply: Reply) => {
    if (reply.status === "none") { finish(); return; }
    if (reply.status === "read") { deadline.current = Date.now() + reply.seconds * 1000; setLeft(reply.seconds); setPhase({ name: "read" }); }
    else if (reply.status === "question") { deadline.current = Date.now() + reply.seconds_left * 1000; setLeft(reply.seconds_left); setPhase({ name: "question", question: reply.question }); }
    else if (reply.status === "passed") setPhase({ name: "passed" });
    else setPhase({ name: "failed", penalty: reply.penalty, late: sent.current === false });
  }, [finish]);

  // Starts once. Asking again would restart the ten-second reading clock.
  const began = useRef(false);
  useEffect(() => {
    if (began.current) return;
    began.current = true;
    post({ action: "begin" }).then(apply).catch(() => finish());
  }, [apply, finish]);

  const submit = useCallback(async (timedOut: boolean) => {
    if (sent.current) return;
    sent.current = true; setProblem("");
    try {
      const reply = await post({ action: "answer", year: yearRef.current });
      if (reply.status === "failed") { setPhase({ name: "failed", penalty: reply.penalty, late: timedOut }); return; }
      apply(reply);
    } catch { sent.current = false; setProblem("לא הצלחנו לשלוח. נסו שוב."); }
  }, [apply]);

  const fetchQuestion = useCallback(async () => {
    for (let attempt = 0; attempt < 6; attempt++) {
      try { apply(await post({ action: "question" })); return; }
      catch { await sleep(700); }
    }
    finish();
  }, [apply, finish]);

  useEffect(() => {
    if (phase.name !== "read" && phase.name !== "question") return;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds > 0) return;
      clearInterval(timer);
      if (phaseName.current === "read") void fetchQuestion(); else void submit(true);
    }, 200);
    return () => clearInterval(timer);
  }, [phase.name, fetchQuestion, submit]);

  useEffect(() => { if (phase.name === "question") input.current?.focus(); }, [phase.name]);

  const total = phase.name === "question" ? EARLY_GAME.answerSeconds : EARLY_GAME.readSeconds;
  const share = Math.min(1, left / total);
  return <div className="eg" role="alertdialog" aria-modal="true" aria-live="assertive" aria-label="משחק כניסה מוקדמת">
    {phase.name === "read" && <>
      <span className="eg-pill">התחנה עוד לא נפתחה</span>
      <DoorOpen size={48} className="eg-icon"/>
      <h2>התגנבתם מוקדם</h2>
      <p>נכנסתם לתחנה לפני הזמן.<br/>כדי לשמור על הנקודות הנוספות שלכם, צריך לעבוד בשבילן.</p>
      <p className="eg-lime">עוד רגע תופיע שאלה.<br/>יהיו לכם {EARLY_GAME.answerSeconds} שניות לענות.</p>
      <div className="eg-ring" role="timer"><svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="42" className="eg-track"/><circle cx="48" cy="48" r="42" className="eg-arc" style={{ strokeDashoffset: 264 * (1 - share) }} transform="rotate(-90 48 48)"/></svg><span>{left}</span></div>
    </>}
    {phase.name === "question" && <>
      <span className="eg-pill">פצחו את הקוד</span>
      <p className="eg-question">{phase.question}</p>
      <form className="eg-form" onSubmit={event => { event.preventDefault(); if (year.length < 4) { setProblem("הקלידו שנה של 4 ספרות."); return; } void submit(false); }}>
        <div className="eg-digits" dir="ltr" onClick={() => input.current?.focus()}>
          {[0, 1, 2, 3].map(i => <b key={i} className={i === Math.min(year.length, 3) ? "cur" : ""}>{year[i] ?? ""}</b>)}
          <input ref={input} className="eg-input" inputMode="numeric" autoComplete="off" maxLength={4} value={year} aria-label="שנה בת 4 ספרות"
            onChange={event => { setYear(event.target.value.replace(/\D/g, "").slice(0, 4)); setProblem(""); }}/>
        </div>
        <button className="eg-send" type="submit">שלחו</button>
      </form>
      <p className="eg-warn">{problem || `טעות או לא הספקתם? יורדות ${EARLY_GAME.penalty} נקודות`}</p>
      <div className="eg-bar" role="timer" aria-label={`נותרו ${left} שניות`}><div style={{ width: `${share * 100}%` }}/></div>
      <p className="eg-left">{left} שניות</p>
    </>}
    {phase.name === "passed" && <>
      <LockKeyholeOpen size={64} className="eg-icon"/>
      <h2>פוצח!</h2>
      <p>שמרתם על הנקודות הנוספות.</p>
      <button className="eg-send" onClick={onDone}>המשך</button>
    </>}
    {phase.name === "failed" && <>
      <AlarmClockOff size={64} className="eg-icon eg-bad"/>
      <h2>{phase.late ? "הזמן נגמר" : "לא נכון"}</h2>
      <p className="eg-loss">{phase.penalty > 0 ? `−${phase.penalty} נקודות` : "אין נקודות להוריד"}</p>
      <p>מי שמתגנב מוקדם צריך לעבוד בשביל הנקודות.</p>
      <button className="eg-send" onClick={onDone}>הבנתי</button>
    </>}
  </div>;
}
