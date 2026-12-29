/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarCheck, Pencil } from "lucide-react";
import type { TeacherData } from "@/lib/book";
import { defaultPlan, dayLabel, EVENT_DAYS, liveChecks, planDay, type Audience, type Stats } from "@/lib/daily";
import { StaffPushOptIn } from "./push-opt-in";

function statsFromData(data: TeacherData): Stats {
  const ids = new Set(data.students.map(s => s.id));
  const passed = data.submissions.filter(s => s.ai_gatekeeper_passed && ids.has(s.student_id));
  const stats: Stats = { missing: {}, submitted: {}, mvpAwarded: {}, alerts: passed.filter(s => s.teacher_flagged).length, scope: data.access?.role === "class" ? "בכיתה" : "בשכבה" };
  for (let n = 1; n <= 10; n++) {
    const here = passed.filter(s => s.station_number === n);
    stats.submitted[n] = here.length; stats.missing[n] = Math.max(0, ids.size - here.length); stats.mvpAwarded[n] = here.filter(s => s.is_stop_mvp).length;
  }
  return stats;
}

// "What to do today": the morning plan for this person's role, plus automatic checks from the live data.
// Admins can rewrite any day's lists if the schedule changes.
export function DailyPlan({ data, action, busy }: { data: TeacherData; action: (input: unknown) => Promise<void>; busy: boolean }) {
  const isAdmin = data.access?.role !== "class";
  const audience: Audience = isAdmin ? "admin" : "teacher";
  const [day, setDay] = useState(() => planDay());
  const [editing, setEditing] = useState(false), [drafts, setDrafts] = useState<Record<Audience, string>>({ admin: "", teacher: "" });
  const [done, setDone] = useState<string[]>([]);
  const doneKey = `bishvil-plan-done:${day}:${audience}:${data.access?.kita ?? "admin"}`;
  useEffect(() => { try { setDone(JSON.parse(localStorage.getItem(doneKey) ?? "[]")); } catch { setDone([]); } }, [doneKey]);
  const plan = data.plans?.find(p => p.day === day);
  const saved = (who: Audience) => who === "admin" ? plan?.admin_items : plan?.teacher_items;
  const itemsFor = (who: Audience) => Array.isArray(saved(who)) ? saved(who) as string[] : defaultPlan(day, who);
  const checks = useMemo(() => liveChecks(day, statsFromData(data)), [day, data]);
  const items = itemsFor(audience);
  function toggle(item: string) {
    const next = done.includes(item) ? done.filter(d => d !== item) : [...done, item];
    setDone(next); try { localStorage.setItem(doneKey, JSON.stringify(next)); } catch { /* ticks are only a convenience */ }
  }
  function startEditing() { setDrafts({ admin: itemsFor("admin").join("\n"), teacher: itemsFor("teacher").join("\n") }); setEditing(true); }
  async function save(who: Audience) {
    const lines = drafts[who].split("\n").map(l => l.trim()).filter(Boolean);
    await action({ action: "plan", day, audience: who, items: lines });
  }
  const customised = (who: Audience) => Array.isArray(saved(who));
  return <section className="panel daily-plan" aria-labelledby="daily-title">
    <div className="daily-top"><div><span className="section-eyebrow"><CalendarCheck size={14}/> המשימות שלך להיום</span>
      <h2 id="daily-title">{isAdmin ? "מה עושים היום (הנהלה)" : `מה עושים היום (כיתה ${data.access?.kita ?? ""})`}</h2></div>
      <label className="sr-only" htmlFor="plan-day">בחירת יום</label>
      <select id="plan-day" value={day} onChange={e => { setDay(e.target.value); setEditing(false); }}>{EVENT_DAYS.map(d => <option key={d} value={d}>{dayLabel(d)}</option>)}</select></div>
    <ul className="plan-list">{items.map(item => <li key={item}><label className="check-label"><input type="checkbox" checked={done.includes(item)} onChange={() => toggle(item)}/><span className={done.includes(item) ? "plan-done" : ""}>{item}</span></label></li>)}
      {!items.length && <li className="small muted">אין משימות מוגדרות ליום הזה.</li>}</ul>
    {!!checks.length && <><h3 className="plan-checks-title">מהנתונים עכשיו</h3><ul className="plan-list plan-checks">{checks.map(c => <li key={c}>{c}</li>)}</ul></>}
    <div className="daily-footer"><StaffPushOptIn/>
      {isAdmin && !editing && <button className="text-button" onClick={startEditing}><Pencil size={14}/> עריכת התוכנית ליום הזה</button>}</div>
    {isAdmin && editing && <div className="plan-editor">
      <p className="small muted">שורה אחת לכל משימה. השינוי נשמר ליום הזה בלבד ונשלח גם בתזכורת הבוקר. ״איפוס״ מחזיר את התוכנית המקורית.</p>
      {(["admin", "teacher"] as Audience[]).map(who => <div key={who}><label className="input-label" htmlFor={`plan-${who}`}>{who === "admin" ? "משימות להנהלה" : "משימות למחנכי הכיתות"}{customised(who) ? " · ערוך" : ""}</label>
        <textarea id={`plan-${who}`} rows={6} value={drafts[who]} onChange={e => setDrafts(d => ({ ...d, [who]: e.target.value }))}/>
        <div className="golden-actions"><button className="secondary small-button" disabled={busy} onClick={() => save(who)}>שמירה</button>
          {customised(who) && <button className="text-button" disabled={busy} onClick={async () => { await action({ action: "plan", day, audience: who, items: null }); setDrafts(d => ({ ...d, [who]: defaultPlan(day, who).join("\n") })); }}>איפוס לתוכנית המקורית</button>}</div></div>)}
      <button className="text-button" onClick={() => setEditing(false)}>סגירת העריכה</button>
    </div>}
  </section>;
}
