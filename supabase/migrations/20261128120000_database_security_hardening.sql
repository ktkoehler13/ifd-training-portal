-- Security hardening from the Supabase security advisor (Nov 28). No data or
-- workflow behavior changes for signed-in users.

-- 1. Signed-out (anon) visitors could call these SECURITY DEFINER functions.
--    Each already refuses callers without an active personnel record, but
--    anonymous callers have no legitimate use for them. Signed-in and
--    server-role access are unchanged.
--    Signed-in access is restated explicitly (production already grants it).
revoke execute on function public.current_personnel_id() from public, anon;
grant execute on function public.current_personnel_id() to authenticated, service_role;
revoke execute on function public.current_personnel_is_active() from public, anon;
grant execute on function public.current_personnel_is_active() to authenticated, service_role;
revoke execute on function public.current_personnel_role() from public, anon;
grant execute on function public.current_personnel_role() to authenticated, service_role;
revoke execute on function public.is_personnel_administrator() from public, anon;
grant execute on function public.is_personnel_administrator() to authenticated, service_role;
revoke execute on function public.is_personnel_routing_role() from public, anon;
grant execute on function public.is_personnel_routing_role() to authenticated, service_role;
revoke execute on function public.deputy_return_training_request(uuid, text) from public, anon;
grant execute on function public.deputy_return_training_request(uuid, text) to authenticated, service_role;
revoke execute on function public.mto_return_training_request(uuid, text) from public, anon;
grant execute on function public.mto_return_training_request(uuid, text) to authenticated, service_role;
revoke execute on function public.reserve_training_request_signature_action(uuid, text) from public, anon;
grant execute on function public.reserve_training_request_signature_action(uuid, text) to authenticated, service_role;
revoke execute on function public.resubmit_training_request(uuid) from public, anon;
grant execute on function public.resubmit_training_request(uuid) to authenticated, service_role;
revoke execute on function public.submit_training_request(uuid) from public, anon;
grant execute on function public.submit_training_request(uuid) to authenticated, service_role;
--    Legacy direct approval RPCs: already unavailable to signed-in users.
revoke execute on function public.deputy_approve_training_request(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.deputy_deny_training_request(uuid, text) from public, anon, authenticated;
revoke execute on function public.mto_approve_training_request(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.mto_deny_training_request(uuid, text) from public, anon, authenticated;

-- 2. Legacy magic-link pre-check, unused since password sign-in. It confirms
--    whether a badge/email pair exists, so no client role should call it.
revoke execute on function public.personnel_login_allowed(text, text) from public, anon, authenticated;
grant execute on function public.personnel_login_allowed(text, text) to service_role;

-- 3. Pin the search path on the two immutability trigger functions.
alter function public.guard_compensation_history() set search_path = public;
alter function public.guard_city_authorization_files() set search_path = public;
