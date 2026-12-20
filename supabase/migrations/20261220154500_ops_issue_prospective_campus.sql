-- Optional prospective campus capture. Existing issue and escalation workflows are unchanged.
-- This never derives Campus/HQ/Vision from a role or assigns a tier to an old event.
create or replace function public.khpos_ops_create_campus_issue_server(
  p_actor_user_id uuid, p_organisation_id uuid, p_campus_id uuid,
  p_title text, p_description text, p_category text, p_severity text,
  p_due_at timestamptz default null
) returns uuid
language plpgsql security invoker set search_path = pg_catalog, pg_temp
as $$
declare
  v_issue uuid;
  v_assignment uuid;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  perform 1 from public.khpos_ops_campuses
    where id=p_campus_id and organisation_id=p_organisation_id and status='active'
    for share;
  if not found then
    raise exception 'An active campus in this organisation is required.';
  end if;

  -- The canonical path still owns membership, entitlement, assignment, reported
  -- events and automatic P1 escalation. None of its effects commit on mismatch.
  v_issue := public.khpos_ops_create_issue_server(
    p_actor_user_id,p_organisation_id,p_title,p_description,p_category,p_severity,p_due_at
  );
  select owner_assignment_id into v_assignment from public.khpos_ops_issues
    where id=v_issue and organisation_id=p_organisation_id and reported_by=p_actor_user_id
      and issue_type='manual' and sensitivity='standard' and campus_id is null;

  perform 1 from public.khpos_ops_role_assignments a
    join public.khpos_ops_roles r on r.id=a.role_id
    where a.id=v_assignment and a.campus_id=p_campus_id and a.user_id=p_actor_user_id
      and a.status='active' and a.start_date<=v_today and (a.end_date is null or a.end_date>=v_today)
      and r.organisation_id=p_organisation_id and r.status='active'
    for share of a,r;
  if not found then
    raise exception 'The existing issue owner must have a current assignment at that campus.';
  end if;

  update public.khpos_ops_issues set campus_id=p_campus_id where id=v_issue;
  insert into public.khpos_ops_issue_events(organisation_id,issue_id,actor_user_id,event_type,metadata)
    values (p_organisation_id,v_issue,p_actor_user_id,'campus_scope_recorded',
      jsonb_build_object('campusId',p_campus_id,'source','validated_issue_owner_assignment'));
  return v_issue;
end
$$;
revoke execute on function public.khpos_ops_create_campus_issue_server(uuid,uuid,uuid,text,text,text,text,timestamptz)
  from public,anon,authenticated;
grant execute on function public.khpos_ops_create_campus_issue_server(uuid,uuid,uuid,text,text,text,text,timestamptz)
  to service_role;
