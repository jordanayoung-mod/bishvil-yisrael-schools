/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { Metadata } from "next";
import Link from "next/link";
import { LegalFooter } from "@/components/legal-footer";
import { OWNER } from "@/lib/owner";

export const metadata: Metadata = { title: "מדיניות פרטיות | בשביל ישראל" };

export default function Privacy() {
  return <main className="legal-page">
    <Link href="/" className="text-button">← חזרה למסע</Link>
    <h1>מדיניות פרטיות</h1>
    <p className="legal-draft">נוסח ראשוני. הטקסט כאן הוא תבנית ואינו ייעוץ משפטי. יש להתאים אותו לפני שימוש רשמי.</p>
    <h2>מי מפעילה את האפליקציה</h2>
    <p>האפליקציה ״בשביל ישראל״ נבנתה ומופעלת על ידי <span dir="ltr">{OWNER.name}</span> עבור שבוע הזהות של שכבת י׳ באמי״ת מודיעין. לשאלות ובקשות: <a href={`mailto:${OWNER.email}`} dir="ltr">{OWNER.email}</a>.</p>
    <h2>איזה מידע נשמר</h2>
    <ul>
      <li>שם מלא וכיתה, שהתלמיד מזין בעצמו.</li>
      <li>התשובות, הכיתובים והתמונות שהתלמיד מגיש בכל תחנה.</li>
      <li>כשמדברים לתוך תיבת טקסט, ההקלטה נשלחת לתמלול והופכת לטקסט. ההקלטה עצמה לא נשמרת.</li>
      <li>אם התלמיד או המחנך מפעילים התראות, נשמרת כתובת טכנית של המכשיר לצורך שליחת ההתראות.</li>
      <li>הזהות באפליקציה קשורה למכשיר. אין באפליקציה שמות או פרטים של הורים.</li>
    </ul>
    <h2>מי רואה את המידע</h2>
    <p>מחנכי הכיתה רואים את התלמידים של כיתתם, וההנהלה רואה את כל השכבה. תלמידים רואים את התוכן של עצמם בלבד. התמונות נשמרות באזור פרטי וניתנות לצפייה בקישורים זמניים.</p>
    <h2>שירותים שמשתתפים בהפעלה</h2>
    <p>האירוח ושמירת הנתונים נעשים אצל ספקי שירות חיצוניים (Vercel, Supabase, Cloudflare). תמלול קול ודירוג פנימי של תשובות נעשים באמצעות Google Gemini. הדירוג הפנימי נראה לצוות בלבד ואינו מוצג לתלמידים.</p>
    <h2>מחיקת מידע</h2>
    <p>אפשר לבקש מחיקה של מידע בפנייה במייל. בסיום הפרויקט המידע יימחק או יועבר לבית הספר, לפי ההסכמה בין הצדדים.</p>
    <LegalFooter/>
  </main>;
}
