/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { request } from "@/lib/client";
import { toWav } from "@/lib/audio";
type Props = { append: (value: string) => void; disabled?: boolean; onError?: (message: string) => void; onStart?: () => void };
export function VoiceInput({ append, disabled, onError, onStart }: Props) {
  const [recording, setRecording] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0), [done, setDone] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (ticker.current) clearInterval(ticker.current);
      recorder.current?.stream.getTracks().forEach(track => track.stop());
    };
  }, []);
  async function toggle() {
    if (recording) { recorder.current?.stop(); return; }
    onStart?.();
    setError(""); setDone(false);
    let stream: MediaStream | undefined;
    try {
      if (!navigator.onLine) throw new Error("תמלול דורש חיבור לרשת. אפשר להמשיך להקליד גם בלי חיבור.");
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
        throw new Error("הקלטה אינה זמינה בדפדפן הזה. אפשר להקליד את התשובה.");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { stream.getTracks().forEach(t => t.stop()); return; }
      const mimeType = ["audio/webm", "audio/mp4"].find(t => MediaRecorder.isTypeSupported(t));
      const media = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.current = media;
      const chunks: Blob[] = [];
      media.ondataavailable = event => chunks.push(event.data);
      media.onstop = async () => {
        media.stream.getTracks().forEach(track => track.stop());
        if (timer.current) clearTimeout(timer.current);
        if (ticker.current) clearInterval(ticker.current);
        if (!mounted.current) return;
        setRecording(false); setBusy(true);
        try {
          const recorded = new Blob(chunks, { type: media.mimeType });
          if (recorded.size < 1500) throw new Error("לא נקלט קול. קרב את הטלפון לפה ונסה שוב.");
          const audio = await toWav(recorded);
          const form = new FormData();
          form.append("audio", audio, "voice");
          const { text } = await request<{ text: string }>("/api/transcribe", form);
          if (mounted.current) { append(text); setDone(true); setTimeout(() => { if (mounted.current) setDone(false); }, 4000); }
        } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : "התמלול נכשל."); }
        finally { if (mounted.current) setBusy(false); }
      };
      media.start(); setRecording(true); setSeconds(0);
      ticker.current = setInterval(() => setSeconds(s => s + 1), 1000);
      timer.current = setTimeout(() => { if (media.state === "recording") media.stop(); }, 60000);
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop());
      setError(e instanceof Error ? e.message : "לא ניתן להפעיל את המיקרופון. אשר גישה למיקרופון בדפדפן.");
    }
  }
  // Errors are shown by the text field, under the box, where there is room for a full sentence.
  useEffect(() => { onError?.(error); }, [error, onError]);
  return <span className="voice-bar">
    <span className="voice-status" role="status" aria-live="polite">
      {recording && <span className="voice-rec"><i className="rec-dot"/>מקליט… {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>}
      {busy && <span className="voice-busy">מתמלל… עוד רגע</span>}
      {done && <span className="voice-done">✓ נוסף לתשובה</span>}
    </span>
    <button className={`mic-button ${recording ? "recording" : ""}`} type="button" onClick={toggle}
      disabled={disabled || busy} aria-label={recording ? "עצירת הקלטה" : "הקלטת תשובה בעברית"}>
      {recording ? <Square size={24}/> : <Mic size={26}/>}<span>{busy ? "מתמלל…" : recording ? "עצור" : "דבר"}</span>
    </button>
  </span>;
}
export function TextField({ id, label, value, onChange, error, disabled, hint, maxLength = 6000, onActivity }: {
  id: string; label: string; value: string; onChange: (value: string) => void; error?: string; disabled?: boolean; hint?: string; maxLength?: number; onActivity?: () => void;
}) {
  const latest = useRef(value);
  latest.current = value;
  const [voiceError, setVoiceError] = useState("");
  const shownError = error || voiceError;
  return <div id={`field-${id}`} className={`field ${error ? "invalid" : ""}`}>
    <div className="field-heading"><label htmlFor={id}>{label}</label></div>
    {hint && <p className="muted small">{hint}</p>}
    <div className="input-wrap">
      <textarea id={id} value={value} onChange={event => { onActivity?.(); onChange(event.target.value); }} disabled={disabled}
        maxLength={maxLength} rows={4} aria-invalid={Boolean(shownError)} aria-describedby={shownError ? `${id}-error` : undefined}
        placeholder="כתוב כאן, או לחץ על ״דבר״ והקלט"/>
      <VoiceInput disabled={disabled} onError={setVoiceError} onStart={onActivity} append={text => {
        const next = `${latest.current}${latest.current ? "\n" : ""}${text}`;
        if (next.length > maxLength) throw new Error(`התמלול חורג ממגבלת ${maxLength} התווים. הקלט תשובה קצרה יותר.`);
        onChange(next);
      }}/>
    </div>
    {shownError && <p id={`${id}-error`} className="field-error">{shownError}</p>}
  </div>;
}
