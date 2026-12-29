/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, LockKeyhole, Printer, Radio, Trash2, Trophy, X, Zap } from "lucide-react";
import { request } from "@/lib/client";
import { csvCell, type TeacherData } from "@/lib/book";
import { buildClass, buildOne } from "@/lib/booklet-client";
import { classAverage, classRanking, minutesHe, MVP_CATEGORIES, splitSubmissionMedia } from "@/lib/rules";
import { KITOT, RUBRIC_HE, type Student, type Submission } from "@/lib/types";
import { TeacherGate } from "@/components/teacher-gate";
import { DailyPlan } from "@/components/daily-plan";
import { Mission } from "@/components/mission";
import { PRACTICE_STATION, STATIONS } from "@/lib/stations";
export default function Teacher() {
  const [data, setData] = useState<TeacherData | null>(null), [gate, setGate] = useState(false);
  const [filter, setFilter] = useState("all"), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [broadcast, setBroadcast] = useState(""), [shabbat, setShabbat] = useState(false);
  const [detail, setDetail] = useState<{ student: Student; submission?: Submission; practice?: NonNullable<TeacherData["practice"]>[number] } | null>(null), [score, setScore] = useState("");
  const [mvpStation, setMvpStation] = useState(1), [picked, setPicked] = useState<Record<string, boolean>>({});
  const [categories, setCategories] = useState<Record<string, string>>({}), [extraIds, setExtraIds] = useState<string[]>([]);
  const [notice, setNotice] = useState(""), [sendPush, setSendPush] = useState(false), [showAlerts, setShowAlerts] = useState(false);
  const [classTarget, setClassTarget] = useState<string>(KITOT[0]), [classMsg, setClassMsg] = useState(""), [classPush, setClassPush] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [bookletBusy, setBookletBusy] = useState<string | null>(null), [bookletMsg, setBookletMsg] = useState("");
  // Booklet status per student, shown inside that student's row. "ready" = built, waiting for the teacher to press save.
  const [rowStatus, setRowStatus] = useState<Record<string, { text: string; tone: "busy" | "ok" | "err" | "ready"; save?: () => Promise<void> }>>({});
  const setRow = (id: string, v: { text: string; tone: "busy" | "ok" | "err" | "ready"; save?: () => Promise<void> } | null) => setRowStatus(prev => { const n = { ...prev }; if (v) n[id] = v; else delete n[id]; return n; });
  const [classReady, setClassReady] = useState<{ kita: string; save: () => Promise<void> } | null>(null);
  const targetKita = data?.access?.kita ?? classTarget;
  const savedClassMessage = data?.classMessages?.find(m => m.kita === targetKita)?.message ?? "";
  useEffect(() => { setClassMsg(savedClassMessage); }, [savedClassMessage, targetKita]);
  const latestLoad = useRef(0);
  const refresh = useCallback(async () => {
    // A slow older load must never overwrite a newer one (it would hide a change that was just saved).
    const mine = ++latestLoad.current;
    try { const loaded = await request<TeacherData>("/api/teacher", undefined, undefined, true); if (mine === latestLoad.current) { setData(loaded); setGate(false); } }
    catch (e) {
      if (e instanceof Error && (e.message.includes("כניסת צוות") || e.message.includes("כניסת הצוות"))) setGate(true);
      else setError(e instanceof Error ? e.message : "הנתונים לא נטענו.");
    }
  }, []);
  useEffect(() => { void refresh(); const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 15000); return () => clearInterval(timer); }, [refresh]);
  useEffect(() => {
    if (data) { setBroadcast(data.settings.broadcast_message_he ?? ""); setShabbat(data.settings.shabbat_mode_active); }
  }, [data?.settings.broadcast_message_he, data?.settings.shabbat_mode_active]);
  async function action(input: unknown) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<{ push?: { sent: number; failed: number } | null; early_started?: number }>("/api/teacher", input, undefined, true);
      if (result.early_started !== undefined) {
        const phones = result.push ? (result.push.failed === -1 ? " שליחת ההתראה נכשלה." : ` התראה נשלחה ל־${result.push.sent} טלפונים${result.push.failed ? ` (${result.push.failed} לא התקבלו)` : ""}.`) : "";
        setNotice(result.early_started ? `המשחק הופעל עבור ${result.early_started} תלמידים.${phones} הוא יופיע להם בפעם הבאה שהם פותחים את האפליקציה.` : "אין תלמידים חדשים להפעיל להם את המשחק.");
      } else if (result.push) setNotice(result.push.failed === -1 ? "השינוי נשמר, אבל שליחת ההתראות נכשלה." : `ההתראה נשלחה ל־${result.push.sent} טלפונים${result.push.failed ? ` (${result.push.failed} לא התקבלו)` : ""}.`);
      await refresh();
    }
    catch (e) { setError(e instanceof Error ? e.message : "השינוי לא נשמר."); }
    finally { setBusy(false); }
  }
  async function rescoreAll() {
    setBusy(true); setError(""); setNotice("");
    try {
      let total = 0, left = 0;
      for (let i = 0; i < 25; i++) {
        const result = await request<{ rescore?: { done: number; remaining: number } | null }>("/api/teacher", { action: "rescore" }, undefined, true);
        total += result.rescore?.done ?? 0; left = result.rescore?.remaining ?? 0;
        if (!result.rescore || !left || !result.rescore.done) break;
      }
      setNotice(left ? `חושבו מחדש ${total} הגשות. נשארו ${left}, לחצו שוב.` : `חושבו מחדש ${total} הגשות לפי המחוון החדש.`);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "החישוב מחדש נכשל."); }
    finally { setBusy(false); }
  }
  if (gate) return <TeacherGate done={refresh}/>;
  // Preview: any station opens as students see it, without a code. Submitting is switched off.
  if (preview !== null && data) return <Mission key={`preview:${preview}`} user="preview" station={preview === 0 ? PRACTICE_STATION : STATIONS[preview - 1]}
    locked={false} onBack={() => setPreview(null)} onSaved={async () => {}} previewMessage="זו תצוגה מקדימה לצוות. ההגשה כבויה."/>;
  if (!data) return <main className="teacher-shell"><h1>מרחב הצוות</h1><p role="status">{error || "טוענים את תמונת המצב..."}</p><button className="secondary" onClick={refresh}>ניסיון נוסף</button><Link href="/" className="text-button">חזרה למסע</Link></main>;
  const students = data.students.filter(s => filter === "all" || s.kita === filter);
  const isAdmin = data.access?.role !== "class", myKita = data.access?.kita ?? null;
  const practiceDone = new Set((data.practice ?? []).map(p => p.student_id));
  const practiceMissing = students.filter(s => !practiceDone.has(s.id));
  const kitot = myKita ? KITOT.filter(k => k === myKita) : KITOT;
  const alerts = data.submissions.filter(s => s.teacher_flagged && students.some(student => student.id === s.student_id));
  function openAlert(alert: Submission) {
    const student = data!.students.find(s => s.id === alert.student_id);
    if (student) { setShowAlerts(false); setDetail({ student, submission: alert }); setScore(""); }
  }
  // One alert opens straight away; several open a short list showing who each one came from.
  function openAlerts() { if (alerts.length === 1) openAlert(alerts[0]); else setShowAlerts(true); }
  // MVP candidates: the three highest internal scores per class for the chosen station. Sensitive items are never suggested.
  // The teacher can also add any other student, for awards that are not about the top score (bravest answer, funniest caption).
  const hereAll = data.submissions.filter(s => s.station_number === mvpStation);
  // A student with no entry at all is given a stand-in entry (id "new:<student>"), so the teacher can still recognise them.
  const entryFor = (studentId: string): Submission => hereAll.find(s => s.student_id === studentId) ?? {
    id: `new:${studentId}`, student_id: studentId, station_number: mvpStation, source_citation_text: "", source_own_words_text: "", answers: {}, takeaway_text: "",
    photo_web_url: "", photo_print_url: "", photo_caption: "", ai_gatekeeper_passed: false, ai_headline_he: null, ai_praise_he: null, ai_missing_prompts: [],
    xp_earned: 0, status: "draft", is_first_wave: false, is_stop_mvp: false, trivia_solved: false, teacher_flagged: false, flag_reason_he: null, best_quote_he: null
  };
  const candidatesByClass = kitot.map(kita => {
    const members = data.students.filter(s => s.kita === kita).sort((a, b) => a.full_name.localeCompare(b.full_name, "he"));
    const ids = new Set(members.map(s => s.id));
    const mine = hereAll.filter(s => ids.has(s.student_id));
    const scored = mine.filter(s => s.ai_gatekeeper_passed && !s.teacher_flagged && s.quality_score != null).sort((a, b) => (b.quality_score ?? 0) - (a.quality_score ?? 0));
    const top = scored.slice(0, 3);
    const rows = [...top];
    for (const s of mine) if (!rows.includes(s) && s.is_stop_mvp) rows.push(s);
    for (const id of extraIds) if (ids.has(id) && !rows.some(r => r.student_id === id)) rows.push(entryFor(id));
    // Every student in the class can be chosen, whatever their score and even if they have not submitted.
    const others = members.filter(m => !rows.some(r => r.student_id === m.id)).map(student => ({ student, entry: mine.find(s => s.student_id === student.id) }));
    return { kita, rows, others };
  });
  const isPicked = (s: Submission) => picked[s.id] ?? s.is_stop_mvp;
  const catOf = (s: Submission) => categories[s.id] ?? s.mvp_category ?? "";
  const changes = candidatesByClass.flatMap(c => c.rows).filter(s => isPicked(s) !== s.is_stop_mvp || (isPicked(s) && s.is_stop_mvp && catOf(s) !== (s.mvp_category ?? "")));
  const pickedCount = candidatesByClass.flatMap(c => c.rows).filter(isPicked).length;
  // An MVP always needs a category chosen by the teacher. Nothing is chosen or labelled automatically.
  const missingCategory = changes.filter(s => isPicked(s) && !catOf(s));
  async function saveMvp() {
    const award = changes.filter(isPicked), remove = changes.filter(s => !isPicked(s) && !s.id.startsWith("new:")).map(s => s.id);
    for (const category of new Set(award.map(catOf))) {
      const group = award.filter(s => catOf(s) === category);
      await action({ action: "mvp", award: true, category: category || null, station_number: mvpStation,
        submission_ids: group.filter(s => !s.id.startsWith("new:")).map(s => s.id), new_students: group.filter(s => s.id.startsWith("new:")).map(s => s.student_id) });
    }
    if (remove.length) await action({ action: "mvp", submission_ids: remove, award: false });
    setPicked({}); setCategories({}); setExtraIds([]);
  }
  const goldenUntil = data.settings.golden_until ? new Date(data.settings.golden_until) : null;
  const goldenLeft = goldenUntil && !Number.isNaN(goldenUntil.getTime()) ? Math.ceil((goldenUntil.getTime() - Date.now()) / 60000) : 0;
  const goldenEnds = goldenUntil && goldenLeft > 0 ? goldenUntil.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jerusalem" }) : "";
  const raceRows = (() => {
    const classes = (data.class_xp ?? []).map(c => ({ kita: c.kita, xp: c.xp, total: c.total }));
    return classRanking(classes).map(k => classes.find(c => c.kita === k)!);
  })();
  const raceMax = Math.max(0, ...raceRows.map(c => classAverage(c)));
  const firstCracker = (n: number) => data.codeCracks?.find(c => c.station_number === n)?.kita;
  const summary = detail && data.summaries.find(s => s.student_id === detail.student.id);
  const scoreOf = (studentId: string, n: number) => data.submissions.find(u => u.student_id === studentId && u.station_number === n)?.quality_score ?? null;
  const average = (studentId: string) => {
    const values = Array.from({ length: 10 }, (_, i) => scoreOf(studentId, i + 1)).filter((x): x is number => x !== null);
    return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
  };
  const tier = (score: number | null | undefined) => score == null ? "" : score >= 80 ? "score-high" : score >= 60 ? "score-mid" : "score-low";
  function exportCsv() {
    if (!data) return;
    const header = ["שם", "כיתה", "תרגול", "נקודות", ...Array.from({ length: 10 }, (_, i) => `תחנה ${i+1}`),
      ...Array.from({ length: 10 }, (_, i) => `ציון תחנה ${i+1}`), "ממוצע תחנות",
      ...Object.values(RUBRIC_HE), "ציון מוצע", "ציון מחנך"];
    const rows = students.map(s => {
      const final = data.summaries.find(f => f.student_id === s.id);
      return [s.full_name, s.kita, practiceDone.has(s.id) ? "בוצע" : "טרם בוצע", s.xp_points, ...Array.from({ length: 10 }, (_, i) => {
        const submission = data.submissions.find(u => u.student_id === s.id && u.station_number === i + 1);
        return submission?.ai_gatekeeper_passed ? "הושלם" : submission?.status === "needs_fix" ? "להשלמה" : "טרם הוגש";
      }), ...Array.from({ length: 10 }, (_, i) => scoreOf(s.id, i + 1) ?? ""), average(s.id) ?? "",
      ...Object.keys(RUBRIC_HE).map(key => final?.ai_rubric_score?.[key] ?? ""),
      final?.ai_rubric_score ? Object.values(final.ai_rubric_score).reduce((a,b) => a+b, 0) : "", final?.teacher_final_score ?? ""];
    });
    const blob = new Blob(["\uFEFF" + [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "bishvil-yisrael-gradebook.csv"; a.click(); URL.revokeObjectURL(url);
  }
  // Booklets: one PowerPoint file per student, or a ZIP for a class. Only completed chapters are printed.
  const doneCount = (studentId: string) => data.submissions.filter(u => u.student_id === studentId && u.ai_gatekeeper_passed && !u.teacher_flagged).length;
  async function makeBooklet(student: Student, regenerate = false) {
    setBookletBusy(student.id); setRow(student.id, { text: "מפיקים חוברת… זה לוקח כדקה, אל תסגרו את הדף.", tone: "busy" }); setError("");
    try {
      const built = await buildOne(student, regenerate);
      const at = new Date().toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
      const save = async () => { if (await built.save()) setRow(student.id, { text: `נשמרה ✓ (הופקה ב־${at})`, tone: "ok", save }); };
      setRow(student.id, { text: `החוברת מוכנה (הופקה ב־${at}, לפי התשובות של התלמיד ברגע הזה).`, tone: "ready", save });
    }
    catch (e) { setRow(student.id, { text: e instanceof Error ? e.message : "הפקת החוברת נכשלה.", tone: "err" }); }
    finally { setBookletBusy(null); }
  }
  async function makeClassBooklets(kita: string) {
    const people = data!.students.filter(s => s.kita === kita && doneCount(s.id) > 0).sort((a, b) => a.full_name.localeCompare(b.full_name, "he"));
    if (!people.length) { setError(`אין ב${kita} תלמידים עם משימות שהושלמו.`); return; }
    setBookletBusy(`class:${kita}`); setError(""); setClassReady(null); setBookletMsg(`מפיקים חוברות ${kita} (${people.length} תלמידים, זה לוקח כמה דקות — אל תסגרו את הדף)…`);
    try {
      const result = await buildClass(people, kita, (done, total, name) => setBookletMsg(done < total ? `מפיקים חוברות ${kita}: ${done + 1} מתוך ${total} · ${name}` : "מסיימים את קובץ ה־ZIP…"));
      const failedNote = result.failed.length ? ` לא הופקו (${result.failed.length}): ${result.failed.map(f => `${f.name} — ${f.reason}`).join(" | ")}` : "";
      setBookletMsg(`${result.made} חוברות מוכנות.${failedNote}`);
      if (result.save) { const save = async () => { if (await result.save!()) setBookletMsg(`${result.made} חוברות נשמרו ב־ZIP.${failedNote}`); }; setClassReady({ kita, save }); }
    } catch (e) { setBookletMsg(""); setError(e instanceof Error ? e.message : "הפקת החוברות נכשלה."); }
    finally { setBookletBusy(null); }
  }
  return <main className="teacher-shell">
    <header className="teacher-header"><div><Link href="/" className="text-button">← למסע התלמידים</Link><span className="section-eyebrow">אמי״ת מודיעין · {isAdmin ? "הנהלה · כל השכבה" : `מחנכ/ת ${myKita}`} · מתעדכן כל 15 שניות</span><h1>{isAdmin ? "רואים את כולם." : `רואים את ${myKita}.`}</h1></div>
      <button className="secondary small-button" onClick={async () => {
        try { await request("/api/teacher/session", undefined, "DELETE", true); setData(null); setGate(true); }
        catch (e) { setError(e instanceof Error ? e.message : "היציאה נכשלה."); }
      }}><LockKeyhole size={14}/> {isAdmin ? "יציאה" : "יציאה / החלפת כיתה"}</button>
    </header>
    {error && <p className="error-banner" role="alert">{error}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {bookletMsg && <p className="notice" role="status">{bookletMsg}{classReady && <> <button className="secondary" onClick={() => classReady.save().catch(e => setError(e instanceof Error ? e.message : "השמירה נכשלה."))}>הורדת ה־ZIP של {classReady.kita}</button></>}</p>}
    <DailyPlan data={data} action={action} busy={busy}/>
    <section className="enrolled-banner" aria-label="מספר התלמידים שנרשמו">
      <div><strong className="telemetry">{students.length}</strong><span>{isAdmin ? (filter === "all" ? "תלמידים נרשמו בכל השכבה" : `תלמידים נרשמו ב${filter}`) : `תלמידים נרשמו ב${myKita}`}</span></div>
      {isAdmin && <ul>{KITOT.map(k => <li key={k}><b>{data.students.filter(s => s.kita === k).length}</b> {k}</li>)}</ul>}
      <div className="practice-line"><b>{students.length - practiceMissing.length} מתוך {students.length}</b> ביצעו את תחנת התרגול (שם ותמונה נשמרו){practiceMissing.length > 0 && <details><summary>מי עוד לא ביצע ({practiceMissing.length})</summary><p>{practiceMissing.map(s => isAdmin ? `${s.full_name} (${s.kita})` : s.full_name).join(" · ")}</p></details>}</div>
    </section>
    <section className="teacher-stats"><div><strong className="telemetry">{students.length}</strong><span>תלמידים במסע</span></div><div><strong className="telemetry">{data.submissions.filter(u => u.ai_gatekeeper_passed && students.some(s => s.id === u.student_id)).length}</strong><span>משימות הושלמו</span></div><button type="button" className={`stat-link ${alerts.length ? "has-alerts" : ""}`} disabled={!alerts.length} aria-label={`${alerts.length} פניות לתשומת לב. לחיצה פותחת אותן`} onClick={() => openAlerts()}><strong className="telemetry">{alerts.length}</strong><span>פניות לתשומת לב{alerts.length ? " · לחצו לצפייה" : ""}</span></button></section>
    <div className="teacher-actions">{isAdmin && <><label htmlFor="filter-kita" className="sr-only">סינון לפי כיתה</label><select id="filter-kita" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">כל השכבה</option>{KITOT.map(k => <option key={k}>{k}</option>)}</select></>}
      <button className="secondary" onClick={exportCsv}><Download size={16}/> גיליון ציונים · CSV לאקסל</button>{(isAdmin ? (filter === "all" ? [...KITOT] : [filter]) : [myKita]).filter(Boolean).map(k => <a key={k} className="secondary" href={`/api/teacher/photos?kita=${encodeURIComponent(String(k))}&kind=print`} download><Download size={16}/> תמונות {k} · ZIP להדפסה</a>)}{(isAdmin ? (filter === "all" ? [...KITOT] : [filter]) : [myKita]).filter(Boolean).map(k => <button key={`bk-${k}`} className="secondary" disabled={!!bookletBusy} onClick={() => makeClassBooklets(String(k))}><Printer size={16}/> חוברות {k} · ZIP</button>)}<a className="secondary" href="/api/teacher/booklet/fonts" download><Download size={16}/> גופנים לחוברת (להתקנה פעם אחת)</a>{isAdmin && <Link className="secondary" href="/admin/print-book"><Printer size={16}/> עריכת ספר השכבה</Link>}{isAdmin && <Link className="secondary" href="/teacher/photos"><Download size={16}/> בחירת תמונות לספר השכבה</Link>}{isAdmin && <button className="secondary" disabled={busy} onClick={rescoreAll}>חישוב מחדש של ציוני התחנות</button>}<button className="text-button" onClick={refresh}>רענון עכשיו</button>
    </div>
    <div className="table-wrap"><table><caption className="sr-only">מצב המשימות והציונים לפי תלמיד ותחנה</caption><thead><tr><th>תלמיד</th><th>כיתה</th><th>תרגול</th>{Array.from({ length: 10 }, (_, i) => <th key={i}>תחנה {i+1}</th>)}<th>ממוצע</th><th>יומן מסכם</th><th>חוברת</th></tr></thead>
      <tbody>{students.map(student => <tr key={student.id}><td>{student.full_name}{isAdmin && <button type="button" className="text-button delete-student" disabled={busy} aria-label={`מחיקת החשבון של ${student.full_name}`} onClick={() => { if (window.confirm(`למחוק לצמיתות את ${student.full_name} (${student.kita})?\nכל ההגשות, התמונות והנקודות שלו יימחקו ואי אפשר לשחזר.`)) void action({ action: "delete_students", student_ids: [student.id] }); }}><Trash2 size={13}/></button>}</td><td>{student.kita}</td><td className="practice-cell">{practiceDone.has(student.id) ? <button type="button" className="status-passed" aria-label={`${student.full_name}, תחנת תרגול: הושלם. לחיצה לעיון`} onClick={() => { setDetail({ student, practice: data.practice?.find(p => p.student_id === student.id) }); setScore(""); }}>✓</button> : <span aria-label="התרגול טרם הושלם">—</span>}</td>{Array.from({ length: 10 }, (_, i) => {
        const submission = data.submissions.find(s => s.student_id === student.id && s.station_number === i + 1);
        const passed = submission?.status === "passed", score = submission?.quality_score;
        return <td className="matrix-cell" key={i}><button className={`status-${submission?.status ?? "draft"} ${passed ? tier(score) : ""}`} aria-label={`${student.full_name}, תחנה ${i+1}: ${passed ? (score != null ? `הושלם, ציון ${score}` : "הושלם, ממתין לציון") : submission?.status === "needs_fix" ? "להשלמה" : "טרם הוגש"}`}
          onClick={() => { setDetail({ student, submission }); setScore(""); }}>{passed ? (score ?? "…") : submission?.status === "needs_fix" ? "!" : "—"}</button></td>;
      })}<td className={`avg-cell ${tier(average(student.id))}`}>{average(student.id) ?? "—"}</td><td><button className="text-button" onClick={() => { setDetail({ student }); setScore(""); }}>{data.summaries.some(s => s.student_id === student.id) ? "מחוון ועריכה" : "טרם הוגש"}</button></td><td><button className="text-button" disabled={!!bookletBusy || doneCount(student.id) === 0} title={`${doneCount(student.id)} תחנות הושלמו`} onClick={() => makeBooklet(student)}>{bookletBusy === student.id ? "מפיקים…" : `הפק חוברת (${doneCount(student.id)}/10)`}</button>{rowStatus[student.id] && <span className={`booklet-status ${rowStatus[student.id].tone}`} role="status">{rowStatus[student.id].text}{rowStatus[student.id].save && <> <button className="secondary small-button" onClick={() => rowStatus[student.id].save!().catch(e => setRow(student.id, { text: e instanceof Error ? e.message : "השמירה נכשלה.", tone: "err" }))}>הורדה</button> <button className="text-button" disabled={!!bookletBusy} title="כותב את הפרקים מחדש לפי התשובות העדכניות" onClick={() => makeBooklet(student, true)}>הפק מחדש</button></>}</span>}</td></tr>)}</tbody></table>
      {!students.length && <p className="panel muted">אין עדיין תלמידים בכיתה שנבחרה.</p>}
    </div>
    <p className="small muted">המספר בכל תא הוא ציון פנימי 0–100 מהדירוג האוטומטי, שנראה לצוות בלבד. ״…״ = הוגש וממתין לציון (לוקח כמה שניות). ירוק 80 ומעלה · צהוב 60–79 · כתום מתחת ל־60.</p>
    <section className="panel mvp-panel"><span className="section-eyebrow lime">הכרה אחרי התחנה</span><h2>בחירת MVP</h2>
      <p className="small muted">לפי הציון הפנימי מוצעים עד שלושה מועמדים בכל כיתה. אתה מחליט: מסמנים את מי להכיר, בוחרים על מה (למשל ״התשובה הכי אמיצה״), ולוחצים שמירה. בכל כיתה אפשר גם להוסיף כל תלמיד אחר שהגיש, לפי שיקול דעתך ולא לפי הציון (הכפתור הבולט בראש כל כיתה). התלמידים יראו מסך הפתעה בפעם הבאה שייכנסו לאפליקציה. תוכן שסומן כרגיש לא מוצע אוטומטית, אבל אפשר להוסיף אותו ידנית.</p>
      <label htmlFor="mvp-station" className="input-label">תחנה</label>
      <select id="mvp-station" value={mvpStation} onChange={e => { setMvpStation(Number(e.target.value)); setPicked({}); setCategories({}); setExtraIds([]); }}>{data.stations.map(s => <option key={s.station_number} value={s.station_number}>תחנה {s.station_number} · {s.title_he}</option>)}</select>
      <div className="mvp-bar"><span><strong>נבחרו {pickedCount} תלמידים</strong><span className="small muted"> · בתחנה {mvpStation}. שום דבר לא נבחר אוטומטית</span></span>
        <button className="primary" disabled={busy || !changes.length || !!missingCategory.length} onClick={saveMvp}>{missingCategory.length ? `בחרו על מה לכל MVP (${missingCategory.length})` : changes.length ? `שמירה (${changes.length} שינויים)` : "אין שינויים לשמירה"}</button></div>
      {candidatesByClass.map(({ kita, rows, others }) => <div className="mvp-class" key={kita}>
        <div className="mvp-class-head"><h3>{kita}</h3><span className="small muted">{rows.length ? `${rows.length} מועמדים` : "אין מועמדים"} · {rows.filter(isPicked).length} נבחרו</span></div>
        {!!others.length && <select className="mvp-add" aria-label={`הוספת תלמיד מ${kita} לפי שיקול דעתך`} value="" onChange={e => { const id = e.target.value; if (id) { setExtraIds(x => [...x, id]); setPicked(p => ({ ...p, [entryFor(id).id]: true })); } }}>
          <option value="">+ הוספת תלמיד אחר מ{kita}</option>{others.map(({ student, entry }) => <option key={student.id} value={student.id}>{student.full_name}{entry?.ai_gatekeeper_passed ? ` · ציון ${entry.quality_score ?? "—"}${entry.teacher_flagged ? " · ⚠ סומן לתשומת לב" : ""}` : " · טרם הגיש בתחנה הזאת"}</option>)}</select>}
        {!rows.length && <p className="mvp-empty">עדיין אין הגשות מדורגות בכיתה הזאת. אפשר להוסיף תלמיד ידנית.</p>}
        {rows.map(s => {
          const student = data.students.find(x => x.id === s.student_id);
          const snippet = (s.best_quote_he || s.takeaway_text || "").slice(0, 140);
          const synthetic = s.id.startsWith("new:");
          const on = isPicked(s);
          return <div className={`mvp-row-wrap${on ? " on" : ""}`} key={s.id}><label className="mvp-row"><input type="checkbox" checked={on} onChange={e => setPicked(p => ({ ...p, [s.id]: e.target.checked }))}/>
            <span className="mvp-score telemetry">{s.quality_score ?? (s.ai_gatekeeper_passed ? "…" : "—")}<small>ציון AI</small></span>
            <span className="mvp-body"><strong>{student?.full_name}{on && <span className="mvp-pill">MVP</span>}</strong><span className="small muted">{snippet ? `״${snippet}״` : "טרם הגיש בתחנה הזאת"}</span></span>
            {!synthetic && <button type="button" className="text-button" onClick={event => { event.preventDefault(); if (student) setDetail({ student, submission: s }); }}>עיון</button>}</label>
            {on && <label className="mvp-cat"><span>על מה?</span><select className={`mvp-category${catOf(s) ? "" : " missing"}`} aria-label={`על מה ${student?.full_name} מקבל MVP`} value={catOf(s)} onChange={e => setCategories(c => ({ ...c, [s.id]: e.target.value }))}>
              <option value="">בחרו קטגוריה…</option>{MVP_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>}
          </div>;
        })}
      </div>)}
    </section>
    <section className="panel preview-panel"><div className="section-eyebrow">לצוות בלבד</div><h2>תצוגה מקדימה של התחנות</h2>
      <p className="small muted">פותחים כל תחנה כפי שהתלמידים רואים אותה, בלי קוד. אפשר למלא ולבדוק, אבל ההגשה כבויה ושום דבר לא נשמר אצל התלמידים.</p>
      <p className="small">תחנת תרגול: {data.practice?.length ?? 0} מתוך {students.length} תלמידים כבר שלחו תמונה ושם.</p>
      <div className="unlock-grid"><button type="button" onClick={() => setPreview(0)}>תחנת תרגול</button>
        {STATIONS.map(stop => <button type="button" key={stop.station_number} onClick={() => setPreview(stop.station_number)}>תחנה {stop.station_number} · {stop.title_he}</button>)}</div>
    </section>
    <div className="teacher-controls"><section className="panel race-board"><span className="section-eyebrow"><Trophy size={15}/> מירוץ הכיתות</span><h2>ממוצע XP לתלמיד עכשיו</h2>
      <p className="small muted">הכיתה עם ממוצע ה־XP הגבוה ביותר לתלמיד זוכה בפרס כיתתי בסוף המסע. הדירוג לפי ממוצע הנקודות של הכיתה, כך שגודל הכיתה לא משפיע.</p>
      <ol className="race-rows">{raceRows.map((c, i) => <li key={c.kita} className={i === 0 && c.xp > 0 ? "first" : ""}><b className="race-rank">{i + 1}</b><span className="race-name">{c.kita}</span><span className="race-bar"><i style={{ width: `${raceMax ? Math.max(c.xp ? 3 : 0, Math.round(classAverage(c) / raceMax * 100)) : 0}%` }}/></span><span className="race-xp">{Math.round(classAverage(c)).toLocaleString("he-IL")}<small>ממוצע XP לתלמיד · סה״כ {c.xp.toLocaleString("he-IL")} · {c.total} תלמידים</small></span></li>)}</ol>
      {isAdmin && <><p className="small">{data.settings.race_teaser_at ? `התראת המירוץ נשלחה לאחרונה: ${new Date(data.settings.race_teaser_at).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", hour12: false })}` : "התראת המירוץ עוד לא נשלחה."}</p>
      <button className="primary" disabled={busy} onClick={() => { if (window.confirm("לשלוח עכשיו את התראת מירוץ הכיתות לכל התלמידים?")) void action({ action: "race_teaser" }); }}>שליחת התראת מירוץ הכיתות</button></>}
    </section>
    {isAdmin && <><section className="panel"><div className="section-eyebrow">קצב המסע בידיים שלך</div><h2>פתיחת תחנות</h2><p className="small muted">רק הנהלה פותחת תחנות. לחיצה על תחנה פותחת אותה לכולם. הקוד בן 4 הספרות שליד כל תחנה פותח אותה בטלפון בודד. הרמז לקוד מוסתר מהתלמידים עד שתלחצו ״הצגת הרמז לתלמידים״ ליד התחנה. חלון הגל הראשון לא מתאפס בפתיחה חוזרת.</p>
      <div className="unlock-grid">{data.stations.map(s => <div className="unlock-cell" key={s.station_number}><button disabled={busy} onClick={() => action({ action: "unlock", station_number: s.station_number })}><span>תחנה {s.station_number} · {s.is_locked ? "פתיחה" : "פתוחה"}</span><code>{s.unlock_code}</code>{firstCracker(s.station_number) && <small className="cracker">⚡ ראשונה לפתוח בקוד: {firstCracker(s.station_number)}</small>}</button>{s.is_locked && <button type="button" className={`clue-toggle ${s.clue_released ? "on" : ""}`} aria-pressed={Boolean(s.clue_released)} disabled={busy} onClick={() => action({ action: "clue", station_number: s.station_number, released: !s.clue_released })}>{s.clue_released ? "🔎 הרמז מוצג לתלמידים · להסתיר" : "🔎 הצגת הרמז לתלמידים"}</button>}</div>)}</div>
    </section><section className="panel"><span className="section-eyebrow"><Zap size={15}/> הפתעה לכולם</span><h2>שעת זהב</h2>
      <p className="small muted">בזמן שעת זהב כל הגשה מקבלת 100 נקודות נוספות (כפול על הנקודות הבסיסיות), ובאפליקציה מופיע שעון סופר. ההפעלה שולחת גם התראה לטלפונים שהפעילו התראות. אפשר להפעיל בהפתעה פעם או פעמיים בשבוע.</p>
      <p className="small">{goldenLeft > 0 ? <strong>פעילה עכשיו · נשארו כ־{minutesHe(goldenLeft)} · עד {goldenEnds} שעון ישראל</strong> : data.settings.golden_until ? <>לא פעילה כרגע. <small className="muted">(בשרת: {String(data.settings.golden_until)})</small></> : "לא פעילה כרגע."}</p>
      <div className="golden-actions">{[15, 30, 60, 270].map(m => <button key={m} className="secondary small-button" disabled={busy} onClick={() => action({ action: "golden", minutes: m })}>הפעלה ל־{minutesHe(m)}</button>)}
        {goldenLeft > 0 && <button className="text-button" disabled={busy} onClick={() => action({ action: "golden", minutes: 0 })}>ביטול</button>}</div>
    </section><section className="panel"><span className="section-eyebrow"><Radio size={15}/> בקשר עם כל השכבה</span><h2>הודעה לכל השכבה</h2><label htmlFor="broadcast" className="sr-only">הודעה לתלמידים</label><input id="broadcast" value={broadcast} onChange={e => setBroadcast(e.target.value)} maxLength={500} placeholder="הודעה קצרה שתופיע אצל כולם"/>
      <label className="check-label"><input type="checkbox" checked={sendPush} onChange={e => setSendPush(e.target.checked)}/> שליחת התראה גם לטלפונים ({data.subscribers ?? 0} תלמידים הפעילו התראות)</label>
      <label className="check-label"><input type="checkbox" checked={shabbat} onChange={e => setShabbat(e.target.checked)}/> מצב שבת ידני — נועל כתיבה ובדיקות</label><p className="small muted">הנעילה האוטומטית: 18.12 ב־16:00 עד 19.12 ב־18:00 לפי שעון ישראל. לא ניתן לבטל אותה דרך המתג.</p>
      <button className="primary" style={{ marginTop: 20 }} disabled={busy} onClick={async () => { await action({ action: "settings", shabbat_mode_active: shabbat, broadcast_message_he: broadcast, send_push: sendPush && Boolean(broadcast.trim()) }); setSendPush(false); }}>{sendPush ? "שמירה, שידור ושליחת התראה" : "שמירת הגדרות ושידור"}</button>
    </section></>}
    <section className="panel"><span className="section-eyebrow"><Radio size={15}/> לעודד את הכיתה</span><h2>הודעה לכיתה</h2>
      <p className="small muted">{isAdmin ? "הנהלה יכולה לשלוח לכל כיתה בנפרד." : `ההודעה תופיע רק אצל תלמידי ${myKita}.`} אפשר לעודד, להודות, או לאתגר: ״אנחנו במקום השני, מי מסיים ראשון?״ ההודעה נשארת על המסך עד שמוחקים אותה.</p>
      {isAdmin && <><label htmlFor="class-target" className="input-label">כיתה</label><select id="class-target" value={classTarget} onChange={e => setClassTarget(e.target.value)}>{KITOT.map(k => <option key={k}>{k}</option>)}</select></>}
      <label htmlFor="class-msg" className="sr-only">הודעה לכיתה</label><input id="class-msg" value={classMsg} onChange={e => setClassMsg(e.target.value)} maxLength={500} placeholder={`הודעה קצרה לתלמידי ${targetKita}`}/>
      <label className="check-label"><input type="checkbox" checked={classPush} onChange={e => setClassPush(e.target.checked)}/> שליחת התראה גם לטלפונים של הכיתה</label>
      <div className="golden-actions" style={{ marginTop: 16 }}><button className="primary" disabled={busy} onClick={async () => { await action({ action: "class_message", kita: targetKita, message: classMsg, send_push: classPush && Boolean(classMsg.trim()) }); setClassPush(false); }}>{classPush ? "שליחה והתראה" : "שליחה לכיתה"}</button>
        {!!savedClassMessage && <button className="text-button" disabled={busy} onClick={async () => { setClassMsg(""); await action({ action: "class_message", kita: targetKita, message: "", send_push: false }); }}>מחיקת ההודעה</button>}</div>
    </section></div>
    <section className="panel" style={{ marginTop: 24 }}><span className="section-eyebrow orange">לעיני הצוות בלבד</span><h2>תשומת לב אישית</h2><p className="small muted">סימון אוטומטי אינו אבחנה. עיינו בהקשר ופנו לתלמיד ברגישות. תוכן שסומן לא נכנס אוטומטית לספר, גם לאחר טיפול בהתראה.</p>
      {alerts.map(alert => <article className="alert-card clickable" key={alert.id} onClick={() => openAlert(alert)}><strong>{data.students.find(s => s.id === alert.student_id)?.full_name} · {data.students.find(s => s.id === alert.student_id)?.kita} · תחנה {alert.station_number}</strong><p>{alert.flag_reason_he}</p><button className="text-button" onClick={event => { event.stopPropagation(); openAlert(alert); }}>עיון במשימה</button><button className="secondary small-button" disabled={busy} onClick={event => { event.stopPropagation(); void action({ action: "resolve", submission_id: alert.id }); }}>סימון כטופל</button></article>)}
      {!alerts.length && <p className="small muted">אין כרגע התראות פתוחות.</p>}
    </section>
    {showAlerts && <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="alerts-title">
      <button className="close icon-button" aria-label="סגירה" onClick={() => setShowAlerts(false)}><X/></button>
      <span className="section-eyebrow orange">לעיני הצוות בלבד</span><h2 id="alerts-title">פניות לתשומת לב</h2>
      {alerts.map(alert => { const student = data.students.find(s => s.id === alert.student_id); return <button type="button" className="alert-row" key={alert.id} onClick={() => openAlert(alert)}>
        <strong>{student?.full_name} · {student?.kita} · תחנה {alert.station_number}</strong><span className="small muted">{alert.flag_reason_he}</span></button>; })}
      {!alerts.length && <p className="small muted">אין כרגע התראות פתוחות.</p>}
    </section></div>}
    {detail && <div className="modal-backdrop"><section className="modal submission-detail" role="dialog" aria-modal="true" aria-labelledby="student-detail">
      <button className="close icon-button" aria-label="סגירה" onClick={() => setDetail(null)}><X/></button><span className="section-eyebrow">{detail.student.kita} · עיון אישי</span><h2 id="student-detail">{detail.student.full_name}</h2>
      {detail.submission?.teacher_flagged && <p className="alert-reason" role="note">⚠ סומן לתשומת לב: {detail.submission.flag_reason_he}</p>}
      {detail.practice ? <><h3>תחנת תרגול</h3>
        <p className="field-value">✓ הושלם. התרגול לא מקבל ציון.</p>
        <strong>{PRACTICE_STATION.prompt_questions[0].label}</strong><p className="field-value">{detail.practice.answers?.q1 || "—"}</p>
        {detail.practice.photo_web_url ? <img src={detail.practice.photo_web_url} alt="תמונת התרגול"/> : <p className="muted">לא נשמרה תמונה.</p>}
      </> : detail.submission ? <><h3>תחנה {detail.submission.station_number}</h3>
        <p className="field-value">ציון פנימי: <strong>{detail.submission.quality_score ?? "ממתין לציון"}</strong>{detail.submission.best_quote_he ? <><br/>ציטוט נבחר לספר: ״{detail.submission.best_quote_he}״</> : null}</p>
        {!STATIONS.find(s => s.station_number === detail.submission!.station_number)?.no_source && <><p className="field-value">{detail.submission.source_citation_text}</p><strong>במילים שלו</strong><p className="field-value">{detail.submission.source_own_words_text}</p></>}
        {Object.entries(detail.submission.answers).map(([key, value]) => <div key={key}><strong>{data.stations.find(s => s.station_number === detail.submission!.station_number)?.prompt_questions.find(q => q.id === key)?.label ?? (key.startsWith("extra_note_") ? `הסבר לתמונה נוספת ${Number(key.slice(11)) + 1}` : key)}</strong><p className="field-value">{value}</p></div>)}
        <strong>תובנה אישית</strong><p className="field-value">{detail.submission.takeaway_text}</p>{detail.submission.photo_web_url && <img src={detail.submission.photo_web_url} alt={detail.submission.photo_caption}/>}<p className="field-value">{detail.submission.photo_caption}</p>
        {(() => {
          const st = STATIONS.find(s => s.station_number === detail.submission!.station_number);
          if (!st) return null;
          const media = splitSubmissionMedia(st, detail.submission!);
          return media.extras.length ? <><strong>תמונות נוספות</strong><div className="teacher-photos">{media.extras.map((url, i) => <img key={i} src={url} alt={`תמונה נוספת ${i + 1}`}/>)}</div></> : null;
        })()}
      </> : summary ? <>{Object.entries(RUBRIC_HE).map(([key, label]) => <p key={key}>{label}: <strong>{summary.ai_rubric_score?.[key] ?? "—"}</strong></p>)}<p className="field-value">{summary.ai_overall_feedback_he}</p>
        <p>ציון מחנך: {summary.teacher_final_score ?? "טרם נקבע"}</p><label htmlFor="override" className="input-label">עדכון ציון סופי · 0–100</label><input id="override" type="number" min={0} max={100} step={1} value={score} onChange={e => setScore(e.target.value)}/>
        <button className="primary" disabled={busy || score === "" || !Number.isInteger(Number(score)) || Number(score) < 0 || Number(score) > 100} onClick={() => action({ action: "score", student_id: detail.student.id, score: Number(score) })}>שמירת ציון מחנך</button>
        {Object.entries(summary).filter(([key, value]) => key.startsWith("q") && typeof value === "string").map(([key, value]) => <p className="field-value" key={key}>{String(value)}</p>)}
      </> : <p className="muted">אין עדיין הגשה לעיון.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </section></div>}
  </main>;
}
