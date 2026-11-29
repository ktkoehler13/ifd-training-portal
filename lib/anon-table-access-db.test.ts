import assert from "node:assert/strict";
import { before, after, describe, it } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Runs the full migration chain with Supabase-like default grants and checks
// that signed-out visitors hold no table privileges while signed-in access stays.
describe("signed-out table access", () => {
  let db: PGlite;
  before(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
      create schema auth;
      create table auth.users (id uuid primary key, email text unique);
      create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
      grant usage on schema auth, public to authenticated, anon, service_role;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
      create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1, '/') $$;
    `);
    for (const file of (await readdir("supabase/migrations")).filter((f) => f.endsWith(".sql") && !f.includes(" ")).sort()) {
      try { await db.exec(await readFile(`supabase/migrations/${file}`, "utf8")); }
      catch (error) { throw new Error(`Migration failed: ${file}`, { cause: error }); }
    }
  });
  after(async () => { await db.close(); });

  const tablesWith = async (role: string) =>
    (await db.query<{ relname: string }>(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relkind='r' and (has_table_privilege($1, c.oid, 'SELECT') or has_table_privilege($1, c.oid, 'INSERT')
        or has_table_privilege($1, c.oid, 'UPDATE') or has_table_privilege($1, c.oid, 'DELETE')) order by 1`, [role])).rows.map((r) => r.relname);

  it("gives signed-out visitors no privileges on any portal table", async () => {
    assert.deepEqual(await tablesWith("anon"), []);
  });

  it("keeps signed-in access to the personnel and request tables", async () => {
    const signedIn = await tablesWith("authenticated");
    for (const table of ["personnel", "training_requests", "personnel_signatures"]) assert.ok(signedIn.includes(table), table);
  });

  it("does not grant signed-out visitors access to tables created later", async () => {
    await db.exec("create table public.future_table (id int)");
    assert.equal((await db.query<{ ok: boolean }>("select has_table_privilege('anon', 'public.future_table', 'SELECT') as ok")).rows[0].ok, false);
    await db.exec("drop table public.future_table");
  });
});
