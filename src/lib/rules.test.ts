import { describe, expect, it } from "vitest";
import { checkReadiness, classRanking, emptyDraft, firstWave, goldenActive, overtakeMessage, shabbatActive, splitSubmissionMedia, stationOpenForStudent } from "./rules";
import { PRACTICE_STATION, STATIONS } from "./stations";
describe("Israel-time Shabbat enforcement", () => {
  it("uses the exact December Israel-time boundaries, independent of host timezone", () => {
    expect(shabbatActive(false, new Date("2026-12-18T13:59:59Z"))).toBe(false);
    expect(shabbatActive(false, new Date("2026-12-18T14:00:00Z"))).toBe(true);
    expect(shabbatActive(false, new Date("2026-12-19T15:59:59Z"))).toBe(true);
    expect(shabbatActive(false, new Date("2026-12-19T16:00:00Z"))).toBe(false);
    expect(shabbatActive(true, new Date("2026-12-23T12:00:00Z"))).toBe(true);
  });
});
describe("mission readiness", () => {
  it("identifies each missing sub-question, including the station-five deep question", () => {
    const draft = emptyDraft(5);
    const missing = checkReadiness(draft, STATIONS[4]);
    expect(missing.map(m => m.field)).toEqual([
      "source_citation_text", "source_own_words_text", "q1", "q2", "q3", "q4", "q5", "q6_deep", "q7", "q8", "q9", "q10",
      "takeaway_text", "photo_caption", "photo"
    ]);
  });
  it("rejects whitespace and requires both web and print URLs or a local photo", () => {
    const draft = { ...emptyDraft(1), source_citation_text: "   ", photo_web_url: "https://example.test/a.webp" };
    expect(checkReadiness(draft, STATIONS[0]).some(m => m.field === "photo")).toBe(true);
    expect(checkReadiness({ ...draft, photo: new Blob(["photo"]) }, STATIONS[0]).some(m => m.field === "photo")).toBe(false);
  });
  it("asks for one file for the station 3 bonus task and flags it when missing", () => {
    const draft = { ...emptyDraft(3), side_quest_completed: true };
    expect(checkReadiness(draft, STATIONS[2]).some(m => m.field === "side_media")).toBe(true);
    expect(checkReadiness({ ...draft, side_media: [new Blob(["one"])] }, STATIONS[2]).some(m => m.field === "side_media")).toBe(false);
  });
  it("allows exactly one photo per station: no extra-photo slots and only the main photo is required", () => {
    for (const st of STATIONS) expect(st.extra_photos_he ?? []).toHaveLength(0);
    const draft = { ...emptyDraft(7), photo: new Blob(["m"]) };
    expect(checkReadiness(draft, STATIONS[6]).some(m => m.field === "photo" || m.field.startsWith("extra_"))).toBe(false);
  });
  it("asks for the source fields everywhere except station 3, which has none", () => {
    expect(STATIONS.filter(s => s.no_source).map(s => s.station_number)).toEqual([3]);
    const field = (st: typeof STATIONS[number]) => checkReadiness(emptyDraft(st.station_number), st).map(m => m.field);
    expect(field(STATIONS[2])).not.toContain("source_citation_text");
    expect(field(STATIONS[2])).not.toContain("source_own_words_text");
    expect(field(STATIONS[3])).toContain("source_citation_text");
    const done = { ...emptyDraft(3), takeaway_text: "x", photo_caption: "x", photo: new Blob(["p"]), answers: Object.fromEntries(STATIONS[2].prompt_questions.map(q => [q.id, "תשובה"])) };
    expect(checkReadiness(done, STATIONS[2])).toEqual([]);
  });
  it("splits one stored media list into bonus-task media and the optional extra photos", () => {
    const station = STATIONS[2]; // one-photo bonus task + optional extras
    expect(splitSubmissionMedia(station, { side_quest_completed: true, side_media_urls: ["p1", "e1", "e2"] })).toEqual({ side: ["p1"], extras: ["e1", "e2"] });
    expect(splitSubmissionMedia(station, { side_quest_completed: false, side_media_urls: ["e1", "e2"] })).toEqual({ side: [], extras: ["e1", "e2"] });
    expect(splitSubmissionMedia(station, { side_quest_completed: true, side_media_urls: ["p1"] })).toEqual({ side: ["p1"], extras: [] });
  });
  it("requires at most one photo per station", () => {
    for (const st of STATIONS) expect(st.side_quest?.media).not.toBe("pair");
  });
  it("matches the requested content changes for stations 4-7", () => {
    const text = (n: number) => STATIONS[n - 1].prompt_questions.map(q => q.label).join("\n");
    expect(text(5)).not.toContain("עובדה לדעה");
    expect(text(5)).not.toContain("אדם חרדי");
    expect(text(5)).not.toContain("מהמרצה או מהרב");
    expect(text(5)).toContain("זהות");
    expect(text(5)).toContain("אלו ואלו");
    expect(STATIONS[4].prompt_questions[5].id).toBe("q6_deep");
    // Stations 6 and 7 follow the real schedule on 18.12: the Kotel yeshiva (09:00) comes before the Old City navigation (10:00).
    expect(STATIONS[5].title_he).toBe("תורה, מקום וחיים");
    expect(STATIONS[6].title_he).toBe("למצוא את הדרך");
    expect(text(7)).not.toContain("רגע של בחירה");
    expect(text(7)).not.toContain("קמעא קמעא —");
    expect(text(7)).not.toContain("מה למדת על עצמך");
    expect(text(6)).not.toContain("השביל הרביעי");
    expect(STATIONS[5].prompt_questions).toHaveLength(7);
    expect(STATIONS[6].prompt_questions).toHaveLength(6);
    expect(text(7)).toContain("1967");
    expect(text(7)).toContain("בגוף ראשון");
    for (const n of [4, 5, 7]) expect(STATIONS[n - 1].etiquette_warning_he).toBe("");
    expect(STATIONS[5].etiquette_warning_he).not.toBe("");
    expect(STATIONS[2].etiquette_warning_he).not.toBe("");
  });
  it("links stations 3-10 to all three pillars without labelling the questions by pillar, and asks for a free-choice photo", () => {
    for (const station of STATIONS.slice(2)) {
      expect(station.pillars).toEqual(["עם ישראל", "ארץ ישראל", "תורת ישראל"]);
      for (const q of station.prompt_questions) expect(/^(עם ישראל|ארץ ישראל|תורת ישראל):/.test(q.label)).toBe(false);
      expect(station.photo_instruction_he).toContain("הסבר למה");
      for (const line of station.extra_photos_he ?? []) { expect(line).toContain("מסמלת"); expect(line).toContain("אפשר להוסיף"); }
    }
  });
  it("awards First Wave only inside the actual 20-minute window", () => {
    const unlocked = "2026-12-17T06:00:00Z", time = Date.parse(unlocked);
    expect(firstWave(unlocked, time - 1)).toBe(false);
    expect(firstWave(unlocked, time)).toBe(true);
    expect(firstWave(unlocked, time + 1200000)).toBe(true);
    expect(firstWave(unlocked, time + 1200001)).toBe(false);
    expect(firstWave(null, time)).toBe(false);
  });
  it("detects an active Golden Hour only before it ends", () => {
    const until = "2026-12-14T10:00:00Z", time = Date.parse(until);
    expect(goldenActive(until, time - 1)).toBe(true);
    expect(goldenActive(until, time)).toBe(false);
    expect(goldenActive(null, time)).toBe(false);
  });
  it("announces class overtakes only when the order changes", () => {
    const first = ["י׳1", "י׳2", "י׳3", "י׳4"];
    expect(overtakeMessage(null, first, "י׳2", true)).toBeNull();
    expect(overtakeMessage(first, first, "י׳2", true)).toBeNull();
    expect(overtakeMessage(first, ["י׳2", "י׳1", "י׳3", "י׳4"], "י׳3", true)).toContain("י׳2 תפסה את המקום הראשון");
    expect(overtakeMessage(first, ["י׳1", "י׳3", "י׳2", "י׳4"], "י׳3", true)).toContain("עקפה את י׳2");
    expect(overtakeMessage(first, ["י׳1", "י׳3", "י׳2", "י׳4"], "י׳2", true)).toContain("י׳3 עקפה את הכיתה שלך");
    expect(overtakeMessage(first, ["י׳2", "י׳1", "י׳3", "י׳4"], "י׳3", false)).toBeNull();
    expect(classRanking([{ kita: "י׳1", xp: 5, total: 1 }, { kita: "י׳2", xp: 9, total: 3 }])).toEqual(["י׳1", "י׳2"]);
    // Standings follow average XP per student, so a bigger class does not win just by having more kids.
    expect(classRanking([{ kita: "י׳1", xp: 900, total: 30 }, { kita: "י׳2", xp: 500, total: 10 }])).toEqual(["י׳2", "י׳1"]);
    // An empty class never divides by zero and ranks last.
    expect(classRanking([{ kita: "י׳1", xp: 0, total: 0 }, { kita: "י׳2", xp: 10, total: 5 }])).toEqual(["י׳2", "י׳1"]);
  });
});

describe("station access after submitting", () => {
  const closed = { globalLocked: true, ownUnlockAt: null, submittedAt: null };
  it("keeps the normal rules before a submission", () => {
    expect(stationOpenForStudent(closed)).toBe(false);
    expect(stationOpenForStudent({ ...closed, globalLocked: false })).toBe(true);
    expect(stationOpenForStudent({ ...closed, ownUnlockAt: "2026-12-14T06:00:00Z" })).toBe(true);
  });
  it("closes a station for the student once they have submitted it, even if staff opened it for everyone", () => {
    const submitted = { submittedAt: "2026-12-14T09:00:00Z" };
    expect(stationOpenForStudent({ globalLocked: false, ownUnlockAt: null, ...submitted })).toBe(false);
    expect(stationOpenForStudent({ globalLocked: true, ownUnlockAt: "2026-12-14T06:00:00Z", ...submitted })).toBe(false);
    expect(stationOpenForStudent({ globalLocked: false, ownUnlockAt: "2026-12-14T06:00:00Z", ...submitted })).toBe(false);
  });
  it("opens again only when the code is entered after the submission", () => {
    const submitted = { submittedAt: "2026-12-14T09:00:00Z" };
    expect(stationOpenForStudent({ globalLocked: false, ownUnlockAt: "2026-12-14T09:00:01Z", ...submitted })).toBe(true);
    expect(stationOpenForStudent({ globalLocked: true, ownUnlockAt: "2026-12-14T10:00:00Z", ...submitted })).toBe(true);
    expect(stationOpenForStudent({ globalLocked: true, ownUnlockAt: "2026-12-14T09:00:00Z", ...submitted })).toBe(false);
  });
});

describe("practice station", () => {
  it("needs only a name and a photo", () => {
    const empty = emptyDraft(0);
    expect(checkReadiness(empty, PRACTICE_STATION).map(m => m.field).sort()).toEqual(["photo", "q1"]);
    const ready = { ...empty, answers: { q1: "דנה" }, photo_web_url: "a", photo_print_url: "b" };
    expect(checkReadiness(ready, PRACTICE_STATION)).toEqual([]);
  });
  it("is station 0 with one question", () => {
    expect(PRACTICE_STATION.station_number).toBe(0);
    expect(PRACTICE_STATION.prompt_questions).toHaveLength(1);
  });
});

describe("minutesHe", () => {
  it("reads long Golden Hours in hours", async () => {
    const { minutesHe } = await import("./rules");
    expect(minutesHe(30)).toBe("30 דקות");
    expect(minutesHe(60)).toBe("שעה");
    expect(minutesHe(270)).toBe("4 שעות ו־30 דקות");
  });
});
