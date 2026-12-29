/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
// Photo picker for the grade book: go station by station, mark each photo ✓ use / ★ lead / ✕ not for the book.
// Marks are saved on the server as you click, so they can be read back later and used to lay out the book.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { request } from "@/lib/client";
import { KITOT } from "@/lib/types";
import { TeacherGate } from "@/components/teacher-gate";

type Pick = "use" | "hero" | "no";
type Item = { id: string; student: string; kita: string; caption: string; side: boolean; thumb: string; full: string; pick: Pick | null };
type Counts = Record<string, { use: number; hero: number; no: number }>;
const LABEL: Record<Pick, string> = { use: "✓ בספר", hero: "★ ראשית", no: "✕ לא" };
const FILTERS = [["all", "הכול"], ["todo", "טרם נבדקו"], ["use", "✓ בספר"], ["hero", "★ ראשית"], ["no", "✕ לא"]] as const;
type Filter = (typeof FILTERS)[number][0];

export default function PhotoPicker() {
  const [authorized, setAuthorized] = useState(false), [gate, setGate] = useState(false), [error, setError] = useState("");
  const [station, setStation] = useState(1), [items, setItems] = useState<Item[]>([]), [loading, setLoading] = useState(false);
  const [counts, setCounts] = useState<Counts>({}), [kita, setKita] = useState("all"), [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);

  const check = useCallback(async () => {
    try { await request("/api/teacher", undefined, undefined, true); setAuthorized(true); setGate(false); }
    catch (e) {
      if (e instanceof Error && (e.message.includes("כניסת צוות") || e.message.includes("כניסת הצוות"))) setGate(true);
      else setError(e instanceof Error ? e.message : "האימות נכשל.");
    }
  }, []);
  useEffect(() => { void check(); }, [check]);

  const loadCounts = useCallback(async () => {
    try { setCounts((await request<{ stations: Counts }>("/api/teacher/photo-picks?summary=1", undefined, undefined, true)).stations); } catch { /* badges are optional */ }
  }, []);
  useEffect(() => { if (authorized) void loadCounts(); }, [authorized, loadCounts]);
  useEffect(() => {
    if (!authorized) return;
    let stale = false;
    setLoading(true); setError(""); setItems([]);
    request<{ items: Item[] }>(`/api/teacher/photo-picks?station=${station}`, undefined, undefined, true)
      .then(r => { if (!stale) setItems(r.items); })
      .catch(e => { if (!stale) setError(e instanceof Error ? e.message : "טעינת התמונות נכשלה."); })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [authorized, station]);

  const shown = useMemo(() => items.filter(i =>
    (kita === "all" || i.kita === kita) &&
    (filter === "all" || (filter === "todo" ? !i.pick : i.pick === filter))), [items, kita, filter]);
  const mark = useCallback(async (id: string, pick: Pick | null) => {
    const before = items.find(i => i.id === id)?.pick ?? null;
    setItems(list => list.map(i => i.id === id ? { ...i, pick } : i));
    try { await request("/api/teacher/photo-picks", { photo_id: id, pick }, undefined, true); void loadCounts(); }
    catch (e) {
      setItems(list => list.map(i => i.id === id ? { ...i, pick: before } : i));
      setError(e instanceof Error ? e.message : "השמירה נכשלה.");
    }
  }, [items, loadCounts]);

  const index = open ? shown.findIndex(i => i.id === open) : -1;
  const current = index >= 0 ? shown[index] : null;
  const go = useCallback((delta: number) => {
    if (!shown.length || index < 0) return;
    setOpen(shown[(index + delta + shown.length) % shown.length].id);
  }, [shown, index]);
  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "escape") setOpen(null);
      else if (k === "arrowleft") go(1);
      else if (k === "arrowright") go(-1);
      else if (k === "1" || k === "u") { void mark(current.id, "use"); go(1); }
      else if (k === "2" || k === "h") { void mark(current.id, "hero"); go(1); }
      else if (k === "x" || k === "3") { void mark(current.id, "no"); go(1); }
      else if (k === "0" || k === "backspace") void mark(current.id, null);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, go, mark]);

  if (gate) return <TeacherGate done={check}/>;
  const here = items.reduce((n, i) => ({ ...n, [i.pick ?? "todo"]: (n[i.pick ?? "todo"] ?? 0) + 1 }), {} as Record<string, number>);
  return <main className="picker">
    <style>{CSS}</style>
    <header>
      <Link href="/teacher" className="text-button">← למרחב הצוות</Link>
      <h1>בחירת תמונות לספר השכבה</h1>
      <p>לחצו על תמונה כדי להגדיל. מקשים: <kbd>1</kbd> בספר · <kbd>2</kbd> ראשית · <kbd>X</kbd> לא · <kbd>0</kbd> ניקוי · חצים למעבר. הבחירות נשמרות מיד.</p>
    </header>
    {error && <p className="error-banner" role="alert">{error}</p>}
    <nav className="tabs" aria-label="תחנות">{Array.from({ length: 10 }, (_, k) => k + 1).map(n => {
      const c = counts[String(n)], picked = c ? c.use + c.hero : 0;
      return <button key={n} className={n === station ? "on" : ""} onClick={() => setStation(n)}>תחנה {n}{picked ? <b>{picked}</b> : null}</button>;
    })}</nav>
    <div className="bar">
      <select value={kita} onChange={e => setKita(e.target.value)} aria-label="כיתה"><option value="all">כל הכיתות</option>{KITOT.map(k => <option key={k} value={k}>{k}</option>)}</select>
      {FILTERS.map(([key, label]) => <button key={key} className={filter === key ? "chip on" : "chip"} onClick={() => setFilter(key)}>{label}</button>)}
      <span className="sum">תחנה {station}: {items.length} תמונות · {here.todo ?? 0} טרם נבדקו · {(here.use ?? 0) + (here.hero ?? 0)} נבחרו ({here.hero ?? 0} ראשיות) · {here.no ?? 0} נפסלו</span>
    </div>
    {loading ? <p className="muted">טוענים את התמונות…</p> : !shown.length ? <p className="muted">אין תמונות בסינון הזה.</p> :
      <div className="grid">{shown.map(i => <figure key={i.id} className={`card ${i.pick ?? ""}`}>
        <button className="thumb" onClick={() => setOpen(i.id)} aria-label={`הגדלה: ${i.student}`}><img src={i.thumb} alt={i.caption || i.student} loading="lazy"/>{i.pick && <span className="badge">{LABEL[i.pick]}</span>}{i.side && <span className="side">נוספת</span>}</button>
        <figcaption><span>{i.student} · {i.kita}</span>
          <span className="acts">{(Object.keys(LABEL) as Pick[]).map(p => <button key={p} className={i.pick === p ? "on" : ""} onClick={() => void mark(i.id, i.pick === p ? null : p)} title={LABEL[p]}>{LABEL[p].slice(0, 1)}</button>)}</span></figcaption>
      </figure>)}</div>}
    {current && <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setOpen(null)}>
      <div className="inner" onClick={e => e.stopPropagation()}>
        <img src={current.full} alt={current.caption || current.student}/>
        <div className="meta"><strong>{current.student} · {current.kita}</strong>{current.caption && <span>{current.caption}</span>}<span className="muted">{index + 1} מתוך {shown.length}</span></div>
        <div className="acts big">
          <button onClick={() => go(-1)}>→ הקודמת</button>
          {(Object.keys(LABEL) as Pick[]).map(p => <button key={p} className={current.pick === p ? `on ${p}` : p} onClick={() => { void mark(current.id, p); go(1); }}>{LABEL[p]}</button>)}
          <button onClick={() => void mark(current.id, null)}>ניקוי</button>
          <button onClick={() => go(1)}>הבאה ←</button>
          <button onClick={() => setOpen(null)}>סגירה</button>
        </div>
      </div>
    </div>}
  </main>;
}

const CSS = `
.picker{max-width:1280px;margin:0 auto;padding:18px 16px 60px}
.picker button{min-height:0;color:var(--text)}
.picker h1{margin:.2em 0}.picker kbd{background:var(--soft);border:1px solid var(--border);border-radius:4px;padding:0 6px;font-size:.9em}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}
.tabs button,.chip{border:1px solid var(--border);background:var(--card);border-radius:999px;padding:6px 14px}
.tabs button.on,.chip.on{background:var(--lime);color:#111;border-color:var(--lime)}
.picker .tabs button.on,.picker .chip.on{color:#111}
.tabs b{margin-inline-start:6px;background:var(--orange);color:#fff;border-radius:999px;padding:0 7px;font-size:.8em}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}
.bar select{width:auto;padding:6px 10px;border-radius:8px;background:var(--card);color:var(--text);border:1px solid var(--border)}
.sum{margin-inline-start:auto;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}
.card{margin:0;border:3px solid transparent;border-radius:10px;background:var(--card);overflow:hidden}
.card.use{border-color:var(--green)}.card.hero{border-color:var(--amber)}.card.no{border-color:#555;opacity:.4}
.thumb{display:block;position:relative;width:100%;aspect-ratio:4/3;padding:0;background:var(--soft);cursor:zoom-in}
.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.badge,.side{position:absolute;top:6px;inset-inline-start:6px;background:#000b;color:#fff;border-radius:6px;padding:2px 8px;font-size:.8em;line-height:1.5}
.side{top:auto;bottom:6px}
.card figcaption{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:6px 8px;font-size:.85em}
.acts{display:flex;gap:4px}
.acts button{border:1px solid var(--border);background:var(--soft);border-radius:6px;min-width:30px;height:30px}
.acts button.on{background:var(--lime);color:#111}
.lightbox{position:fixed;inset:0;background:#000e;z-index:50;display:flex;align-items:center;justify-content:center;padding:12px}
.lightbox .inner{max-width:96vw;max-height:96vh;display:flex;flex-direction:column;gap:8px;align-items:center}
.lightbox img{max-width:94vw;max-height:76vh;object-fit:contain;border-radius:6px;background:#111}
.meta{display:flex;gap:14px;flex-wrap:wrap;justify-content:center}
.acts.big{flex-wrap:wrap;justify-content:center}
.acts.big button{padding:8px 16px;min-width:0;height:auto;min-height:40px;font-size:1.05em}
.acts.big .use.on,.acts.big .use:hover{background:var(--green);color:#111}
.acts.big .hero.on,.acts.big .hero:hover{background:var(--amber);color:#111}
.acts.big .no.on,.acts.big .no:hover{background:#777;color:#fff}
`;
