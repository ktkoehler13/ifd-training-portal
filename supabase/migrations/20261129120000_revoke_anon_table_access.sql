-- Signed-out (anon) visitors have no legitimate use for any portal table. Row
-- level security already returns no rows to them (no table has an anon
-- policy); removing the table privileges adds a second, independent lock.
-- Signed-in (authenticated) and server (service_role) access is unchanged.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Tables created later by the migration role do not regain anon access.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
