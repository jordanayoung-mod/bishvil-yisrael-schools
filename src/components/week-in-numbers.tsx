/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import { Camera, Flame, PenLine, Trophy, Zap } from "lucide-react";
import { STATIONS } from "@/lib/stations";
import type { Pillar, Student, Submission } from "@/lib/types";

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
function submissionWords(s: Submission) {
  return wordCount(s.source_citation_text) + wordCount(s.source_own_words_text) + wordCount(s.takeaway_text) + wordCount(s.photo_caption) +
    Object.values(s.answers).reduce((sum, value) => sum + wordCount(value), 0);
}

// "My week in numbers": a personal summary shown once the final journal is sent.
export function WeekInNumbers({ student, submissions }: { student: Student; submissions: Submission[] }) {
  const done = submissions.filter(s => s.ai_gatekeeper_passed);
  const words = done.reduce((sum, s) => sum + submissionWords(s), 0);
  const byPillar: Record<string, number> = {};
  for (const s of done) for (const pillar of STATIONS[s.station_number - 1].pillars as Pillar[]) byPillar[pillar] = (byPillar[pillar] ?? 0) + submissionWords(s);
  const strongest = Object.entries(byPillar).sort((a, b) => b[1] - a[1])[0];
  const stats = [
    { icon: <Zap size={18}/>, value: student.xp_points.toLocaleString("he-IL"), label: "נקודות" },
    { icon: <PenLine size={18}/>, value: words.toLocaleString("he-IL"), label: "מילים שכתבת" },
    { icon: <Camera size={18}/>, value: done.filter(s => s.photo_web_url).length, label: "תמונות מהשטח" },
    { icon: <Flame size={18}/>, value: done.filter(s => s.is_first_wave).length, label: "פעמים בגל הראשון" },
    { icon: <Trophy size={18}/>, value: student.mvp_count, label: "פעמים MVP" }
  ];
  return <section className="panel week-numbers" aria-labelledby="week-title">
    <span className="section-eyebrow">סיכום אישי</span><h2 id="week-title">השבוע שלך במספרים.</h2>
    <div className="week-grid">{stats.map(stat => <div key={stat.label}>{stat.icon}<strong className="telemetry">{stat.value}</strong><span>{stat.label}</span></div>)}</div>
    {strongest && <p className="week-strongest">היסוד שעליו כתבת הכי הרבה: <strong>{strongest[0]}</strong> ({strongest[1].toLocaleString("he-IL")} מילים).</p>}
    {!!student.titles.length && <p className="small muted">התארים שהרווחת: {student.titles.join(" · ")}</p>}
  </section>;
}
