/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import Link from "next/link";
import { OWNER } from "@/lib/owner";

// Copyright, attribution, contact and the two legal pages. Small and quiet on purpose, so it fits every screen.
export function LegalFooter() {
  return <div className="legal-footer" dir="ltr">
    <p>© {OWNER.year} {OWNER.name}. All rights reserved.</p>
    <p>
      <a href={OWNER.url} target="_blank" rel="noopener noreferrer">Built by {OWNER.name}</a>
      <span aria-hidden="true"> · </span>
      <a href={`mailto:${OWNER.email}`}>{OWNER.email}</a>
    </p>
    <p>
      <Link href="/privacy">Privacy / פרטיות</Link>
      <span aria-hidden="true"> · </span>
      <Link href="/terms">Terms / תנאי שימוש</Link>
    </p>
  </div>;
}
