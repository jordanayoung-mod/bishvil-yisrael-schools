/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { Metadata } from "next";
import Link from "next/link";
import { LegalFooter } from "@/components/legal-footer";
import { OWNER } from "@/lib/owner";

export const metadata: Metadata = { title: "תנאי שימוש | בשביל ישראל" };

export default function Terms() {
  return <main className="legal-page">
    <Link href="/" className="text-button">← חזרה למסע</Link>
    <h1>תנאי שימוש</h1>
    <p className="legal-draft">נוסח ראשוני. הטקסט כאן הוא תבנית ואינו ייעוץ משפטי. יש להתאים אותו לפני שימוש רשמי.</p>
    <h2>המפעילה</h2>
    <p>האפליקציה מופעלת על ידי <span dir="ltr">{OWNER.name}</span> ({OWNER.url.replace("https://", "")}), לשימוש תלמידי ומחנכי שכבת י׳ באמי״ת מודיעין בשבוע הזהות. פניות: <a href={`mailto:${OWNER.email}`} dir="ltr">{OWNER.email}</a>.</p>
    <h2>כללי השימוש</h2>
    <ul>
      <li>מעלים רק תוכן ותמונות שמותר לשתף, ורק בהסכמת המצולמים.</li>
      <li>לא מעלים מידע אישי רגיש על אחרים או תוכן שפוגע בכבוד המקום.</li>
      <li>כל תלמיד משתמש בטלפון ובפרופיל של עצמו, ואינו משתף אותם.</li>
    </ul>
    <h2>התוכן של התלמידים</h2>
    <p>התשובות והתמונות שייכות לתלמיד שכתב וצילם אותן. בהגשה התלמיד מאשר שיוצגו לצוות, ושחלקים נבחרים מהן יופיעו בספר השכבה.</p>
    <h2>זכויות יוצרים</h2>
    <p>© {OWNER.year} <span dir="ltr">{OWNER.name}</span>. כל הזכויות שמורות. הקוד, העיצוב והטקסטים של האפליקציה אינם מותרים להעתקה, להפצה או לשימוש חוזר ללא אישור בכתב.</p>
    <h2>אחריות</h2>
    <p>האפליקציה ניתנת כפי שהיא, לשימוש בפעילות חינוכית. אנחנו עושים כל מאמץ שתפעל היטב, אך לא ניתן להבטיח שתהיה זמינה בכל רגע.</p>
    <LegalFooter/>
  </main>;
}
