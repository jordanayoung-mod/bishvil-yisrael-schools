/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
"use client";
export async function downloadJournalPdf(container: HTMLElement, filename: string, progress?: (current: number, total: number) => void) {
  const [{ jsPDF }, { toCanvas, getFontEmbedCSS }] = await Promise.all([import("jspdf"), import("html-to-image")]);
  await document.fonts.ready;
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pages = Array.from(container.querySelectorAll<HTMLElement>(".paper-page"));
  const fontEmbedCSS = await getFontEmbedCSS(container);
  let first = true;
  for (const [index, page] of pages.entries()) {
    progress?.(index + 1, pages.length);
    await new Promise(resolve => requestAnimationFrame(resolve));
    const canvas = await toCanvas(page, { pixelRatio: 2, fontEmbedCSS, cacheBust: false });
    const sliceHeight = Math.floor(canvas.width * 297 / 210);
    for (let offset = 0; offset < canvas.height; offset += sliceHeight) {
      if (!first) pdf.addPage();
      first = false;
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = Math.min(sliceHeight, canvas.height - offset);
      const context = slice.getContext("2d");
      if (!context) throw new Error("לא ניתן ליצור את היומן בדפדפן הזה.");
      context.drawImage(canvas, 0, offset, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      pdf.addImage(slice.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, 210, slice.height * 210 / canvas.width);
      slice.width = 0; slice.height = 0;
    }
    canvas.width = 0; canvas.height = 0;
  }
  pdf.save(filename);
}
