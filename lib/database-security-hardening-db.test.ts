import assert from "node:assert/strict";
import { before, after, describe, it } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

// Runs the full migration chain and checks the Nov 28 hardening: signed-out
// visitors cannot call privileged functions, signed-in access is unchanged.
describe("database security hardening", () => {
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
    for (const file of (await readdir("supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
      try { await db.exec(await readFile(`supabase/migrations/${file}`, "utf8")); }
      catch (error) { throw new Error(`Migration failed: ${file}`, { cause: error }); }
    }
  });
  after(async () => { await db.close(); });

  const can = async (role: string, fn: string) =>
    (await db.query<{ ok: boolean }>("select has_function_privilege($1, $2::regprocedure, 'execute') as ok", [role, `public.${fn}`])).rows[0].ok;

  it("leaves no SECURITY DEFINER function in public callable by signed-out visitors", async () => {
    const open = (await db.query<{ fn: string }>(`select p.oid::regprocedure::text as fn from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute') order by 1`)).rows.map((r) => r.fn);
    assert.deepEqual(open, []);
  });

  it("keeps signed-in access to the helpers and workflow functions the portal uses", async () => {
    for (const fn of ["current_personnel_id()", "current_personnel_role()", "is_personnel_administrator()", "submit_training_request(uuid)", "resubmit_training_request(uuid)", "mto_return_training_request(uuid,text)"]) {
      assert.equal(await can("authenticated", fn), true, fn);
      assert.equal(await can("anon", fn), false, fn);
    }
  });

  it("closes the legacy badge/email pre-check to every client role", async () => {
    for (const role of ["anon", "authenticated"]) assert.equal(await can(role, "personnel_login_allowed(text,text)"), false, role);
  });

  it("pins the search path on the immutability triggers", async () => {
    const rows = (await db.query<{ proname: string; proconfig: string[] | null }>("select proname, proconfig from pg_proc where proname in ('guard_compensation_history','guard_city_authorization_files') order by proname")).rows;
    assert.equal(rows.length, 2);
    for (const row of rows) assert.ok(row.proconfig?.includes("search_path=public"), row.proname);
  });
});
