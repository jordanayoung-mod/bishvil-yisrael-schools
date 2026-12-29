import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
vi.mock("server-only", () => ({}));
import { EARLY_GAME_QUESTIONS } from "./early-game-questions";

describe("early-entry game questions", () => {
  it("has a distinct four-digit year for every question", () => {
    const years = EARLY_GAME_QUESTIONS.map(q => q.year);
    expect(years.length).toBeGreaterThanOrEqual(5);
    expect(new Set(years).size).toBe(years.length);
    for (const year of years) expect(year).toMatch(/^\d{4}$/);
  });
  it("never states its own answer in the question", () => {
    for (const q of EARLY_GAME_QUESTIONS) expect(q.text).not.toContain(q.year);
  });
  it("uses no year that appears anywhere else in the app's source or station seed", () => {
    const files = readdirSync("src/lib").filter(f => f.endsWith(".ts") && !f.includes("early-game") && !f.endsWith(".test.ts")).map(f => `src/lib/${f}`)
      .concat(["supabase/schema.sql"]);
    const text = files.map(f => readFileSync(f, "utf8")).join("\n");
    for (const { year } of EARLY_GAME_QUESTIONS) expect(text, `year ${year} is used elsewhere`).not.toMatch(new RegExp(`(?<!\\d)${year}(?!\\d)`));
  });
});
