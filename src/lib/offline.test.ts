import { describe, expect, it, vi } from "vitest";
vi.mock("idb", () => ({ openDB: vi.fn() }));
import { resilient } from "./offline";

const fresh = () => ({ drafts: new Map<string, unknown>(), cache: new Map<string, unknown>() });
const failingBlobs = () => {
  const saved = new Map<string, any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    saved,
    put: async (_s: string, value: any, key: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      if (value.photo) throw new Error("Failed to write blobs (InvalidBlob)");
      saved.set(key, value); return key;
    },
    get: async (_s: string, key: string) => saved.get(key),
    getAllKeys: async () => [...saved.keys()]
  };
};

describe("resilient local storage", () => {
  it("keeps a draft with a photo in memory when the phone refuses the blob, and saves the text", async () => {
    const real = failingBlobs();
    const db = resilient(real as never, fresh());
    const draft = { takeaway_text: "אחדות בין כולם", photo: new Blob(["x"]) };
    await expect(db.put("drafts", draft, "u:2")).resolves.toBe("u:2");
    expect((await db.get("drafts", "u:2")).photo).toBeInstanceOf(Blob);
    expect(real.saved.get("u:2")).toEqual({ takeaway_text: "אחדות בין כולם" });
  });
  it("uses the phone storage normally and drops the memory copy after a good write", async () => {
    const real = failingBlobs();
    const memory = fresh();
    const db = resilient(real as never, memory);
    await db.put("drafts", { a: 1, photo: new Blob(["x"]) }, "k");
    await db.put("drafts", { a: 2 }, "k");
    expect(memory.drafts.has("k")).toBe(false);
    expect(await db.get("drafts", "k")).toEqual({ a: 2 });
  });
  it("does not throw when reading fails", async () => {
    const db = resilient({ put: async () => 1, get: async () => { throw new Error("x"); }, getAllKeys: async () => { throw new Error("x"); } } as never, fresh());
    expect(await db.get("drafts", "k")).toBeUndefined();
    expect(await db.getAllKeys("drafts")).toEqual([]);
  });
});
