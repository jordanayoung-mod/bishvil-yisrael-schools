/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
import { useEffect } from "react";
export function Pwa() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(error => console.error("Service worker registration failed", error));
    }
    if (navigator.storage?.persist) navigator.storage.persist().catch(error => console.error("Persistent storage request failed", error));
  }, []);
  return null;
}
