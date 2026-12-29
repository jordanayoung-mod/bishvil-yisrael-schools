/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "בשביל ישראל · אמי״ת מודיעין", short_name: "בשביל ישראל", lang: "he", dir: "rtl",
    description: "עשרה מפגשים. מסע אחד. הסיפור שלך.", start_url: "/", scope: "/",
    display: "standalone", background_color: "#090B0E", theme_color: "#090B0E",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ] };
}
