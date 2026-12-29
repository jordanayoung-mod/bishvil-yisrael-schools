/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Moon } from "lucide-react";

const PAGES = 113, WIDTH = 1034, HEIGHT = 1462;
// Printed page numbers in the booklet match the page order here.
const CHAPTERS: { page: number; title: string }[] = [
  { page: 1, title: "שער ותוכן עניינים" }, { page: 5, title: "הזמנה למסע" },
  { page: 7, title: "השביל הראשון: בשביל ישראל" }, { page: 24, title: "השביל השני: בשביל ארץ ישראל" },
  { page: 31, title: "השביל השלישי: בשביל עם ישראל" }, { page: 47, title: "השביל הרביעי: בשביל תורת ישראל" },
  { page: 59, title: "השביל החמישי: בשביל הגאולה" }, { page: 76, title: "השביל השישי: בשביל המדינה" },
  { page: 83, title: "השביל השביעי: בשביל המסורת והחדשנות" }, { page: 95, title: "השביל השמיני: מלחמת חרבות ברזל" },
  { page: 109, title: "השביל התשיעי: הגשמת הרעיונות הגדולים בחיינו" }
];
const KEY = "booklet:last", DARK = "booklet:dark";
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage can be unavailable */ } };

export default function BookletPage() {
  const [current, setCurrent] = useState(1), [dark, setDark] = useState(false), [resume, setResume] = useState(0);
  const refs = useRef<Record<number, HTMLElement | null>>({});
  const go = (page: number, smooth = true) => refs.current[page]?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  useEffect(() => {
    setDark(read(DARK) === "1");
    const saved = Number(read(KEY));
    if (saved > 1 && saved <= PAGES) setResume(saved);
  }, []);
  useEffect(() => {
    // The page that fills most of the screen is the current one.
    const seen = new Map<number, number>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) seen.set(Number((entry.target as HTMLElement).dataset.page), entry.isIntersecting ? entry.intersectionRatio : 0);
      let best = 0, ratio = 0;
      seen.forEach((value, page) => { if (value > ratio) { ratio = value; best = page; } });
      if (best) { setCurrent(best); write(KEY, String(best)); }
    }, { threshold: [0.1, 0.3, 0.5, 0.7, 0.9] });
    Object.values(refs.current).forEach(node => node && observer.observe(node));
    return () => observer.disconnect();
  }, []);
  const chapter = [...CHAPTERS].reverse().find(c => c.page <= current)?.page ?? 1;
  return <main className="booklet">
    <header className="booklet-bar">
      <Link href="/" className="booklet-back" aria-label="חזרה למסע"><ArrowRight size={18}/> חזרה</Link>
      <strong className="booklet-title">חוברת בשביל ישראל</strong>
      <span className="booklet-count mono" dir="ltr">{current} / {PAGES}</span>
      <select aria-label="קפיצה לשביל" value={chapter} onChange={e => go(Number(e.target.value), false)}>
        {CHAPTERS.map(c => <option key={c.page} value={c.page}>{c.title}</option>)}
      </select>
      <button type="button" className={`booklet-dark${dark ? " on" : ""}`} aria-pressed={dark} aria-label="מצב קריאה כהה" onClick={() => { write(DARK, dark ? "0" : "1"); setDark(!dark); }}><Moon size={16}/></button>
    </header>
    {resume > 1 && current === 1 && <button type="button" className="booklet-resume" onClick={() => { go(resume, false); setResume(0); }}>להמשיך מעמוד {resume}</button>}
    <div className={`booklet-pages${dark ? " dark" : ""}`}>
      {Array.from({ length: PAGES }, (_, i) => i + 1).map(page =>
        <div className="booklet-page" key={page} id={`page-${page}`} data-page={page} ref={node => { refs.current[page] = node; }} style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/booklet/${String(page).padStart(3, "0")}.webp`} width={WIDTH} height={HEIGHT} alt={`עמוד ${page} מתוך ${PAGES}`} loading={page <= 2 ? "eager" : "lazy"} decoding="async"/>
        </div>)}
    </div>
  </main>;
}
