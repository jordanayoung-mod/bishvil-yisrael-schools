/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useState } from "react";
import { STATIONS } from "@/lib/stations";

const BUTTON_DELAY_MS = 3500;

// Full-screen "you are MVP" message, shown once per awarded station the next time the student opens the app.
export function MvpCelebration({ user, name, awards }: { user: string; name: string; awards: { station: number; category: string | null; submitted: boolean }[] }) {
  const key = `bishvil-mvp-seen:${user}`;
  const [seen, setSeen] = useState<number[] | null>(null), [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "[]"); setSeen(Array.isArray(raw) ? raw.filter((x): x is number => typeof x === "number") : []); }
    catch { setSeen([]); }
  }, [key]);
  const next = seen === null ? undefined : [...awards].sort((a, b) => a.station - b.station).find(a => !seen.includes(a.station));
  const station = next?.station;
  useEffect(() => {
    setReady(false);
    if (station === undefined) return;
    const timer = setTimeout(() => setReady(true), BUTTON_DELAY_MS);
    return () => clearTimeout(timer);
  }, [station]);
  if (!next || station === undefined) return null;
  const title = STATIONS[station - 1].title_he;
  const firstName = name.trim().split(/\s+/)[0];
  function done() {
    const updated = [...(seen ?? []), station as number];
    try { localStorage.setItem(key, JSON.stringify(updated)); } catch { /* keep going even if storage is blocked */ }
    setSeen(updated);
  }
  return <div className="mvp-celebration" role="dialog" aria-modal="true" aria-labelledby="mvp-title">
    <div className="mvp-fire" aria-hidden="true">🔥</div>
    <h1 id="mvp-title">{firstName}, קיבלת MVP!</h1>
    {next.category
      ? <p className="mvp-reason">הצוות בחר דווקא בך על <strong>״{next.category}״</strong> בתחנה ״{title}״ (תחנה {station}).</p>
      : next.submitted
        ? <p className="mvp-reason">הצוות עבר על כל התשובות בתחנה <strong>״{title}״</strong> (תחנה {station}), והתשובה שלך הייתה אחת מהבולטות והמיוחדות ביותר.</p>
        : <p className="mvp-reason">הצוות בחר דווקא בך בתחנה <strong>״{title}״</strong> (תחנה {station}), על התרומה שלך לקבוצה.</p>}
    <p className="mvp-thanks">{next.submitted ? "תודה שכתבת בכנות ובעומק. זו בדיוק הסיבה שהמסע הזה שווה." : "תודה על התרומה שלך למסע. הוא טוב יותר בזכותך."}</p>
    {ready && <button className="primary mvp-continue" onClick={done}>ממשיכים</button>}
  </div>;
}
