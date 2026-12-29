/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { ArrowDown, ArrowLeft, ArrowUpLeft, BookOpen, Camera, Check, ChevronLeft, Compass, Flame, Flag, LockKeyhole, Map, Mountain, Radio, Route, ShieldCheck, Sparkles, Trophy, Users, Wifi, WifiOff, X, Zap } from "lucide-react";
import { configured, request, SessionExpiredError, supabase, type AppState } from "@/lib/client";
import { cacheState, cachedState, queuedDrafts, submitDraft } from "@/lib/offline";
import { classAverage, classRanking, CODE_CRACK_BONUS, goldenActive, minutesHe, overtakeMessage, shabbatActive } from "@/lib/rules";
import { PRACTICE_STATION, STATIONS } from "@/lib/stations";
import { KITOT, type Kita } from "@/lib/types";
import { Mission } from "@/components/mission";
import { FinalSynthesis } from "@/components/final-synthesis";
import { InstallApp } from "@/components/install-app";
import { PushOptIn, PushSetup } from "@/components/push-opt-in";
import { LegalFooter } from "@/components/legal-footer";
import { MvpCelebration } from "@/components/mvp-celebration";
import { RaceTeaser } from "@/components/race-teaser";
import { EarlyGame } from "@/components/early-game";

const INITIAL: AppState = {
  student: null, submissions: [], settings: { shabbat_mode_active: false, active_station_number: 1, broadcast_message_he: null },
  stations: STATIONS.map(s => ({ station_number: s.station_number, is_locked: s.station_number !== 1, unlocked_at: null })),
  classes: KITOT.map(kita => ({ kita, total: 0, xp: 0, completed: 0, stations: {} })), summary: null
};
function Terrain() {
  return <svg className="terrain" viewBox="0 0 760 490" fill="none" aria-hidden="true">
    {Array.from({ length: 19 }, (_, i) => <path key={i} d={`M${420 + i * 12} -40 C${180 + i * 12} ${110 + i * 5},${690 - i * 15} ${130 + i * 8},${410 + i * 10} ${300 + i * 6} S${180 + i * 8} ${340 + i * 7},${280 + i * 13} 570`}/>)}
    <path className="terrain-route" d="M470 55L400 145L490 205L365 295L395 380L270 450"/>
    {[[470,55],[400,145],[490,205],[365,295],[395,380],[270,450]].map(([x,y],i) =>
      <g key={i}><circle cx={x} cy={y} r={i === 0 ? 9 : 5}/>{i === 0 && <circle className="ping" cx={x} cy={y} r="23"/>}</g>)}
    <text x="505" y="58">31°46′ N</text><text x="300" y="463">35°13′ E</text>
  </svg>;
}
// The practice station is opened with this value in place of a station number (0 would read as "no station").
const PRACTICE_VIEW = -1;
export default function Home() {
  const [state, setState] = useState<AppState>(INITIAL), [user, setUser] = useState("preview");
  const [station, setStation] = useState<number | null>(null), [final, setFinal] = useState(false);
  const [online, setOnline] = useState(true), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [login, setLogin] = useState(false), [name, setName] = useState(""), [kita, setKita] = useState<Kita>("י׳1"), [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false), [pinStation, setPinStation] = useState<number | null>(null), [pin, setPin] = useState("");
  const [clock, setClock] = useState(new Date()), [syncing, setSyncing] = useState(false), [overtake, setOvertake] = useState("");
  useEffect(() => {
    if (!overtake) return;
    const timer = setTimeout(() => setOvertake(""), 12_000);
    return () => clearTimeout(timer);
  }, [overtake]);
  // Early-entry game: opened when the server says one is waiting for this student, closed only by the student pressing the final button.
  const [earlyOpen, setEarlyOpen] = useState(false);
  useEffect(() => { if (state.early_game && user !== "preview") setEarlyOpen(true); }, [state.early_game, user]);
  const syncLock = useRef(false), stateRef = useRef(state);
  stateRef.current = state;
  const resetSession = useCallback(async () => {
    try { await supabase().auth.signOut(); } catch { /* the saved login is dropped below either way */ }
    localStorage.removeItem("bishvil-profile");
    setUser("preview"); setState(INITIAL); setError("");
  }, []);
  const refresh = useCallback(async () => {
    if (user === "preview") return;
    try {
      const fresh = await request<AppState>("/api/state");
      const ranking = classRanking(fresh.classes);
      const key = `bishvil-ranks:${user}`;
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        const previous = Array.isArray(saved) && saved.every(x => typeof x === "string") ? saved as string[] : null;
        const message = overtakeMessage(previous, ranking, fresh.student?.kita, fresh.classes.some(c => c.xp > 0));
        if (message) setOvertake(message);
        localStorage.setItem(key, JSON.stringify(ranking));
      } catch { /* the alert is optional; storage can be blocked */ }
      setState(fresh);
      await cacheState(user, fresh);
    } catch (e) {
      if (e instanceof SessionExpiredError) { await resetSession(); return; }
      throw e;
    }
  }, [user, resetSession]);
  useEffect(() => {
    setOnline(navigator.onLine);
    if (!configured()) { setLoading(false); return; }
    let live = true;
    async function restore() {
      // The saved name is only shown for the account that is actually logged in on this phone, never for a leftover profile.
      let session: Session | null = null;
      if (navigator.onLine) {
        const { data, error } = await supabase().auth.getSession();
        if (error) throw error;
        session = data.session;
        if (!session) { localStorage.removeItem("bishvil-profile"); return; }
      } else {
        const stored = localStorage.getItem("bishvil-profile");
        const parsed: unknown = stored ? JSON.parse(stored) : null;
        if (typeof parsed === "object" && parsed !== null && "id" in parsed && typeof parsed.id === "string") {
          const cached = await cachedState(parsed.id);
          if (cached && live) { setUser(parsed.id); setState(cached); }
        }
        return;
      }
      const id = session.user.id;
      const cached = await cachedState(id);
      if (live) { setUser(id); if (cached) setState(cached); }
      if (!cached) {
        // Saved data was cleared but the login is still valid: reload the profile from the server.
        const fresh = await request<AppState>("/api/state");
        if (live) setState(fresh);
        await cacheState(id, fresh);
      }
    }
    restore().catch(async e => {
      if (e instanceof SessionExpiredError) await resetSession();
      else setError(e instanceof Error ? e.message : "שחזור החיבור נכשל. הטיוטות נשארות במכשיר.");
    }).finally(() => { if (live) setLoading(false); });
    const { data: subscription } = supabase().auth.onAuthStateChange((_event, session) => {
      if (session) setUser(session.user.id);
    });
    return () => { live = false; subscription.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (user === "preview") return;
    if (navigator.onLine) refresh().catch(e => setError(e.message));
    const channel = supabase().channel("student-live").on("postgres_changes", {
      event: "*", schema: "public", table: "app_settings"
    }, () => refresh().catch(e => setError(e.message))).subscribe();
    return () => { void supabase().removeChannel(channel); };
  }, [user, refresh]);
  const sync = useCallback(async () => {
    if (user === "preview" || syncLock.current || shabbatActive(stateRef.current.settings.shabbat_mode_active)) return;
    syncLock.current = true; setSyncing(true);
    try {
      for (const draft of await queuedDrafts(user)) {
        if (shabbatActive(stateRef.current.settings.shabbat_mode_active)) break;
        const result = await submitDraft(user, draft);
        if (!result.ai_gatekeeper_passed) setError(`בתחנה ${draft.station_number} מחכות לך השלמות. פתח את המשימה כדי לראות אותן.`);
      }
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "הסנכרון נכשל. ננסה שוב בהמשך."); }
    finally { syncLock.current = false; setSyncing(false); }
  }, [user, refresh]);
  useEffect(() => {
    const connected = () => { setOnline(true); void sync(); };
    const disconnected = () => setOnline(false);
    window.addEventListener("online", connected); window.addEventListener("offline", disconnected);
    const timer = setInterval(() => {
      setClock(new Date());
      if (navigator.onLine) void sync();
    }, 60_000);
    if (navigator.onLine) void sync();
    return () => { window.removeEventListener("online", connected); window.removeEventListener("offline", disconnected); clearInterval(timer); };
  }, [sync]);
  async function enroll(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (!configured()) throw new Error("האפליקציה במצב תצוגה. יש להשלים את הגדרות Supabase לפי מדריך ההתקנה.");
      if (!consent) throw new Error("יש לאשר שקראת את הודעת הפרטיות.");
      let session = (await supabase().auth.getSession()).data.session;
      if (!session) {
        const result = await supabase().auth.signInAnonymously();
        if (result.error) throw result.error;
        session = result.data.session;
      }
      if (!session) throw new Error("לא ניתן ליצור חיבור. נסה שוב.");
      await request("/api/enroll", { full_name: name, kita });
      setUser(session.user.id);
      const fresh = await request<AppState>("/api/state");
      setState(fresh); await cacheState(session.user.id, fresh);
      localStorage.setItem("bishvil-profile", JSON.stringify({ id: session.user.id, full_name: name, kita }));
      setLogin(false);
    } catch (e) { setError(e instanceof Error ? e.message : "הכניסה נכשלה."); }
    finally { setBusy(false); }
  }
  async function unlock(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (!state.student) { setPinStation(null); setLogin(true); return; }
      const result = await request<{ crack_bonus?: number }>("/api/unlock", { station_number: pinStation, pin });
      if (result.crack_bonus) setOvertake(`🗝️ הכיתה שלך פיצחה את הקוד ראשונה! +${result.crack_bonus} נקודות לכל תלמיד בכיתה.`);
      await refresh(); setStation(pinStation); setPinStation(null); setPin("");
    } catch (e) { setError(e instanceof Error ? e.message : "פתיחת התחנה נכשלה."); }
    finally { setBusy(false); }
  }
  const shabbat = shabbatActive(state.settings.shabbat_mode_active, clock);
  const passed = state.submissions.filter(s => s.ai_gatekeeper_passed);
  const current = state.stations.find(s => !s.is_locked && !passed.some(p => p.station_number === s.station_number))?.station_number ?? 1;
  const mine = state.classes.find(c => c.kita === state.student?.kita);
  const totalAverage = state.classes.reduce((sum, c) => sum + classAverage(c), 0);
  const firstName = state.student?.full_name.split(" ")[0];
  const signInBody = <>
    <span className="section-eyebrow lime">הדרך מתחילה כאן</span><h2 id="login-title">נעים להכיר, שותף למסע.</h2>
    <label className="input-label" htmlFor="full-name">שם מלא</label><input id="full-name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={100} required/>
    <label className="input-label" htmlFor="kita">הכיתה שלך</label><select id="kita" value={kita} onChange={e => setKita(e.target.value as Kita)}>{KITOT.map(k => <option key={k}>{k}</option>)}</select>
    <p className="small muted">הטיוטות והתמונות נשמרות במכשיר הזה. בהגשה, התוכן יישלח לשירותי בית הספר ולבדיקה ממוחשבת של Google, אם אושרה. המחנכים יכולים לעיין במשימות ובתוכן שמצריך תשומת לב.</p>
    <p className="small muted">זהות המכשיר היא החיבור שלך — אל תמחק נתוני דפדפן ואל תשתמש במכשיר משותף. לחיבור מחדש במכשיר אחר פנה למחנך.</p>
    <label className="check-label"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required/> קראתי. אעלה רק תוכן ותמונות שמותר לי לשתף.</label>
    <button className="primary" disabled={busy}>{busy ? "יוצרים את המסע שלך..." : "זה אני. מתחילים."}<ArrowLeft size={17}/></button>
    {error && <p className="field-error" role="alert">{error}</p>}
  </>;
  const brandBlock = <div className="signin-brand"><span className="brand-mark">ש<span>י</span></span><span><strong>אמי״ת מודיעין</strong><small>בונים אישיות — בשביל ישראל תשפ״ז</small></span></div>;
  // Not enrolled: show only the sign-in screen, so nobody can scroll past it into screens that need an account.
  if (configured() && loading) return <main className="signin-screen">{brandBlock}<p role="status" className="muted">טוענים את המסע...</p></main>;
  if (configured() && !state.student) return <main className="signin-screen">
    <form className="signin-card" onSubmit={enroll} aria-labelledby="login-title">{brandBlock}{signInBody}</form>
    <Link href="/teacher" className="staff-entry"><span><ShieldCheck size={16}/> כניסת מחנכים / צוות</span></Link>
    <LegalFooter/>
  </main>;
  return <>
    {state.student && <RaceTeaser user={user} sentAt={state.settings.race_teaser_at}/>}
    {earlyOpen && state.student && <EarlyGame onDone={() => { setEarlyOpen(false); setState(current => ({ ...current, early_game: false })); void refresh(); }}/>}
    {state.student && <PushSetup user={user}/>}
    {state.student && <MvpCelebration user={user} name={state.student.full_name} awards={state.submissions.filter(s => s.is_stop_mvp).map(s => ({ station: s.station_number, category: s.mvp_category ?? null, submitted: s.ai_gatekeeper_passed }))}/>}
    <header className="site-header">
      <Link href="/" className="brand" onClick={event => { event.preventDefault(); setStation(null); setFinal(false); }}>
        <span className="brand-mark">ש<span>י</span></span><span><strong>אמי״ת מודיעין</strong><small>בונים אישיות — בשביל ישראל תשפ״ז</small></span>
      </Link>
      <nav className="desktop-nav" aria-label="ניווט ראשי"><button className={!station && !final ? "active" : ""} onClick={() => { setStation(null); setFinal(false); }}><Route size={16}/> המסלול שלי</button>
        <a href="#squad" onClick={() => { setStation(null); setFinal(false); }}><Users size={16}/> הכוח הכיתתי</a></nav>
      <div className="header-status"><span className={`connection ${online ? "" : "offline"}`} title={online ? "מחובר לרשת" : "ללא חיבור"}>{online ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{syncing ? "מסנכרן" : online ? "מחוברים" : "נשמר בנייד"}</span></span>
        {state.student ? <span className="kita-tag">{state.student.kita}</span> : <button className="secondary small-button" onClick={() => setLogin(true)}>כניסה למסע <ArrowUpLeft size={14}/></button>}
      </div>
    </header>
    {error && <div className="global-error error-banner" role="alert"><span>{error}</span><button aria-label="סגירת הודעה" onClick={() => setError("")}><X size={16}/></button></div>}
    {!configured() && <div className="preview-notice">מצב תצוגה מקומי · אין נתוני תלמידים לדוגמה · חיבור השירותים נדרש להגשה ולצבירת נקודות</div>}
    {state.settings.broadcast_message_he && !shabbat && <div className="broadcast"><Radio size={16}/>{state.settings.broadcast_message_he}</div>}
    {state.class_message && !shabbat && <div className="class-banner" role="status"><Users size={16}/><span><strong>הודעה לכיתה {state.student?.kita}:</strong> {state.class_message}</span></div>}
    {state.student && goldenActive(state.settings.golden_until, clock.getTime()) && !shabbat && <div className="golden-banner" role="status"><Zap size={16}/> שעת זהב! כל הגשה מקבלת +100 נקודות. נשארו כ־{minutesHe(Math.max(1, Math.ceil((new Date(state.settings.golden_until as string).getTime() - clock.getTime()) / 60000)))}.</div>}
    {overtake && <div className="overtake-banner" role="status"><span>{overtake}</span><button aria-label="סגירת הודעה" onClick={() => setOvertake("")}><X size={14}/></button></div>}
    {shabbat ? <main className="shabbat-page"><span className="section-eyebrow">מניחים את המסך. פוגשים אנשים.</span><h1>שבת של ביחד.</h1><p>המסע ממשיך, גם כשהנייד נח. הטיוטות שלך שמורות.</p>
      <section className="panel"><h2>שבת סמינריון</h2><ol>{["קבלת שבת בניגוני קרליבך", "סעודת שבת ושיח חברים", "שיחת ירון אברהם", "שו״ת עם הרב גיא והמחנכים", "סעודות שבת", "הבדלה"].map(item => <li key={item}>{item}</li>)}</ol><p className="muted small">השעות המדויקות אצל המחנכים · חוזרים לכתיבה במוצאי שבת ב־18:00, בכפוף לפתיחת הצוות.</p></section>
    </main> : station ? <Mission key={`${user}:${station}`} station={station === PRACTICE_VIEW ? PRACTICE_STATION : STATIONS[station - 1]} user={user}
      initialSubmission={station === PRACTICE_VIEW ? undefined : state.submissions.find(s => s.station_number === station)} onBack={() => setStation(null)} onSaved={refresh}
      locked={station === PRACTICE_VIEW ? false : Boolean(state.stations.find(s => s.station_number === station)?.is_locked)}/>
      : final ? <FinalSynthesis user={user} initial={state.summary} back={() => setFinal(false)} saved={refresh} student={state.student} submissions={state.submissions}/>
      : <main className="home-shell">
        <div className="page-kicker"><span><span className="live-dot"/> מסע הזהות של שכבת י׳</span><span dir="ltr" className="mono">13—23.12.2026</span></div>
        <section className="hero">
          <Terrain/><div className="hero-copy"><span className="section-eyebrow"><span className="mini-line"/>עם. ארץ. תורה. אתה.</span>
            <h1>לא רק עוברים דרך.{" "}<br/><span>בונים את הדרך.</span></h1>
            <p>{firstName ? `${firstName}, הסיפור הזה הוא גם שלך.` : "עשרה מפגשים. מסע אחד. הסיפור שלך."}<br/>יוצאים לשטח, שואלים שאלות ומגלים מה לוקחים הלאה.</p>
            {!state.student && <button className="primary hero-cta" onClick={() => { if (loading) return; setLogin(true); }} disabled={loading}>
              <span>{loading ? "טוענים את המסע..." : "יוצאים למסע"}</span><ArrowLeft size={20}/></button>}
            <span className="hero-footnote"><ShieldCheck size={13}/> גם בלי קליטה, שום מחשבה לא הולכת לאיבוד.</span>
          </div><div className="hero-coordinate mono">בשביל ישראל / מסע זהות 2026<span>ג׳–י״ג בטבת תשפ״ז</span></div>
        </section>
        <section className="personal-hud" aria-label="ההתקדמות שלי">
          <div className="hud-profile"><Compass size={23}/><div><span className="muted small">המסע של</span><strong>{state.student?.full_name ?? "הדור הבא"}</strong></div>{state.student && <span className="tag">{state.student.kita}</span>}</div>
          <div className="hud-stat xp"><Zap size={18}/><div><strong className="telemetry">{state.student?.xp_points.toLocaleString("he-IL") ?? "0"}<small> XP</small></strong><span>נקודות בדרך</span></div></div>
          <div className="hud-stat"><Flame size={18}/><div><strong className="telemetry">{state.student?.streak_count ?? 0}</strong><span>תחנות שהושלמו</span></div></div>
          <div className="hud-stat"><Trophy size={18}/><div><strong className="telemetry">{state.student?.mvp_count ?? 0}</strong><span>תובנות MVP</span></div></div>
          <div className="hud-stat route-count"><Flag size={18}/><div><strong className="telemetry">{passed.length}<small>/10</small></strong><span>תחנות מאחוריך</span></div></div>
        </section>
        <InstallApp/>
        {state.student && <PushOptIn/>}
        <div className="dashboard-grid">
          <aside className="dashboard-aside">
            <section className="panel class-panel" id="squad">
              <div className="section-eyebrow"><span><Users size={14}/> הכוח הכיתתי</span><span className="live-label"><span className="live-dot"/>חי</span></div>
              <h2>לא משאירים{" "}<br/>אף אחד מאחור.</h2><p className="muted small">כל תובנה שלך מקדמת את כל הכיתה. הכיתה עם ממוצע ה־XP הגבוה ביותר לתלמיד זוכה בפרס כיתתי.</p>
              <div className="tug-bar">{state.classes.map((c, i) => <span key={c.kita} className={`class-color c${i}`} style={{ flex: totalAverage ? Math.max(0.02, classAverage(c) / totalAverage) : 1 }}/>)}</div>
              <div className="class-leaderboard">{[...state.classes].sort((a,b) => classAverage(b) - classAverage(a) || b.xp - a.xp).map(c => {
                const index = KITOT.indexOf(c.kita as Kita);
                const percent = c.total ? Math.round(c.completed / (c.total * 10) * 100) : 0;
                return <div key={c.kita} className={c.kita === state.student?.kita ? "my-class" : ""}><span className={`class-color class-swatch c${index}`}/><strong>{c.kita}</strong><span className="small muted">{percent}% הושלמו</span><b className="telemetry" dir="ltr">{Math.round(classAverage(c)).toLocaleString()} <small>XP לתלמיד</small></b></div>;
              })}</div>
              <div className="aside-note"><Zap size={16}/><span>כיתה שלמה מסיימת תחנה?<br/><strong>100 נקודות בונוס לכל אחד.</strong></span></div>
            </section>
            <section className="panel pillar-panel"><div className="section-eyebrow"><span><Mountain size={14}/> שלושה יסודות. זהות אחת.</span></div><h2>מה בונה אותך?</h2>
              {(["עם ישראל", "ארץ ישראל", "תורת ישראל"] as const).map((pillar, i) => {
                const relevant = STATIONS.filter(s => s.pillars.includes(pillar));
                const count = relevant.filter(s => passed.some(p => p.station_number === s.station_number)).length;
                return <div className={`pillar pillar-${i}`} key={pillar}><div><strong>{pillar}</strong><span className="mono">{count}/{relevant.length}</span></div><div className="progress-track"><span style={{ width: `${count / relevant.length * 100}%` }}/></div></div>;
              })}
              <p className="muted small">לא צריך לבחור אחד. החיבור ביניהם הוא הסיפור.</p>
            </section>
            <section className="field-note"><span className="note-cross">+</span><span className="section-eyebrow">פקודת מסע / 01</span><h2>תהיה נוכח.<br/>לא רק בתמונה.</h2><p>תקשיב. תתווכח בכבוד. תשאל עוד שאלה. התשובה הכי טובה היא זו שבאמת שלך.</p><ArrowDown size={20}/></section>
            {!!state.student?.titles.length && <section className="panel"><span className="section-eyebrow">הרווחת בדרך</span><h2>התארים שלך</h2>{state.student.titles.map(title => <span className="tag" key={title}><Trophy size={13}/>{title}</span>)}</section>}
          </aside>
          {state.student && <div className="continue-row"><button className="primary hero-cta" onClick={() => document.getElementById("route")?.scrollIntoView({ behavior: "smooth", block: "start" })}><span>ממשיכים לתחנה שלי</span><ArrowDown size={20}/></button></div>}
          <Link href="/booklet" className="booklet-link"><BookOpen size={26}/><div><strong>חוברת בשביל ישראל</strong><span>קוראים כאן באפליקציה. 113 עמודים, גוללים מטה</span></div></Link>
          <section className="route-section" id="route">
            <div className="section-top"><div><span className="section-eyebrow">כל תחנה משנה משהו</span><h2>המסלול שלך.</h2></div><span className="tag mono">{String(passed.length).padStart(2, "0")} / 10 <Map size={14}/></span></div>
            <div className="route-legend"><span><i className="dot lime-dot"/> פתוחה עכשיו</span><span><i className="dot"/> בהמשך הדרך</span><span>ג׳–י״ג בטבת תשפ״ז</span></div>
            <div className="route-list">
              <article className="route-card current practice-card" key="practice">
                <div className="route-node"><Camera size={18}/></div>
                <button className="station-card" onClick={() => {
                  if (configured() && !state.student) { setError("כדי להתחיל צריך להיכנס למסע קודם. לחץ על ״כניסה למסע״ ורשום שם וכיתה."); setLogin(true); }
                  else { setStation(PRACTICE_VIEW); window.scrollTo({ top: 0 }); }
                }} aria-label="תחנת תרגול — כניסה לתחנה">
                  <div className="station-topline"><span className="mono">לפני התחנה הראשונה</span><span className="station-status lime">פתוחה לכולם</span></div>
                  <h3>תחנת תרגול</h3><p>מצלמים תמונה ואומרים לנו את השם שלך. בודקים שהכול נשמר. בלי נקודות.</p>
                </button>
              </article>
              {STATIONS.map(stop => {
                const n = stop.station_number, done = passed.some(p => p.station_number === n);
                const isLocked = state.stations.find(s => s.station_number === n)?.is_locked ?? true;
                const isActive = !done && !isLocked && n === current;
                const completed = mine?.stations[String(n)] ?? 0;
                return <article className={`route-card ${isActive ? "current" : ""} ${done ? "completed" : ""} ${isLocked ? "locked" : ""}`} key={n}>
                  <div className="route-node">{done ? <Check size={19}/> : <span className="telemetry">{String(n).padStart(2, "0")}</span>}</div>
                  <button className="station-card" onClick={() => {
                    if (isLocked) { setPinStation(n); setPin(""); }
                    else if (configured() && !state.student) { setError("כדי לפתוח תחנה צריך להיכנס למסע קודם. לחץ על ״כניסה למסע״ ורשום שם וכיתה."); setLogin(true); }
                    else { setStation(n); window.scrollTo({ top: 0 }); }
                  }} aria-label={`${stop.title_he} — ${done ? (isLocked ? "הושלמה, לפתיחה מחדש הזן קוד" : "הושלמה") : isLocked ? "נעולה, הזן קוד" : "כניסה לתחנה"}`}>
                    <div className="station-topline"><span className="mono">{stop.date_label_he}</span><span className={`station-status ${isActive ? "lime" : ""}`}>{done ? (isLocked ? "הושלמה · לפתיחה מחדש הזן קוד" : "המשימה הושלמה") : isActive ? <><span className="live-dot"/>התחנה שלך עכשיו</> : isLocked ? <><LockKeyhole size={12}/>ממתינה לקוד פתיחה</> : "פתוחה למשימה"}</span></div>
                    <h3>{stop.title_he}</h3><p>{stop.subtitle_he}</p>
                    <div className="station-footer"><span className="small muted">{stop.shvil_name} {stop.booklet_pages && <span className="page-ref">/ עמ׳ {stop.booklet_pages}</span>}</span>{state.submissions.filter(s => s.station_number === n && s.is_stop_mvp).map(s => <span className="tag mvp-tag" key={s.id}>🔥 MVP · {s.mvp_category ?? "של התחנה"}</span>)}{state.code_cracks?.filter(c => c.station_number === n).map(c => <span className="tag" key={`crack-${n}`}>🗝️ {c.kita} פיצחה ראשונה</span>)}<span className="station-arrow">{isLocked ? <LockKeyhole size={17}/> : <ArrowUpLeft size={20}/>}</span></div>
                    {isActive && <div className="squad-mini"><Users size={13}/>{mine?.total ? `${completed}/${mine.total} מתלמידי ${mine.kita} סיימו — עוד ${mine.total - completed} לבונוס כיתתי של 100 נק׳!` : "כולם מגיעים לסוף? כל הכיתה מקבלת עוד 100 נקודות."}</div>}
                  </button>
                </article>;
              })}
              <article className={`route-card final-stop ${passed.length === 10 ? "current" : "locked"}`}>
                <div className="route-node"><Sparkles size={18}/></div><button className="station-card" onClick={() => {
                  if (passed.length === 10) { setFinal(true); window.scrollTo({ top: 0 }); }
                  else setError("סיכום המסע נפתח אחרי השלמת עשר התחנות.");
                }}><div className="station-topline"><span>המסע לא נגמר כאן</span><LockKeyhole size={13}/></div><h3>הסיפור שאני לוקח הלאה</h3><p>סיכום המסע והיומן האישי שלך</p></button>
              </article>
            </div>
          </section>
        </div>
        <footer className="site-footer"><span className="brand-word">בשביל ישראל.</span><span>אמי״ת מודיעין · שכבת י׳ · תשפ״ז</span><Link href="/teacher">כניסת צוות <ChevronLeft size={13}/></Link></footer>
        <LegalFooter/>
      </main>}
    {login && <div className="modal-backdrop"><form className="modal" onSubmit={enroll} role="dialog" aria-modal="true" aria-labelledby="login-title">
      <button className="icon-button close" type="button" aria-label="סגירה" onClick={() => setLogin(false)}><X/></button>
      {signInBody}
    </form></div>}
    {pinStation && <div className="modal-backdrop"><form className="modal pin-modal" onSubmit={unlock} role="dialog" aria-modal="true" aria-labelledby="pin-title">
      <button className="close icon-button" type="button" aria-label="סגירה" onClick={() => setPinStation(null)}><X/></button>
      <LockKeyhole size={28}/><span className="section-eyebrow">תחנה {String(pinStation).padStart(2, "0")}</span><h2 id="pin-title">{state.stations.find(x => x.station_number === pinStation)?.code_open === false ? "התחנה עוד לא נפתחה." : "יש קוד. יש דרך."}</h2>
      {state.stations.find(x => x.station_number === pinStation)?.code_open === false ? <><p className="muted small">התחנה תיפתח כשהמחנך יאשר. אז יופיע כאן רמז, ויהיה אפשר להזין את הקוד.</p><button type="button" className="primary" onClick={() => setPinStation(null)}>הבנתי</button></> : <>
      <p className="muted small">{state.stations.find(x => x.station_number === pinStation)?.clue ? "המחנך משתף את הקוד כשהתחנה נפתחת. אפשר גם לפצח אותו:" : "המחנך משתף את הקוד כשהתחנה נפתחת."}</p>
      {state.stations.find(x => x.station_number === pinStation)?.clue && <><p className="riddle"><strong>רמז:</strong> {state.stations.find(x => x.station_number === pinStation)?.clue} <span className="muted small">(הקוד הוא השנה, בארבע ספרות)</span></p>
      <p className="small crack-promo">{state.code_cracks?.find(c => c.station_number === pinStation) ? `🗝️ ${state.code_cracks.find(c => c.station_number === pinStation)?.kita} כבר פיצחה את הקוד הזה ראשונה.` : `🗝️ הכיתה הראשונה שתפתח את התחנה בקוד מקבלת +${CODE_CRACK_BONUS} נקודות לכל תלמיד בכיתה.`}</p></>}<label htmlFor="drop-pin" className="sr-only">קוד תחנה בן ארבע ספרות</label>
      <input id="drop-pin" className="pin-input mono" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} placeholder="· · · ·" required/>
      <button className="primary" disabled={busy}>{busy ? "פותחים..." : "פתיחת התחנה"}<ArrowLeft size={17}/></button>
      {error && <p className="field-error">{error}</p>}
      </>}
    </form></div>}
    <nav className="mobile-nav" aria-label="ניווט לנייד"><button className={!station && !final ? "active" : ""} onClick={() => { setStation(null); setFinal(false); }}><Route size={20}/>המסלול</button><button onClick={() => { setStation(null); setFinal(false); setTimeout(() => document.getElementById("squad")?.scrollIntoView({ behavior: "smooth" }), 50); }}><Users size={20}/>הכיתה</button><button onClick={() => state.student ? (setStation(null), setFinal(false), window.scrollTo({ top: 0, behavior: "smooth" })) : setLogin(true)}><Compass size={20}/>המסע שלי</button></nav>
  </>;
}
