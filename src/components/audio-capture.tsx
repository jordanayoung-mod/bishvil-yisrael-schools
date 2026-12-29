/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
export function AudioCapture({ onRecorded, disabled }: { onRecorded: (blob: Blob) => void; disabled: boolean }) {
  const [recording, setRecording] = useState(false), [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null), mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      recorder.current?.stream.getTracks().forEach(t => t.stop());
    };
  }, []);
  async function toggle() {
    if (recording) { recorder.current?.stop(); return; }
    let stream: MediaStream | undefined;
    try {
      setError("");
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
        throw new Error("אין תמיכה בהקלטה בדפדפן הזה. אפשר לצרף קובץ מוקלט.");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { stream.getTracks().forEach(t => t.stop()); return; }
      const mimeType = ["audio/webm", "audio/mp4", "audio/ogg"].find(t => MediaRecorder.isTypeSupported(t));
      const media = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorder.current = media;
      const chunks: Blob[] = [];
      media.ondataavailable = event => chunks.push(event.data);
      media.onstop = () => {
        media.stream.getTracks().forEach(t => t.stop());
        if (timer.current) clearTimeout(timer.current);
        if (!mounted.current) return;
        setRecording(false); onRecorded(new Blob(chunks, { type: media.mimeType }));
      };
      media.start(); setRecording(true);
      timer.current = setTimeout(() => { if (media.state === "recording") media.stop(); }, 15000);
    } catch (e) {
      stream?.getTracks().forEach(t => t.stop());
      setError(e instanceof Error ? e.message : "ההקלטה נכשלה.");
    }
  }
  return <div><button type="button" className="secondary" disabled={disabled} onClick={toggle}>
    {recording ? <Square size={15}/> : <Mic size={15}/>} {recording ? "עצירה ושמירה" : "הקלטת סיפור · עד 15 שניות"}
  </button>{error && <p className="field-error" role="alert">{error}</p>}</div>;
}
