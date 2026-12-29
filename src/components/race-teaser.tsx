/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";

// The class-race picture, shown full screen once per teaser the admin sends. Opening the app from the notification lands here.
export function RaceTeaser({ user, sentAt }: { user: string; sentAt: string | null | undefined }) {
  const key = `bishvil-race-seen:${user}`;
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    try { setSeen(localStorage.getItem(key)); } catch { setSeen(null); }
  }, [key]);
  if (!sentAt || seen === undefined || seen === sentAt) return null;
  const close = () => { try { localStorage.setItem(key, sentAt); } catch { /* storage can be unavailable */ } setSeen(sentAt); };
  return <div className="race-overlay" role="dialog" aria-modal="true" aria-label="מירוץ הכיתות">
    <button className="race-close" onClick={close} aria-label="סגירה"><X size={22}/></button>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/race-teaser.png" width={1080} height={1350} alt="מירוץ הכיתות: נקודות XP לכל כיתה. הכיתה עם הכי הרבה נקודות XP זוכה בפרס כיתתי בסוף המסע. הנקודות אינן קשורות לציוני הבגרות."/>
    <button className="race-done" onClick={close}>סגירה</button>
  </div>;
}
