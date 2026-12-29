/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { request } from "@/lib/client";
import type { Book, BookQuote } from "@/lib/book";
import { TeacherGate } from "@/components/teacher-gate";
const chunks = <T,>(items: T[], size: number): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
function Quotes({ quotes }: { quotes: BookQuote[] }) {
  return <div className="book-quotes">{quotes.map((q, i) => <blockquote key={`${q.student_id}:${i}`}>״{q.text}״<cite>{q.name} · {q.kita}</cite></blockquote>)}</div>;
}
export default function PrintBook() {
  const [authorized, setAuthorized] = useState(false), [gate, setGate] = useState(false);
  const [book, setBook] = useState<Book | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [imageErrors, setImageErrors] = useState<string[]>([]), [imagesLoaded, setImagesLoaded] = useState(0);
  const check = useCallback(async () => {
    try { await request("/api/teacher", undefined, undefined, true); setAuthorized(true); setGate(false); }
    catch (e) {
      if (e instanceof Error && (e.message.includes("כניסת צוות") || e.message.includes("כניסת הצוות"))) setGate(true);
      else setError(e instanceof Error ? e.message : "האימות נכשל.");
    }
  }, []);
  useEffect(() => { void check(); }, [check]);
  if (gate) return <TeacherGate done={check}/>;
  const totalImages = book?.sections.reduce((n, s) => n + s.photos.length, 0) ?? 0;
  let page = 0;
  function download() {
    if (!book) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(book, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = "bishvil-book-editorial.json"; a.click(); URL.revokeObjectURL(url);
  }
  return <>
    <div className="print-toolbar no-print"><div><Link href="/teacher" className="text-button">← למרחב הצוות</Link><h2>הספר של השכבה</h2><p>40–60 עמודים · A4 · מקורות צילום ברזולוציה מלאה · לעיון ועריכה לפני הפצה</p></div>
      <div><button className="primary" disabled={!authorized || busy} onClick={async () => {
        setBusy(true); setError(""); setImagesLoaded(0); setImageErrors([]);
        try { setBook((await request<{ book: Book }>("/api/synthesize-book", {}, undefined, true)).book); }
        catch (e) { setError(e instanceof Error ? e.message : "הפקת הספר נכשלה."); }
        finally { setBusy(false); }
      }}>{busy ? "אוספים את הסיפור..." : "יצירת ספר שכבה"}</button>
        <button className="secondary" disabled={!book} onClick={download}><Download size={15}/>שמירת חומרי העריכה</button>
        <button className="secondary" disabled={!book || imagesLoaded < totalImages || imageErrors.length > 0} onClick={async () => {
          await document.fonts.ready;
          if (book?.sections.some(s => !s.synthesis.trim())) { setError("יש להשלים את סיכומי התחנות לפני הדפסה."); return; }
          const overflow = Array.from(document.querySelectorAll<HTMLElement>(".paper-page")).findIndex(p => p.scrollHeight > p.clientHeight + 2);
          if (overflow >= 0) { setError(`התוכן גולש בעמוד ${overflow + 1}. קצר את הטקסט לפני הדפסה.`); return; }
          window.print();
        }}><Printer size={15}/>הדפסה / PDF</button></div>
      {error && <p className="error-banner" role="alert">{error}</p>}
      <p>סמל בית הספר הרשמי לא צורף; מוצג כיתוב אמי״ת מודיעין. יש לאשר הסכמות פרסום, שמות, ציטוטים וחיתוכי תמונות לפני הפקה.</p>
      {book && <p>לעריכת סיכום תחנה, לחץ על הטקסט בעמוד וערוך ישירות. ציטוטי התלמידים נשארים ללא שכתוב. שמור את חומרי העריכה לאחר השינויים.</p>}
      {book && <p>נטענו {imagesLoaded}/{totalImages} תמונות. להדפסת 300 DPI בגודל 170×64 מ״מ נדרשות לפחות 2008×756 פיקסלים.</p>}
      {!!imageErrors.length && <p className="error-banner">בדיקת התמונות חסמה הדפסה: {imageErrors.join(" | ")}</p>}
    </div>
    {!book ? <main className="teacher-shell"><h1 style={{ fontSize: 64 }}>כל הקולות. סיפור אחד.</h1><p className="muted">הספר ייווצר רק כשיש שישה ציטוטים ושש תמונות לכל תחנה, תובנה לכל תלמיד ומשפטי סיום של כולם. תכנים רגישים לא נכללים.</p></main>
      : <main className="print-document" id="book-document">
        <section className="paper-page book-cover"><div className="book-mark">אמי״ת מודיעין</div><span className="paper-label" style={{ marginTop: 60 }}>שכבת י׳ · תשפ״ז</span><h1>בשביל ישראל.<br/>הסיפור שלנו.</h1><p>בונים אישיות — עשרה מפגשים, מסע אחד.</p><p>13–23 בדצמבר 2026<br/>ג׳–י״ג בטבת תשפ״ז</p><span className="page-number">{++page}</span></section>
        <section className="paper-page"><div className="paper-label">פותחים את היומן</div><h2>הדרך במספרים.<br/>הזהות במילים.</h2><p>{book.student_count} תלמידים · 10 תחנות · {book.pass_count} משימות שהושלמו.</p><p>המסע שלנו עבר דרך העיר והשדה, בית המדרש והכנסת, המפגש וההתנדבות. הספר הזה אוסף תובנות אישיות וקולות שונים, בלי להפוך אותם לקול אחד.</p><p>הסיכומים נערכו בסיוע בינה מלאכותית ודורשים אישור צוות. הציטוטים מיוחסים לכותביהם. אין כאן ציון לאמונה או לעמדה — אלא מקום לבירור אישי.</p><span className="page-number">{++page}</span></section>
        {book.sections.map(section => <div key={section.station.station_number} className="print-section">
          <section className="paper-page"><div className="paper-label"><span>תחנה {section.station.station_number}</span><span>{section.station.date_label_he}</span></div><h2>{section.station.title_he}</h2><h3>{section.station.subtitle_he}</h3>
            <p contentEditable="plaintext-only" suppressContentEditableWarning role="textbox"
              aria-label={`עריכת סיכום תחנה ${section.station.station_number}`} onBlur={event => {
                const text = event.currentTarget.innerText;
                setBook(current => current ? { ...current, sections: current.sections.map(s =>
                  s.station.station_number === section.station.station_number ? { ...s, synthesis: text } : s) } : current);
              }}>{section.synthesis}</p><p style={{ marginTop: 30, fontSize: 11 }}>{section.station.shvil_name}{section.station.booklet_pages ? ` · עמ׳ ${section.station.booklet_pages}` : ""}</p><span className="page-number">{++page}</span></section>
          <section className="paper-page"><div className="paper-label">שישה קולות מהתחנה</div><h2>במילים שלנו.</h2><Quotes quotes={section.quotes}/><span className="page-number">{++page}</span></section>
          {chunks(section.photos, 3).map((photos, index) => <section key={index} className="paper-page book-photos"><div className="paper-label"><span>תחנה {section.station.station_number} · מבט מהשטח</span><span>{index + 1}/2</span></div><h3>{section.station.title_he}</h3>
            {photos.map(photo => <figure key={photo.url}><img src={photo.url} alt={photo.caption} onLoad={event => {
              const image = event.currentTarget;
              setImagesLoaded(n => n + 1);
              if (image.naturalWidth < 2008 || image.naturalHeight < 756) setImageErrors(errors => [...errors, `רזולוציה נמוכה: ${photo.name}, תחנה ${section.station.station_number}`]);
            }} onError={() => setImageErrors(errors => [...errors, `טעינת תמונה נכשלה: ${photo.name}`])}/><figcaption>{photo.caption} · צילום: {photo.name}</figcaption></figure>)}
            <span className="page-number">{++page}</span></section>)}
        </div>)}
        {chunks(book.extra_quotes, 8).map((quotes, i) => <section className="paper-page" key={`voices:${i}`}><div className="paper-label">כל אחד הוא חלק מהמסע</div><h2>עוד קולות בדרך.</h2><Quotes quotes={quotes}/><span className="page-number">{++page}</span></section>)}
        {chunks(book.closing, 12).map((closing, i) => <section className="paper-page" key={`closing:${i}`}><div className="paper-label">לא נקודת סיום. נקודת התחלה.</div><h2>החלק שלי<br/>בסיפור הישראלי.</h2><div className="mosaic-grid">{closing.map((c, j) => <div key={`${c.name}:${j}`}><p>{c.text}</p><strong>{c.name}</strong></div>)}</div><span className="page-number">{++page}</span></section>)}
      </main>}
  </>;
}
