-- Guard both parent attendance reads with the same exact current proof as
-- fees. Existing date-window, closure, term, latest-mark and non-notification
-- calculations are retained unchanged. No writes to attendance or family data.
create function public.khpos_parent_attendance_guarded(p_workspace uuid,p_parent uuid,p_parents jsonb,p_learners jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare verified jsonb; result jsonb;
begin
 select jsonb_agg(jsonb_build_object('id',l.verified_ksi_id,'school',l.verified_school_id,'learner',l.verified_learner_id))
  into verified from khpos_private.parent_portal_verified_links(p_workspace,p_parent,p_parents,p_learners) l;
 -- Notices are deliberately sparse: a verified learner may have no absence.
 -- Never confuse failure of proof with a successful empty notice list.
 result:=public.khpos_parent_attendance_server(p_workspace,verified);
 if jsonb_typeof(result) is distinct from 'array' or exists(
  select 1 from jsonb_array_elements(result) n where n->>'status' is distinct from 'absent'
    or not exists(select 1 from jsonb_array_elements(verified) v where v->>'id'=n->>'id')
 ) then raise exception 'Parent attendance access unavailable.' using errcode='42501'; end if;
 return result;
end $$;

create function public.khpos_parent_attendance_history_guarded(p_workspace uuid,p_parent uuid,p_parents jsonb,p_learners jsonb,p_period text,p_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare verified jsonb; result jsonb;
begin
 select jsonb_agg(jsonb_build_object('id',l.verified_ksi_id,'school',l.verified_school_id,'learner',l.verified_learner_id))
  into verified from khpos_private.parent_portal_verified_links(p_workspace,p_parent,p_parents,p_learners) l;
 result:=public.khpos_parent_attendance_history_server(p_workspace,verified,p_period,p_day);
 -- History must return exactly one current-campus learner record per proven
 -- link, even when no school days are recorded. Never return partial history.
 if jsonb_typeof(result->'learners') is distinct from 'array'
  or jsonb_array_length(result->'learners')<>jsonb_array_length(verified)
  or (select count(distinct h->>'id') from jsonb_array_elements(result->'learners') h)<>jsonb_array_length(verified)
  or exists(select 1 from jsonb_array_elements(verified) v where not exists(
       select 1 from jsonb_array_elements(result->'learners') h where h->>'id'=v->>'id'))
 then raise exception 'Parent attendance history unavailable.' using errcode='42501'; end if;
 return result;
end $$;
revoke all on function public.khpos_parent_attendance_guarded(uuid,uuid,jsonb,jsonb),public.khpos_parent_attendance_history_guarded(uuid,uuid,jsonb,jsonb,text,date) from public,anon,authenticated;
grant execute on function public.khpos_parent_attendance_guarded(uuid,uuid,jsonb,jsonb),public.khpos_parent_attendance_history_guarded(uuid,uuid,jsonb,jsonb,text,date) to service_role;
