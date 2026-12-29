/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Camera, Check, ChevronLeft, FileText, Flag, LockKeyhole, Send, ShieldCheck, X, Zap } from "lucide-react";
import { request } from "@/lib/client";
import { checkReadiness, emptyDraft } from "@/lib/rules";
import { loadDraft, saveDraft, submitDraft } from "@/lib/offline";
import type { Draft, Missing, Station, Submission } from "@/lib/types";
import { TextField } from "./voice-input";
import { AudioCapture } from "./audio-capture";

function PhotoSlot({ id, label, blob, disabled, invalid, error, onPick }: {
  id: string; label: string; blob?: Blob; disabled: boolean; invalid?: boolean; error?: string; onPick: (file?: File) => void;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) { setUrl(""); return; }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return <div className={`extra-photo ${invalid ? "invalid" : ""}`} id={id}>
    <p className="small">{label}</p>
    <label className="photo-upload">
      {url ? <img src={url} alt={label}/> : <><Camera size={30}/><small>לחץ לצילום או לבחירה מהגלריה</small></>}
      <input aria-label={label} type="file" accept="image/*" capture="environment" disabled={disabled} onChange={event => onPick(event.target.files?.[0])}/>
    </label>
    <label className="gallery-button secondary">או בחירה מהגלריה
      <input type="file" accept="image/*" disabled={disabled} onChange={event => onPick(event.target.files?.[0])}/>
    </label>
    {error && <p className="field-error">{error}</p>}
  </div>;
}

export function Mission({ station, user, initialSubmission, onBack, onSaved, locked, previewMessage }: {
  station: Station; user: string; initialSubmission?: Submission;
  onBack: () => void; onSaved: () => Promise<void>; locked: boolean; previewMessage?: string;
}) {
  const practice = station.station_number === 0;
  const [draft, setDraft] = useState<Draft>(emptyDraft(station.station_number));
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(""), [error, setError] = useState("");
  const [missing, setMissing] = useState<Missing[]>([]), [sheet, setSheet] = useState(false);
  const [submission, setSubmission] = useState(initialSubmission);
  const [photoUrl, setPhotoUrl] = useState("");
  const [trivia, setTrivia] = useState<{ question: string; options: string[] } | null>(null);
  const [triviaResult, setTriviaResult] = useState("");
  const saving = useRef(Promise.resolve());
  const choosePhoto = (file?: File) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { setError("בחר תמונה קטנה מ־25 מגה־בייט."); return; }
    update({ photo: file, photo_web_url: undefined, photo_print_url: undefined });
  };
  const pickExtra = (i: number, file?: File) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { setError("בחר תמונה קטנה מ־25 מגה־בייט."); return; }
    const next = [...(current.current.extra_media ?? [])];
    next[i] = file;
    update({ extra_media: next });
  };
  const current = useRef(draft);
  current.current = draft;
  const initialRef = useRef(initialSubmission);
  initialRef.current = initialSubmission;
  const disabled = busy || locked || Boolean(submission?.ai_gatekeeper_passed);
  // A student who is inside a station that staff have not opened is sent out: a message, then a black lock screen, then back to the route.
  // The state is re-read on the first keystroke or voice press (at most every 8 seconds), so a stale screen finds out at once.
  const [kick, setKick] = useState<"" | "message" | "lock">("");
  const lockedOut = locked && !practice && user !== "preview" && !submission?.ai_gatekeeper_passed;
  const lastNudge = useRef(0);
  const nudge = () => {
    if (practice || user === "preview" || Date.now() - lastNudge.current < 8000) return;
    lastNudge.current = Date.now();
    void onSaved().catch(() => undefined);
  };
  useEffect(() => { if (lockedOut) setKick(k => k || "message"); }, [lockedOut]);
  useEffect(() => {
    if (!kick) return;
    const timer = setTimeout(() => { if (kick === "message") setKick("lock"); else onBack(); }, kick === "message" ? 3500 : 5000);
    return () => clearTimeout(timer);
  }, [kick, onBack]);
  useEffect(() => {
    let active = true;
    loadDraft(user, station.station_number).then(value => {
      // Never replace what the student has already typed with an older saved copy.
      if (!active || current.current.revision > 0) { if (active) setLoaded(true); return; }
      if (value) setDraft(value);
      else if (initialRef.current) setDraft({
        ...emptyDraft(station.station_number), ...initialRef.current,
        photo_web_url: initialRef.current.photo_web_url, photo_print_url: initialRef.current.photo_print_url
      });
      setLoaded(true);
    }).catch(e => setError(`לא ניתן לקרוא את הטיוטה: ${e.message}`));
    return () => { active = false; };
  }, [user, station.station_number]);
  useEffect(() => {
    if (!draft.photo) { setPhotoUrl(draft.photo_web_url ?? ""); return; }
    const url = URL.createObjectURL(draft.photo);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [draft.photo, draft.photo_web_url]);
  function update(patch: Partial<Draft>) {
    const next = { ...current.current, ...patch, revision: current.current.revision + 1 };
    // A box stops being marked as missing as soon as the student edits it.
    const edited = [...Object.keys(patch).filter(k => k !== "answers"), ...Object.keys(patch.answers ?? {})];
    if (patch.photo) edited.push("photo");
    if (patch.extra_media) patch.extra_media.forEach((blob, i) => { if (blob) edited.push(`extra_${i}`); });
    if (edited.length) setMissing(list => list.filter(m => !edited.includes(m.field)));
    current.current = next;
    setDraft(next); setSaved("שומר בנייד...");
    saving.current = saving.current.then(() => saveDraft(user, next)).then(() => setSaved("נשמר בנייד ✓"))
      .catch(e => { setError(`השמירה בנייד נכשלה: ${e.message}. אל תסגור את המסך.`); });
  }
  async function check() {
    setError("");
    const latest = current.current;
    const incomplete = checkReadiness(latest, station);
    setMissing(incomplete);
    if (incomplete.length) { setSheet(true); return; }
    if (user === "preview") { setError(previewMessage ?? "זהו מצב תצוגה. להגשה ולצבירת נקודות יש להתחבר אחרי הגדרת השירותים."); return; }
    setBusy(true);
    try {
      const queued = { ...latest, queued: true };
      await saving.current;
      await saveDraft(user, queued); setDraft(queued);
      if (!navigator.onLine) { setSaved("נשמר בנייד – יסתנכרן אוטומטית"); return; }
      const result = await submitDraft(user, queued);
      setSubmission(result);
      if (result.ai_gatekeeper_passed) {
        setMissing([]);
        setDraft({ ...queued, queued: false });
        await onSaved();
        if (!practice) await startTrivia();
      } else {
        setMissing(result.ai_missing_prompts); setSheet(true);
        await onSaved();
      }
    } catch (e) { setError(e instanceof Error ? e.message : "ההגשה נכשלה. הטיוטה שמורה בנייד."); }
    finally { setBusy(false); }
  }
  async function startTrivia() {
    try { setTrivia(await request(`/api/trivia?station=${station.station_number}`)); }
    catch (e) { setError(e instanceof Error ? e.message : "הדו־קרב לא נטען."); }
  }
  async function answerTrivia(answer: string) {
    setBusy(true); setError("");
    try {
      const result = await request<{ correct: boolean; answer: string }>("/api/trivia", { station_number: station.station_number, answer });
      setTriviaResult(result.correct ? "בול! עוד 75 נקודות בדרך שלך ⚡" : `הפעם לא. התשובה: ${result.answer}`);
      setTrivia(null); await onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : "התשובה לא נשמרה."); }
    finally { setBusy(false); }
  }
  const extras = station.extra_photos_he ?? [];
  const fieldError = (id: string) => missing.find(m => m.field === id)?.message;
  const readiness = [
    ...(practice ? [{ label: "שם", done: Boolean(draft.answers.q1?.trim()) }] : [
      ...(station.no_source ? [] : [
        { label: "מקור", done: Boolean(draft.source_citation_text.trim()) },
        { label: "במילים שלך", done: Boolean(draft.source_own_words_text.trim()) }])]),
    { label: "תמונה", done: Boolean(draft.photo || draft.photo_web_url) }
  ];
  return <main className="mission-shell">
    {kick && <div className="lock-overlay" data-phase={kick} role="alertdialog" aria-modal="true" aria-live="assertive" aria-label="התחנה עוד לא נפתחה">
      {kick === "message" ? <><LockKeyhole size={48}/><p>נכנסת, אבל עוד לא הגיע הזמן.</p><p>להתראות!!!</p></> : <LockKeyhole size={96} aria-hidden="true"/>}
    </div>}
    <button className="text-button" onClick={onBack}><ArrowRight size={17}/> חזרה למסלול</button>
    <div className="section-eyebrow"><span>{practice ? "תרגול" : `תחנה ${String(station.station_number).padStart(2, "0")}`}</span><span dir="ltr">{station.date_label_he}</span></div>
    <h1 className="mission-title">{station.title_he}</h1>
    <p className="muted">{station.subtitle_he}</p>
    <div className="readiness" aria-label="מוכנות להגשה">{readiness.map(pill => <span key={pill.label} className={pill.done ? "ready" : ""}><Check size={14}/>{pill.label}</span>)}
      <small aria-live="polite">{saved}</small></div>
    {locked && !submission?.ai_gatekeeper_passed && <div className="notice">הכתיבה נעולה כרגע. הטיוטה שלך נשמרה.</div>}
    {submission?.ai_gatekeeper_passed && <section className="success-panel" aria-live="polite">
      <ShieldCheck size={32}/><h2>{practice ? "התרגול נקלט. הטקסט והתמונה נשמרו ✓" : "המשימה נקלטה. התחנה הזאת שלך."}</h2>
      {practice ? <p className="small">זה היה ניסיון, בלי נקודות. אפשר לעבור לתחנה הראשונה.</p> : <strong className="telemetry">+{submission.xp_earned} XP</strong>}
      {submission.is_first_wave && <span className="tag">⚡ בגל הראשון · 50 נק׳ בונוס</span>}
      {!!submission.golden_bonus && <span className="tag">⚡ שעת זהב · +{submission.golden_bonus} נק׳</span>}
      {!!submission.mystery_bonus && <p className="mystery-note">🎁 בונוס הפתעה! +{submission.mystery_bonus} נקודות. לא כולם מקבלים.</p>}
      {submission.is_stop_mvp && <p>🔥 MVP של התחנה{submission.mvp_category ? ` · ${submission.mvp_category}` : ""}! הצוות בחר את התובנה שלך.</p>}
      {!practice && <button className="secondary" onClick={startTrivia} disabled={busy}>לדו־קרב הידע · 75 נק׳</button>}
    </section>}
    {triviaResult && <p className="notice" role="status">{triviaResult}</p>}
    {!loaded ? <p role="status">טוען את הטיוטה שלך...</p> : <div className="mission-grid">
      <div>
        {!practice && <>
        <section className="source-deck" aria-label="כרטיסי המקור">
          <article className="source-card panel">
            <div className="section-eyebrow"><span><FileText size={14}/> מקור בכיס</span>{station.booklet_pages && <span className="mono">עמ׳ {station.booklet_pages}</span>}</div>
            <h2>{station.shvil_name}</h2><p>{station.source_excerpt_he}</p>
            <div className="source-note">{station.no_source ? "תקציר עזר בלבד" : <>תקציר עזר בלבד · מחליקים לכרטיס הבא <ChevronLeft size={14}/></>}</div>
          </article>
          {!station.no_source && <article className="source-card panel">
            <div className="section-eyebrow">עוצרים. קוראים. בוחרים.</div>
            <h2>המקור המלא בחוברת שלך.</h2><p>{station.booklet_pages ? `פתח בעמ׳ ${station.booklet_pages}` : "פתח בחוברת בפרק הרלוונטי"}, בחר משפט מדויק וכתוב מה הוא אומר לך. אין צורך להסכים עם הכול — חשוב להסביר ולנמק.</p>
          </article>}
        </section>
        {!station.no_source && <>
        <TextField onActivity={nudge} id="source_citation_text" label="01 / המשפט שתפס אותך + עמוד" value={draft.source_citation_text}
          onChange={value => update({ source_citation_text: value })} error={fieldError("source_citation_text")} disabled={disabled}/>
        <TextField onActivity={nudge} id="source_own_words_text" label="02 / עכשיו במילים שלך" value={draft.source_own_words_text}
          hint="לא מעתיקים שוב. מסבירים לחבר מה הרעיון, ואיפה הוא פוגש אותך."
          onChange={value => update({ source_own_words_text: value })} error={fieldError("source_own_words_text")} disabled={disabled}/>
        </>}
        </>}
        <div className="section-title"><Flag size={19}/><h2>{practice ? "בדיקה קטנה." : "מהשטח, לא מהאוויר."}</h2></div>
        {station.prompt_questions.map((q, i) => <TextField onActivity={nudge} key={q.id} id={q.id} label={`${String(i + 1).padStart(2, "0")} / ${q.label}`}
          value={draft.answers[q.id] ?? ""} onChange={value => update({ answers: { ...current.current.answers, [q.id]: value } })}
          error={fieldError(q.id)} disabled={disabled}/>)}
        {!practice && <TextField onActivity={nudge} id="takeaway_text" label="התובנה שלי מהתחנה" value={draft.takeaway_text}
          onChange={value => update({ takeaway_text: value })} error={fieldError("takeaway_text")} disabled={disabled}/>}
      </div>
      <aside>
        <section className={`panel photo-card ${fieldError("photo") ? "invalid" : ""}`} id="field-photo">
          <div className="section-eyebrow"><span><Camera size={15}/> הפריים שלך</span><span>תיעוד מהשטח</span></div>
          <p className="small">{station.photo_instruction_he}</p>
          {station.etiquette_warning_he && <p className="etiquette"><ShieldCheck size={16}/>{station.etiquette_warning_he}</p>}
          <label className="photo-upload">
            {photoUrl ? <img src={photoUrl} alt="התמונה שבחרת לתחנה"/> : <><Camera size={34}/><span>רגע אחד. סיפור שלם.</span><small>לחץ לצילום או לבחירה מהגלריה</small></>}
            <span className="thirds" aria-hidden="true"/>
            <input aria-label="צילום תמונה לתחנה" type="file" accept="image/*" capture="environment" disabled={disabled}
              onChange={event => choosePhoto(event.target.files?.[0])}/>
          </label>
          <label className="gallery-button secondary">או בחירה מהגלריה
            <input type="file" accept="image/*" disabled={disabled}
              onChange={event => choosePhoto(event.target.files?.[0])}/>
          </label>
          {fieldError("photo") && <p className="field-error">{fieldError("photo")}</p>}
          {!practice && <TextField onActivity={nudge} id="photo_caption" label="למה בחרת בתמונה הזאת?" value={draft.photo_caption}
            onChange={value => update({ photo_caption: value })} error={fieldError("photo_caption")} disabled={disabled}/>}
          <p className="small muted">התמונה המקורית נשמרת לצד גרסה קלה לנייד. לא מעלים מידע אישי או תיעוד ללא הסכמה.</p>
        </section>
        {extras.length > 0 && <section className="panel photo-card">
          <div className="section-eyebrow"><span><Camera size={15}/> תמונות נוספות</span><span>רשות</span></div>
          <p className="small">חובה תמונה אחת בלבד, הפריים הראשי. אם יש עוד משהו שרצית לתעד, אפשר להוסיף עד {extras.length === 1 ? "תמונה אחת" : `${extras.length} תמונות`} ולהסביר למה בחרת בהן.</p>
          {extras.map((line, i) => <div key={i}>
            <PhotoSlot id={`field-extra_${i}`} label={line} blob={draft.extra_media?.[i]} disabled={disabled}
              invalid={Boolean(fieldError(`extra_${i}`))} error={fieldError(`extra_${i}`)} onPick={file => pickExtra(i, file)}/>
            {draft.extra_media?.[i] && <TextField onActivity={nudge} id={`extra_note_${i}`} label={`למה בחרת בתמונה הנוספת ${i + 1}?`}
              value={draft.answers[`extra_note_${i}`] ?? ""} onChange={value => update({ answers: { ...current.current.answers, [`extra_note_${i}`]: value } })}
              error={fieldError(`extra_note_${i}`)} disabled={disabled}/>}
          </div>)}
        </section>}
        {station.side_quest && <section className="panel side-quest" id="field-side_media">
          <div className="section-eyebrow"><span><Zap size={14}/> מעבר למסלול</span><span className="lime">+{station.side_quest.xp} XP</span></div>
          <h2>{station.side_quest.title}</h2><p>{station.side_quest.instruction}</p>
          {station.side_quest.title_reward && <span className="tag">תואר לפתיחה: {station.side_quest.title_reward}</span>}
          <label className="check-label"><input type="checkbox" checked={draft.side_quest_completed} disabled={disabled}
            onChange={event => update({ side_quest_completed: event.target.checked })}/> ביצעתי את משימת הבונוס</label>
          {draft.side_quest_completed && <>
            {station.side_quest.media === "audio" && <AudioCapture disabled={disabled} onRecorded={blob => update({ side_media: [blob] })}/>}
            <label className="file-label">צרף {station.side_quest.media === "pair" ? "שתי תמונות" : station.side_quest.media === "audio" ? "הקלטה" : "תמונה"}
              <input type="file" accept={station.side_quest.media === "audio" ? "audio/webm,audio/mp4,audio/ogg" : "image/*"} multiple={station.side_quest.media === "pair"}
                disabled={disabled} onChange={event => {
                  const files = Array.from(event.target.files ?? []);
                  if (files.some(file => file.size > 25 * 1024 * 1024)) { setError("אחד הקבצים גדול מ־25 מגה־בייט."); return; }
                  update({ side_media: files });
                }}/>
            </label><p className="small">{draft.side_media?.length ?? 0} קבצים נבחרו</p>
          </>}
          {fieldError("side_media") && <p className="field-error">{fieldError("side_media")}</p>}
        </section>}
      </aside>
    </div>}
    {error && <div role="alert" className="error-banner">{error}</div>}
    {!submission?.ai_gatekeeper_passed && <div className="mission-submit">
      <span className="small muted">{practice ? "הטיוטה נשמרת בנייד · תרגול בלי נקודות" : "הטיוטה נשמרת בנייד · הנקודות מתווספות מיד אחרי ההגשה"}</span>
      <button className="primary" onClick={check} disabled={disabled || !loaded}><Send size={17}/>{busy ? "שולחים את המשימה..." : "סיימתי. שולחים."}{!practice && <span className="mono">100 XP</span>}</button>
    </div>}
    {sheet && <div className="modal-backdrop" onClick={() => setSheet(false)}>
      <section role="dialog" aria-modal="true" aria-labelledby="fix-title" className="bottom-sheet" onClick={e => e.stopPropagation()}>
        <button className="close icon-button" aria-label="סגירה" onClick={() => setSheet(false)}><X/></button>
        <span className="section-eyebrow orange">עוד רגע לפני ההגשה</span><h2 id="fix-title">חסר משהו קטן.</h2>
        {missing.map((m, i) => <div className="fix-row" key={`${m.field}-${i}`}><p>{m.message}</p><button className="text-button" onClick={() => {
          setSheet(false); document.getElementById(`field-${m.field}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}>קפוץ להשלמה ←</button></div>)}
      </section>
    </div>}
    {trivia && <div className="modal-backdrop"><section className="modal" role="dialog" aria-modal="true" aria-labelledby="trivia-title">
      <button className="close icon-button" aria-label="סגירה" onClick={() => setTrivia(null)}><X/></button>
      <span className="section-eyebrow lime">דו־קרב ידע · 75 נקודות</span><h2 id="trivia-title">{trivia.question}</h2>
      <p className="small muted">ניסיון אחד. סומכים על מה שלמדת.</p>
      {trivia.options.map(option => <button key={option} className="trivia-option secondary" disabled={busy} onClick={() => answerTrivia(option)}>{option}</button>)}
    </section></div>}
  </main>;
}
