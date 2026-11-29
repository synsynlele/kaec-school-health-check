-- Only shared campuses and paired school learner mappings can expose attendance to KSI.
create function public.khpos_parent_attendance_server(p_workspace uuid,p_learners jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 if jsonb_typeof(p_learners) is distinct from 'array' or jsonb_array_length(p_learners)>30 then raise exception 'Invalid learner links.'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.day desc,x.id) from (
 select distinct (input.value->>'id')::uuid id,e.school_day as day,'absent'::text as status
 from jsonb_array_elements(p_learners) input
 join public.khpos_integrations i on i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active'
 join public.khpos_ops_learner_anchors a on a.organisation_id=i.organisation_id and a.status='active'
 join public.khpos_family_shares sh on sh.school_id=i.organisation_id and sh.workspace_id=p_workspace and sh.campus_id=a.campus_id and sh.enabled
 join public.organisations o on o.id=i.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 join public.khpos_ops_campuses campus on campus.id=a.campus_id and campus.organisation_id=i.organisation_id and campus.status='active'
 join public.khpos_learner_attendance_settings st on st.campus_id=a.campus_id
 join public.khpos_learner_attendance_events e on e.organisation_id=i.organisation_id and e.campus_id=a.campus_id and e.learner_id=a.id and e.phase='morning' and e.mark='absent' and e.school_day between today-6 and today
 where ((input.value->>'school')::uuid=i.organisation_id and (input.value->>'learner')::uuid=a.id or exists(
 select 1 from public.khpos_ksi_learner_links l where l.school_id=i.organisation_id and l.workspace_id=p_workspace and l.ksi_learner_id=(input.value->>'id')::uuid and l.learner_id=a.id))
 and (e.school_day<today or (now() at time zone 'Africa/Lagos')::time>=st.closes_at)
 and e.id=(select max(m.id) from public.khpos_learner_attendance_events m where m.organisation_id=i.organisation_id and m.campus_id=a.campus_id and m.learner_id=a.id and m.school_day=e.school_day and m.phase='morning')
 and (select m.mark from public.khpos_learner_attendance_events m where m.organisation_id=i.organisation_id and m.campus_id=a.campus_id and m.learner_id=a.id and m.school_day=e.school_day and m.phase='closing' order by m.id desc limit 1) is distinct from 'present'
 and not exists(select 1 from public.khpos_learner_attendance_events m where m.organisation_id=i.organisation_id and m.campus_id=a.campus_id and m.learner_id=a.id and m.school_day=e.school_day and m.phase='release')
 ) x),'[]'::jsonb);
end $$;
revoke all on function public.khpos_parent_attendance_server(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_parent_attendance_server(uuid,jsonb) to service_role;
