import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
let pg: PGlite;
const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as
      'select nullif(current_setting(''app.user_id'', true), '''')::uuid';
  `);
  const schema = readFileSync("supabase/schema.sql", "utf8")
    .replace("create extension if not exists pgcrypto;", "")
    .replace("alter publication supabase_realtime add table public.app_settings;", "");
  await pg.exec(schema);
  await pg.query("insert into auth.users(id) values($1),($2)", [a,b]);
  await pg.query("insert into students(id,full_name,kita) values($1,'תלמיד א','י׳1'),($2,'תלמיד ב','י׳1')", [a,b]);
}, 30000);
afterAll(async () => { await pg?.close(); });
describe("Postgres mission award invariants", () => {
  it("awards once on pass, not on INSERT ... ON CONFLICT replay, and awards a class bonus exactly once", async () => {
    await pg.query(`insert into submissions(student_id,station_number,ai_gatekeeper_passed,xp_earned,status)
      values($1,1,true,150,'passed') on conflict(student_id,station_number) do update
      set ai_gatekeeper_passed=true,xp_earned=150`, [a]);
    await pg.query(`insert into submissions(student_id,station_number,ai_gatekeeper_passed,xp_earned,status)
      values($1,1,true,150,'passed') on conflict(student_id,station_number) do update
      set ai_gatekeeper_passed=true,xp_earned=150`, [a]);
    expect((await pg.query<{xp_points:number}>("select xp_points from students where id=$1", [a])).rows[0].xp_points).toBe(150);
    await pg.query(`insert into submissions(student_id,station_number,ai_gatekeeper_passed,xp_earned,status)
      values($1,1,true,100,'passed')`, [b]);
    const scores = (await pg.query<{ xp_points: number }>("select xp_points from students order by id")).rows;
    expect(scores.map(s => s.xp_points)).toEqual([250,200]);
    await pg.query("update submissions set photo_caption='עוד כיתוב' where student_id=$1", [b]);
    expect((await pg.query<{xp_points:number}>("select xp_points from students where id=$1", [b])).rows[0].xp_points).toBe(200);
    expect((await pg.query("select * from squad_bonuses")).rows).toHaveLength(1);
  });
  it("rejects score rewrites or reverting a completed mission", async () => {
    await expect(pg.query("update submissions set xp_earned=9999 where student_id=$1", [a])).rejects.toThrow("immutable");
    await expect(pg.query("update submissions set ai_gatekeeper_passed=false where student_id=$1", [a])).rejects.toThrow("immutable");
  });
  it("awards the code-cracker bonus once, to the whole class of the first student, only while locked", async () => {
    const c = "00000000-0000-4000-8000-0000000000cc";
    await pg.query("insert into auth.users(id) values($1)", [c]);
    await pg.query("insert into students(id,full_name,kita) values($1,'תלמיד ג','י׳2')", [c]);
    const xp = async (id: string) => (await pg.query<{xp_points:number}>("select xp_points from students where id=$1", [id])).rows[0].xp_points;
    const [a0, b0, c0] = [await xp(a), await xp(b), await xp(c)];
    expect((await pg.query<{w:boolean}>("select award_code_crack($1,4,50) w", [a])).rows[0].w).toBe(true);
    expect((await pg.query<{w:boolean}>("select award_code_crack($1,4,50) w", [c])).rows[0].w).toBe(false);
    expect((await pg.query<{w:boolean}>("select award_code_crack($1,4,50) w", [b])).rows[0].w).toBe(false);
    expect([await xp(a), await xp(b), await xp(c)]).toEqual([a0 + 50, b0 + 50, c0]);
    expect((await pg.query<{w:boolean}>("select award_code_crack($1,1,50) w", [c])).rows[0].w).toBe(false);
  });
  it("closes an early-entry game once: a miss takes 200 points off but never below zero, a pass takes none", async () => {
    const d = "00000000-0000-4000-8000-0000000000dd", e = "00000000-0000-4000-8000-0000000000ee";
    await pg.query("insert into auth.users(id) values($1),($2)", [d, e]);
    await pg.query("insert into students(id,full_name,kita,xp_points) values($1,'תלמיד ד','י׳4',1000),($2,'תלמיד ה','י׳4',3)", [d, e]);
    await pg.query("insert into early_games(student_id) values($1),($2)", [d, e]);
    const xp = async (id: string) => (await pg.query<{xp_points:number}>("select xp_points from students where id=$1", [id])).rows[0].xp_points;
    expect((await pg.query<{r:number}>("select resolve_early_game($1,false,200) r", [d])).rows[0].r).toBe(200);
    expect((await pg.query<{r:number}>("select resolve_early_game($1,false,200) r", [d])).rows[0].r).toBe(-1);
    expect(await xp(d)).toBe(800);
    expect((await pg.query<{r:number}>("select resolve_early_game($1,false,200) r", [e])).rows[0].r).toBe(3);
    expect(await xp(e)).toBe(0);
    await pg.query("insert into early_games(student_id) values($1) on conflict do nothing", [a]);
    const before = await xp(a);
    expect((await pg.query<{r:number}>("select resolve_early_game($1,true,200) r", [a])).rows[0].r).toBe(0);
    expect(await xp(a)).toBe(before);
    expect((await pg.query<{passed:boolean}>("select passed from early_games where student_id=$1", [a])).rows[0].passed).toBe(true);
  });
  it("awards trivia at most once and rejects replay", async () => {
    const before = (await pg.query<{xp_points:number}>("select xp_points from students where id=$1", [a])).rows[0].xp_points;
    await pg.query("select attempt_trivia($1,1,'חיים ויצמן')", [a]);
    await expect(pg.query("select attempt_trivia($1,1,'חיים ויצמן')", [a])).rejects.toThrow("already attempted");
    expect((await pg.query<{xp_points:number}>("select xp_points from students where id=$1", [a])).rows[0].xp_points).toBe(before + 75);
  });
  it("awards a teacher-approved MVP once, can undo it, and rejects ineligible submissions", async () => {
    const sub = (await pg.query<{id:string}>("select id from submissions where student_id=$1", [a])).rows[0].id;
    const count = async () => (await pg.query<{mvp_count:number}>("select mvp_count from students where id=$1", [a])).rows[0].mvp_count;
    await pg.query("select set_mvp($1,true)", [sub]);
    await pg.query("select set_mvp($1,true)", [sub]);
    expect(await count()).toBe(1);
    expect((await pg.query<{is_stop_mvp:boolean}>("select is_stop_mvp from submissions where id=$1", [sub])).rows[0].is_stop_mvp).toBe(true);
    await pg.query("select set_mvp($1,true,'התשובה הכי אמיצה')", [sub]);
    expect(await count()).toBe(1);
    expect((await pg.query<{mvp_category:string}>("select mvp_category from submissions where id=$1", [sub])).rows[0].mvp_category).toBe("התשובה הכי אמיצה");
    await pg.query("select set_mvp($1,false)", [sub]);
    await pg.query("select set_mvp($1,false)", [sub]);
    expect(await count()).toBe(0);
    expect((await pg.query<{mvp_category:string|null}>("select mvp_category from submissions where id=$1", [sub])).rows[0].mvp_category).toBeNull();
    await expect(pg.query("select set_mvp('00000000-0000-0000-0000-000000000000',true)")).rejects.toThrow("not found");
  });
  it("lets a teacher recognise a student who has not submitted, without counting the MVP twice later", async () => {
    const mvp = async () => (await pg.query<{mvp_count:number}>("select mvp_count from students where id=$1", [b])).rows[0].mvp_count;
    const before = await mvp();
    await pg.query("select award_mvp_to_student($1,7,'התשובה הכי אמיצה')", [b]);
    await pg.query("select award_mvp_to_student($1,7,'התשובה הכי אמיצה')", [b]);
    expect(await mvp()).toBe(before + 1);
    expect((await pg.query<{passed:boolean;mvp:boolean}>("select ai_gatekeeper_passed passed, is_stop_mvp mvp from submissions where student_id=$1 and station_number=7", [b])).rows[0]).toEqual({ passed: false, mvp: true });
    await pg.query("update submissions set ai_gatekeeper_passed=true, status='passed', xp_earned=100 where student_id=$1 and station_number=7", [b]);
    expect(await mvp()).toBe(before + 1);
  });
  it("isolates student rows and prevents client XP writes and secret reads through RLS", async () => {
    await pg.exec("grant usage on schema public,auth to authenticated; grant select,update on students to authenticated; grant select on stations,submissions,final_summaries to authenticated;");
    await pg.query("select set_config('app.user_id',$1,false)", [a]);
    await pg.exec("set role authenticated");
    try {
      expect((await pg.query("select * from students")).rows).toHaveLength(1);
      expect((await pg.query("select * from stations")).rows).toHaveLength(0);
      // Private scores and sensitivity flags must not be readable by the student, even for their own rows.
      expect((await pg.query("select * from submissions")).rows).toHaveLength(0);
      expect((await pg.query("select * from final_summaries")).rows).toHaveLength(0);
      expect((await pg.query("update students set xp_points=9999 returning id")).rows).toHaveLength(0);
      await expect(pg.query("select attempt_trivia($1,1,'חיים ויצמן')", [a])).rejects.toThrow("permission denied");
    } finally { await pg.exec("reset role"); }
  });
});
