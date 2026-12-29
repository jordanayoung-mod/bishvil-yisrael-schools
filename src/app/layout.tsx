/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { Metadata, Viewport } from "next";
import { OWNER } from "@/lib/owner";
import { Karantina, Rubik, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { Pwa } from "@/components/pwa";
import "./globals.css";
const display = Karantina({ subsets: ["hebrew", "latin"], weight: "700", variable: "--font-display", display: "swap" });
const body = Rubik({ subsets: ["hebrew", "latin"], weight: ["400", "500", "700"], variable: "--font-body", display: "swap" });
const telemetry = Space_Grotesk({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-telemetry", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono", display: "swap" });
export const metadata: Metadata = {
  title: "בשביל ישראל | אמי״ת מודיעין", description: "בונים אישיות. עשרה מפגשים, מסע אחד, הסיפור שלך.",
  authors: [{ name: OWNER.name, url: OWNER.url }], creator: OWNER.name, publisher: OWNER.name,
  other: { copyright: `© ${OWNER.year} ${OWNER.name}. All rights reserved.` },
  openGraph: { siteName: "בשביל ישראל", title: "בשביל ישראל | אמי״ת מודיעין", description: "בונים אישיות. עשרה מפגשים, מסע אחד, הסיפור שלך.", locale: "he_IL", type: "website" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "בשביל ישראל", statusBarStyle: "black-translucent" }
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#090B0E" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="he" dir="rtl"><body className={`${display.variable} ${body.variable} ${telemetry.variable} ${mono.variable}`}>
    <Pwa/>{children}
  </body></html>;
}
