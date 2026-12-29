/**
 * @copyright 2026 Jordana Young
 * @author Jordana Young (https://aiwithjordana.com)
 * @license All rights reserved
 */
// A minimal streaming ZIP writer ("stored", no compression: photos are already compressed).
// Each entry is written with a data descriptor, so a file is sent as soon as it is read and the
// server never holds more than one photo in memory. Limit: under 4 GB and 65,535 files (no ZIP64).
const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosTime(d: Date) {
  return { time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), date: ((Math.max(d.getUTCFullYear(), 1980) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate() };
}
type Entry = { name: Uint8Array; crc: number; size: number; offset: number; time: number; date: number };
export class ZipWriter {
  private entries: Entry[] = [];
  private offset = 0;
  private enc = new TextEncoder();
  /** Bytes to send for one file. */
  add(name: string, data: Uint8Array, when = new Date()): Uint8Array {
    const nameBytes = this.enc.encode(name);
    const { time, date } = dosTime(when);
    const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0808, true); head.setUint16(8, 0, true);
    head.setUint16(10, time, true); head.setUint16(12, date, true); head.setUint32(14, 0, true); head.setUint32(18, 0, true); head.setUint32(22, 0, true);
    head.setUint16(26, nameBytes.length, true); head.setUint16(28, 0, true);
    const tail = new DataView(new ArrayBuffer(16));
    tail.setUint32(0, 0x08074b50, true); tail.setUint32(4, crc, true); tail.setUint32(8, data.length, true); tail.setUint32(12, data.length, true);
    const out = new Uint8Array(30 + nameBytes.length + data.length + 16);
    out.set(new Uint8Array(head.buffer), 0); out.set(nameBytes, 30); out.set(data, 30 + nameBytes.length); out.set(new Uint8Array(tail.buffer), 30 + nameBytes.length + data.length);
    this.entries.push({ name: nameBytes, crc, size: data.length, offset: this.offset, time, date });
    this.offset += out.length;
    if (this.offset >= 0xffffffff || this.entries.length >= 0xffff) throw new Error("zip too large");
    return out;
  }
  /** The final bytes: the central directory. */
  finish(): Uint8Array {
    const start = this.offset;
    const parts: Uint8Array[] = [];
    let size = 0;
    for (const e of this.entries) {
      const v = new DataView(new ArrayBuffer(46));
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0808, true); v.setUint16(10, 0, true);
      v.setUint16(12, e.time, true); v.setUint16(14, e.date, true); v.setUint32(16, e.crc, true); v.setUint32(20, e.size, true); v.setUint32(24, e.size, true);
      v.setUint16(28, e.name.length, true); v.setUint32(42, e.offset, true);
      parts.push(new Uint8Array(v.buffer), e.name); size += 46 + e.name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, this.entries.length, true); end.setUint16(10, this.entries.length, true);
    end.setUint32(12, size, true); end.setUint32(16, start, true);
    parts.push(new Uint8Array(end.buffer));
    const out = new Uint8Array(size + 22); let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
}
