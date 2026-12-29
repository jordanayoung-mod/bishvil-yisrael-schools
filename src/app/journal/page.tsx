/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { request, type AppState } from "@/lib/client";
import { STATIONS } from "@/lib/stations";
import { FINAL_QUESTIONS } from "@/lib/types";
import { downloadJournalPdf } from "@/lib/pdf";
export default function Journal() {
  const [data, setData] = useState<AppState | null>(null), [error, setError] = useState("");
  const [loaded, setLoaded] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  useEffect(() => { request<AppState>("/api/state").then(setData).catch(e => setError(e.message)); }, []);
  const photos = data?.submissions.filter(s => s.ai_gatekeeper_passed && s.photo_web_url).length ?? 0;
  return <>
    <div className="print-toolbar no-print"><Link href="/" className="text-button">← חזרה למסע</Link><p>היומן האישי שלך · העתק אישי לשמירה</p><button className="primary" disabled={!data?.summary || loaded < photos || Boolean(error) || busy} onClick={async () => {
      const container = document.getElementById("personal-journal");
      if (!container) return;
      setBusy(true);
      try { await downloadJournalPdf(container, "היומן-שלי-בשביל-ישראל.pdf", (current, total) => setProgress(`${current}/${total}`)); }
      catch (e) { setError(e instanceof Error ? e.message : "יצירת PDF נכשלה. אפשר להשתמש בהדפסה."); }
      finally { setBusy(false); }
    }}>{busy ? `מכינים את היומן... ${progress}` : "הורדת היומן כ־PDF"}</button><button className="secondary" disabled={!data} onClick={() => window.print()}>הדפסה</button>
      {error && <p className="error-banner" role="alert">{error}</p>}
    </div>
    {data?.student && <main className="print-document journal-document" id="personal-journal">
      <section className="paper-page book-cover"><span className="paper-label">אמי״ת מודיעין · תשפ״ז</span><h1>הדרך שלי.<br/>הסיפור שלי.</h1><h2>{data.student.full_name}</h2><p>{data.student.kita} · בשביל ישראל · 13–23.12.2026</p></section>
      {data.submissions.filter(s => s.ai_gatekeeper_passed).sort((a,b) => a.station_number - b.station_number).map(s => {
        const station = STATIONS[s.station_number - 1];
        const answers = station.prompt_questions.map(q => ({ label: q.label, answer: s.answers[q.id] }));
        return <div key={s.id}>
          <section className="paper-page"><span className="paper-label">תחנה {s.station_number} · {station.date_label_he}</span><h2>{station.title_he}</h2>{!station.no_source && <><h3>המקור שלי</h3><p>{s.source_citation_text}</p><h3>במילים שלי</h3><p>{s.source_own_words_text}</p></>}
            <img className="journal-photo" src={s.photo_web_url} alt={s.photo_caption} onLoad={() => setLoaded(n => n + 1)} onError={() => setError("תמונה לא נטענה. יש לרענן לפני יצירת PDF.")}/><p>{s.photo_caption}</p></section>
          {answers.map((answer, i) => <section className="paper-page" key={i}><span className="paper-label">תחנה {s.station_number} · שאלה {i+1}</span><h2>{answer.label}</h2><p>{answer.answer}</p>{i === answers.length - 1 && <><h3>מה אני לוקח מכאן</h3><p>{s.takeaway_text}</p></>}</section>)}
        </div>;
      })}
      {data.summary && FINAL_QUESTIONS.map(([key, question]) => <section className="paper-page" key={key}><span className="paper-label">סיכום המסע</span><h2>{question}</h2><p>{data.summary![key]}</p></section>)}
    </main>}
  </>;
}
