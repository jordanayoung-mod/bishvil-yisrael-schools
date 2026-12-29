import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, ZipWriter } from "./zip";

describe("zip writer", () => {
  it("computes the standard CRC-32", () => { expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926); });
  it("writes an archive that unzip accepts, with Hebrew names", () => {
    const z = new ZipWriter(), a = new Uint8Array(5000).map((_, i) => i % 251), b = new TextEncoder().encode("שלום");
    const bytes = [z.add("י׳1/דנה כהן/station-01-print.jpg", a), z.add("י׳1/captions.csv", b), z.finish()];
    const dir = mkdtempSync(join(tmpdir(), "zip-")); const file = join(dir, "t.zip");
    writeFileSync(file, Buffer.concat(bytes));
    try { execFileSync("unzip", ["-tq", file]); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return; throw e; }
    execFileSync("unzip", ["-qo", file, "-d", dir]);
    expect(Buffer.compare(readFileSync(join(dir, "י׳1/דנה כהן/station-01-print.jpg")), Buffer.from(a))).toBe(0);
    expect(readFileSync(join(dir, "י׳1/captions.csv"), "utf8")).toBe("שלום");
  });
});
