-- Manual parent feedback pilot. No pairing is seeded and no client table grants.
create table khpos_private.parent_feedback_pair (
  school_id uuid not null,
  campus_id uuid not null,
  workspace_id uuid not null unique,
  enabled boolean not null default false,
  primary key (school_id, campus_id),
  unique (school_id, campus_id, workspace_id)
);
create table khpos_private.parent_feedback_inbox (
  school_id uuid not null,
  campus_id uuid not null,
  workspace_id uuid not null,
  source_id uuid not null,
  category text not null check (category in ('praise','suggestion','concern')),
  body text not null check (char_length(body) between 10 and 2000),
  submitted_at timestamptz not null,
  received_at timestamptz not null default now(),
  case_status text not null default 'new',
  primary key (school_id,campus_id,workspace_id,source_id),
  foreign key (school_id,campus_id,workspace_id) references khpos_private.parent_feedback_pair(school_id,campus_id,workspace_id)
);
alter table khpos_private.parent_feedback_pair enable row level security;
alter table khpos_private.parent_feedback_inbox enable row level security;
revoke all on khpos_private.parent_feedback_pair, khpos_private.parent_feedback_inbox from public,anon,authenticated,service_role;

create function public.khpos_parent_feedback_scope(p_actor uuid,p_school uuid,p_campus uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare paired_workspace uuid;
begin
  select pair.workspace_id into paired_workspace
  from khpos_private.parent_feedback_pair pair
  join public.khpos_ops_campuses c on c.id=pair.campus_id and c.organisation_id=pair.school_id and c.status='active'
  where pair.school_id=p_school and pair.campus_id=p_campus and pair.enabled
    and public.khpos_family_pair_server(p_school,pair.workspace_id)
    and (select count(*) from public.khpos_integrations i where i.organisation_id=p_school and i.provider='ksi' and i.status='active')=1
    and (select count(*) from public.khpos_ops_campuses c2 where c2.organisation_id=p_school and c2.status='active')=1;
  if paired_workspace is null or not khpos_private.ops_hpd_has_membership(p_actor,p_school)
    or not exists (
      select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
      where a.user_id=p_actor and a.status='active' and r.status='active' and r.organisation_id=p_school
      and a.unit_id is null
      and a.start_date<=(now() at time zone 'Africa/Lagos')::date and (a.end_date is null or a.end_date>=(now() at time zone 'Africa/Lagos')::date)
      and ((r.code='SCHOOL_GUARDIAN' and a.campus_id=p_campus)
        or (r.code='VISION_CUSTODIAN' and (a.campus_id is null or a.campus_id=p_campus)))
    )
  then raise exception 'Feedback sync is not available for this campus' using errcode='42501'; end if;
  return paired_workspace;
end $$;

create function public.khpos_parent_feedback_receive(p_actor uuid,p_school uuid,p_campus uuid,p_workspace uuid,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare inserted_count integer; ids uuid[];
begin
  if public.khpos_parent_feedback_scope(p_actor,p_school,p_campus) is distinct from p_workspace then
    raise exception 'Feedback pairing has changed' using errcode='42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Invalid feedback batch' using errcode='22023';
  end if;
  if jsonb_array_length(p_rows)>25 then
    raise exception 'Feedback batch is too large' using errcode='22023';
  end if;
  insert into khpos_private.parent_feedback_inbox(school_id,campus_id,workspace_id,source_id,category,body,submitted_at)
  select p_school,p_campus,p_workspace,item.id,item.category,item.body,item."createdAt"
  from jsonb_to_recordset(p_rows) as item(id uuid,category text,body text,"createdAt" timestamptz)
  on conflict (school_id,campus_id,workspace_id,source_id) do nothing;
  get diagnostics inserted_count = row_count;
  -- Reject conflicting replays atomically instead of acknowledging edited content.
  if exists (
    select 1 from jsonb_to_recordset(p_rows) as item(id uuid,category text,body text,"createdAt" timestamptz)
    join khpos_private.parent_feedback_inbox saved on saved.school_id=p_school and saved.campus_id=p_campus
      and saved.workspace_id=p_workspace and saved.source_id=item.id
    where (saved.category,saved.body,saved.submitted_at) is distinct from (item.category,item.body,item."createdAt")
  ) then raise exception 'Feedback replay conflicts with stored submission' using errcode='22023'; end if;
  select coalesce(array_agg(distinct item.id),'{}'::uuid[]) into ids from jsonb_to_recordset(p_rows) as item(id uuid);
  return jsonb_build_object('inserted',inserted_count,'ids',ids);
end $$;

revoke all on function public.khpos_parent_feedback_scope(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.khpos_parent_feedback_receive(uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_parent_feedback_scope(uuid,uuid,uuid) to service_role;
grant execute on function public.khpos_parent_feedback_receive(uuid,uuid,uuid,uuid,jsonb) to service_role;
