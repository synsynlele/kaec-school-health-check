-- Explicit coordinated cutover gate. Legacy calculators remain callable by
-- the guarded security-definer functions, not by the service-role HTTP path.
revoke all on function public.khpos_parent_attendance_server(uuid,jsonb),
 public.khpos_parent_attendance_history_server(uuid,jsonb,text,date) from public,anon,authenticated,service_role;
