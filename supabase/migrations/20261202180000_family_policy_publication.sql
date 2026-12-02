-- Family distribution is opt-in, version-bound and separate from the internal policy register.
create table public.khpos_ops_family_policy_publications (
  policy_version_id uuid primary key references public.khpos_ops_policy_versions(id) on delete restrict,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  parents_mode text not null default 'hidden' check (parents_mode in ('hidden','read','acknowledge')),
  learners_mode text not null default 'hidden' check (learners_mode in ('hidden','read','acknowledge')),
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now()
);
create index khpos_family_policy_school_idx on public.khpos_ops_family_policy_publications(organisation_id);
create table public.khpos_ops_family_policy_acknowledgements (
  policy_version_id uuid not null references public.khpos_ops_family_policy_publications(policy_version_id) on delete restrict,
  workspace_id uuid not null,
  viewer text not null check (viewer in ('parent','learner')),
  ksi_actor_id uuid not null,
  acknowledged_at timestamptz not null default now(),
  primary key(policy_version_id,workspace_id,viewer,ksi_actor_id)
);
alter table public.khpos_ops_family_policy_publications enable row level security;
alter table public.khpos_ops_family_policy_acknowledgements enable row level security;
revoke all on public.khpos_ops_family_policy_publications,public.khpos_ops_family_policy_acknowledgements from public,anon,authenticated,service_role;

create function public.khpos_family_policy_admin(p_actor uuid,p_school uuid,p_action text,p_version uuid default null,p_parents text default 'hidden',p_learners text default 'hidden')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  custodian boolean;
begin
  if not exists(
    select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id
    where m.user_id=p_actor and m.organisation_id=p_school and m.status='active'
      and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
  ) or not exists(
    select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
    where a.user_id=p_actor and a.status='active' and r.organisation_id=p_school and r.status='active'
      and r.code in ('SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN')
  ) then raise exception 'School leadership access is required.' using errcode='42501'; end if;
  select exists(
    select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
    where a.user_id=p_actor and a.status='active' and r.organisation_id=p_school and r.status='active' and r.code='SCHOOL_CUSTODIAN'
  ) into custodian;
  if p_action='set' then
    if not custodian then raise exception 'The School Custodian controls family publication.' using errcode='42501'; end if;
    if p_parents is null or p_learners is null or p_parents not in ('hidden','read','acknowledge') or p_learners not in ('hidden','read','acknowledge') then
      raise exception 'Choose valid family audiences.' using errcode='22023';
    end if;
    perform 1 from public.khpos_ops_policies p join public.khpos_ops_policy_versions v on v.policy_id=p.id
      where p.organisation_id=p_school and p.status='active' and v.id=p_version and v.status='active' and v.approved_at is not null
      for update of p;
    if not found then raise exception 'Only the current approved school policy version may be shared.' using errcode='42501'; end if;
    insert into public.khpos_ops_family_policy_publications(policy_version_id,organisation_id,parents_mode,learners_mode,changed_by)
      values(p_version,p_school,p_parents,p_learners,p_actor)
    on conflict(policy_version_id) do update set parents_mode=excluded.parents_mode,learners_mode=excluded.learners_mode,
      changed_by=excluded.changed_by,changed_at=now()
      where khpos_ops_family_policy_publications.organisation_id=p_school;
  elsif p_action is distinct from 'list' then
    raise exception 'Invalid family publication action.' using errcode='22023';
  end if;
  return jsonb_build_object('canPublish',custodian,'publications',coalesce((
    select jsonb_agg(jsonb_build_object('versionId',f.policy_version_id,'parents',f.parents_mode,'learners',f.learners_mode,
      'parentAcknowledged',(select count(*) from public.khpos_ops_family_policy_acknowledgements a where a.policy_version_id=f.policy_version_id and a.viewer='parent'),
      'learnerAcknowledged',(select count(*) from public.khpos_ops_family_policy_acknowledgements a where a.policy_version_id=f.policy_version_id and a.viewer='learner'),
      'changedAt',f.changed_at))
    from public.khpos_ops_family_policy_publications f where f.organisation_id=p_school
  ),'[]'::jsonb));
end $$;
revoke all on function public.khpos_family_policy_admin(uuid,uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.khpos_family_policy_admin(uuid,uuid,text,uuid,text,text) to service_role;

-- The server-to-server KSI bridge is the only caller. KSI supplies active learner relationships,
-- derived from the signed-in parent or learner account, never a browser-supplied school identifier.
create function public.khpos_family_policies_server(p_workspace uuid,p_viewer text,p_actor uuid,p_learners jsonb,p_ack_version uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  visible jsonb;
begin
  if p_workspace is null or p_actor is null or p_viewer is null or p_viewer not in ('parent','learner') or
    jsonb_typeof(p_learners) is distinct from 'array' or jsonb_array_length(p_learners)>30 or
    (p_viewer='learner' and jsonb_array_length(p_learners)<>1) then
    raise exception 'Invalid family policy context.' using errcode='22023';
  end if;
  -- Serialize acknowledgement with approval or withdrawal of the policy.
  if p_ack_version is not null then
    perform 1 from public.khpos_ops_policies p join public.khpos_ops_policy_versions v on v.policy_id=p.id
      where v.id=p_ack_version for update of p;
  end if;
  with requested as (
    select * from jsonb_to_recordset(p_learners) as r(id uuid,school uuid,learner uuid)
  ), candidates as (
    select distinct r.id,i.organisation_id as school_id,a.id as learner_id
    from requested r
    join public.khpos_integrations i on i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active'
    join public.organisations o on o.id=i.organisation_id and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
    left join public.khpos_ksi_learner_links l on l.school_id=i.organisation_id and l.workspace_id=p_workspace and l.ksi_learner_id=r.id
    join public.khpos_ops_learner_anchors a on a.organisation_id=i.organisation_id and a.status='active'
      and (a.id=l.learner_id or (i.organisation_id=r.school and a.id=r.learner))
    join public.khpos_ops_campuses c on c.id=a.campus_id and c.organisation_id=a.organisation_id and c.status='active'
  ), schools as (
    select distinct x.school_id from candidates x where not exists(
      select 1 from candidates other where other.id=x.id and (other.school_id,other.learner_id)<>(x.school_id,x.learner_id)
    )
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',v.id,'school',o.name,'title',p.name,'version',v.version,'effectiveDate',v.effective_date,
    'purpose',v.purpose,'scope',v.scope,'principles',v.principles,'statements',v.policy_statements,'rules',v.rules,'exceptions',v.exceptions,
    'acknowledgementRequired',mode.value='acknowledge','acknowledgedAt',a.acknowledged_at
  ) order by o.name,p.name,v.id),'[]'::jsonb) into visible
  from schools s
  join public.organisations o on o.id=s.school_id
  join public.khpos_ops_family_policy_publications f on f.organisation_id=s.school_id
  join public.khpos_ops_policy_versions v on v.id=f.policy_version_id and v.status='active' and v.approved_at is not null
  join public.khpos_ops_policies p on p.id=v.policy_id and p.organisation_id=s.school_id and p.status='active'
  cross join lateral (select case when p_viewer='parent' then f.parents_mode else f.learners_mode end as value) mode
  left join public.khpos_ops_family_policy_acknowledgements a on a.policy_version_id=v.id and a.workspace_id=p_workspace and a.viewer=p_viewer and a.ksi_actor_id=p_actor
  where mode.value in ('read','acknowledge');

  if p_ack_version is not null then
    if not exists(select 1 from jsonb_array_elements(visible) x where x->>'id'=p_ack_version::text and x->>'acknowledgementRequired'='true') then
      raise exception 'This policy version is not available for acknowledgement.' using errcode='42501';
    end if;
    insert into public.khpos_ops_family_policy_acknowledgements(policy_version_id,workspace_id,viewer,ksi_actor_id)
      values(p_ack_version,p_workspace,p_viewer,p_actor) on conflict do nothing;
    -- Return the current receipt and list without writing or trusting any client timestamp.
    return public.khpos_family_policies_server(p_workspace,p_viewer,p_actor,p_learners,null);
  end if;
  return visible;
end $$;
revoke all on function public.khpos_family_policies_server(uuid,text,uuid,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.khpos_family_policies_server(uuid,text,uuid,jsonb,uuid) to service_role;


-- A policy retirement is an audited withdrawal, never a deletion.
create table public.khpos_ops_policy_retirements (
  policy_id uuid primary key references public.khpos_ops_policies(id) on delete restrict,
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  retired_by uuid not null references auth.users(id),
  retired_at timestamptz not null default now(),
  reason text not null check(length(btrim(reason)) between 10 and 1000)
);
alter table public.khpos_ops_policy_retirements enable row level security;
revoke all on public.khpos_ops_policy_retirements from public,anon,authenticated,service_role;

create function public.khpos_policy_maintenance_server(p_actor uuid,p_school uuid,p_action text,p_policy uuid default null,p_reason text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner boolean;
  target public.khpos_ops_policies%rowtype;
begin
  if not exists(select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id
    where m.organisation_id=p_school and m.user_id=p_actor and m.status='active'
      and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements))
    or not exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
    where a.user_id=p_actor and a.status='active' and r.organisation_id=p_school and r.status='active'
      and r.code in ('SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN')) then
    raise exception 'School leadership access is required.' using errcode='42501';
  end if;
  select exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
    where a.user_id=p_actor and a.status='active' and r.organisation_id=p_school and r.status='active' and r.code='SCHOOL_CUSTODIAN') into owner;
  if p_action='archive' then
    if not owner then raise exception 'Only the School Custodian can archive a policy.' using errcode='42501'; end if;
    if coalesce(length(btrim(p_reason)),0) not between 10 and 1000 then
      raise exception 'Give a substantive reason for archival.' using errcode='22023';
    end if;
    select * into target from public.khpos_ops_policies where id=p_policy and organisation_id=p_school and status<>'retired' for update;
    if not found then raise exception 'Policy not available in this school.' using errcode='42501'; end if;
    -- Protect institutional controls and linked processes/role charters. Only independent custom policies can be retired here.
    if target.code not like '%-CUSTOM-%' or target.priority='C0'
      or exists(select 1 from public.khpos_ops_processes p where p.organisation_id=p_school and p.status<>'retired' and target.code=any(p.governing_policy_codes))
      or exists(select 1 from public.khpos_ops_role_charters c join public.khpos_ops_roles r on r.id=c.role_id
        where r.organisation_id=p_school and c.status='active' and target.code=any(c.required_policy_codes))
      or exists(select 1 from public.khpos_ops_policy_versions v where v.policy_id=p_policy and v.status in ('draft','in_review')) then
      raise exception 'This policy is a protected control, linked to another requirement, or has an open revision. Resolve those dependencies first.' using errcode='22023';
    end if;
    update public.khpos_ops_policy_versions set status='superseded' where policy_id=p_policy and status='active';
    update public.khpos_ops_policies set status='retired',updated_at=now() where id=p_policy;
    insert into public.khpos_ops_policy_retirements(policy_id,organisation_id,retired_by,reason)
      values(p_policy,p_school,p_actor,btrim(p_reason));
    return jsonb_build_object('archived',true);
  elsif p_action='archives' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'code',p.code,'reason',r.reason,'retiredAt',r.retired_at,
      'versions',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'version',v.version,'purpose',v.purpose,'scope',v.scope,'principles',v.principles,
        'policyStatements',v.policy_statements,'rolesResponsibilities',v.roles_responsibilities,'rules',v.rules,'exceptions',v.exceptions,'escalation',v.escalation,'recordsEvidence',v.records_evidence,
        'effectiveDate',v.effective_date,'reviewDate',v.review_date,'approvedAt',v.approved_at,'status',v.status) order by v.version desc)
        from public.khpos_ops_policy_versions v where v.policy_id=p.id),'[]'::jsonb)) order by r.retired_at desc)
      from public.khpos_ops_policy_retirements r join public.khpos_ops_policies p on p.id=r.policy_id and p.organisation_id=r.organisation_id
      where r.organisation_id=p_school),'[]'::jsonb);
  elsif p_action='staff' then
    if not exists(select 1 from public.khpos_ops_policies p join public.khpos_ops_policy_versions v on v.policy_id=p.id
      where p.id=p_policy and p.organisation_id=p_school and p.status='active' and v.status='active') then
      raise exception 'An active policy in this school is required.' using errcode='42501';
    end if;
    return coalesce((select jsonb_agg(jsonb_build_object('id',x.user_id,'name',x.name,'roles',x.roles,'acknowledgedAt',ack.acknowledged_at) order by x.name,x.user_id)
      from (
        select a.user_id,coalesce(max(s.display_name),'School account') as name,array_agg(distinct r.title order by r.title) as roles
        from public.khpos_ops_policy_roles pr join public.khpos_ops_roles r on r.id=pr.role_id and r.organisation_id=p_school and r.status='active'
        join public.khpos_ops_role_assignments a on a.role_id=r.id and a.status='active'
        join public.organisation_memberships m on m.user_id=a.user_id and m.organisation_id=p_school and m.status='active'
        left join public.khpos_ops_staff s on s.user_id=a.user_id and s.organisation_id=p_school and s.status='active'
        where pr.policy_id=p_policy and pr.requirement_type='mandatory'
        group by a.user_id
      ) x
      join public.khpos_ops_policy_versions v on v.policy_id=p_policy and v.status='active'
      left join public.khpos_ops_policy_acknowledgements ack on ack.policy_version_id=v.id and ack.organisation_id=p_school and ack.user_id=x.user_id),'[]'::jsonb);
  end if;
  raise exception 'Unknown policy maintenance action.' using errcode='22023';
end $$;
revoke all on function public.khpos_policy_maintenance_server(uuid,uuid,text,uuid,text) from public,anon,authenticated;
grant execute on function public.khpos_policy_maintenance_server(uuid,uuid,text,uuid,text) to service_role;

-- Lightweight scoped alerts: no full Institutional Library load, no new scheduler.
create function public.khpos_policy_alerts_server(p_actor uuid,p_school uuid,p_day date)
returns jsonb language sql stable security definer set search_path='' as $$
 with membership as (
   select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id
   where m.user_id=p_actor and m.organisation_id=p_school and m.status='active'
     and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
 ), roles as (
   select r.id,r.code from public.khpos_ops_roles r join public.khpos_ops_role_assignments a on a.role_id=r.id
   where r.organisation_id=p_school and r.status='active' and a.user_id=p_actor and a.status='active'
 ), active_policies as (
   select p.id,p.name,p.code,v.id as version_id,v.review_date
   from public.khpos_ops_policies p join public.khpos_ops_policy_versions v on v.policy_id=p.id and v.status='active'
   where p.organisation_id=p_school and p.status='active' and exists(select 1 from membership)
 ), notices as (
   select 'policy-ack:'||p.version_id::text as id,'Acknowledge school policy' as title,p.name as detail,null::date as due,'policy_acknowledgement' as category
   from active_policies p where exists(select 1 from public.khpos_ops_policy_roles pr join roles r on r.id=pr.role_id where pr.policy_id=p.id and pr.requirement_type='mandatory')
   and not exists(select 1 from public.khpos_ops_policy_acknowledgements a where a.organisation_id=p_school and a.policy_version_id=p.version_id and a.user_id=p_actor)
   union all
   select 'policy-review:'||p.version_id::text,'Review school policy',p.name,p.review_date,'policy_review'
   from active_policies p where p.review_date<=p_day+7 and exists(select 1 from roles where code in ('SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN'))
 )
 select coalesce(jsonb_agg(to_jsonb(n) order by n.due nulls last,n.id),'[]'::jsonb) from notices n;
$$;
revoke all on function public.khpos_policy_alerts_server(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.khpos_policy_alerts_server(uuid,uuid,date) to service_role;


-- Source files are restricted evidence for drafting, not public policy documents.
-- Storage objects are accessed only by the authenticated server endpoint.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('khpos-policy-sources','khpos-policy-sources',false,2097152,array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict(id) do nothing;
create policy khpos_policy_source_privacy on storage.objects as restrictive for all to anon,authenticated
using (bucket_id<>'khpos-policy-sources') with check (bucket_id<>'khpos-policy-sources');
create table public.khpos_ops_policy_sources (
 id uuid primary key default gen_random_uuid(),
 organisation_id uuid not null references public.organisations(id) on delete cascade,
 policy_version_id uuid not null references public.khpos_ops_policy_versions(id) on delete restrict,
 file_name text not null check(length(file_name) between 1 and 180),
 media_type text not null check(media_type in ('application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
 byte_size integer not null check(byte_size between 1 and 2097152),
 object_key text not null unique,
 uploaded_by uuid not null references auth.users(id),
 uploaded_at timestamptz not null default now()
);
alter table public.khpos_ops_policy_sources enable row level security;
revoke all on public.khpos_ops_policy_sources from public,anon,authenticated,service_role;

create function public.khpos_policy_sources_server(p_actor uuid,p_school uuid,p_version uuid,p_action text,p_source uuid default null,p_file jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_policy uuid;
 v_version public.khpos_ops_policy_versions%rowtype;
 v_source public.khpos_ops_policy_sources%rowtype;
begin
 if not exists(select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id
   where m.organisation_id=p_school and m.user_id=p_actor and m.status='active'
    and o.status='active' and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements))
  or not exists(select 1 from public.khpos_ops_role_assignments a join public.khpos_ops_roles r on r.id=a.role_id
   where a.user_id=p_actor and a.status='active' and r.organisation_id=p_school and r.status='active'
    and r.code in ('SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR','SKILL_INSPECTOR','SECTIONAL_PROMOTER')) then
  raise exception 'School leadership access is required.' using errcode='42501';
 end if;
 select p.id into v_policy from public.khpos_ops_policies p join public.khpos_ops_policy_versions v on v.policy_id=p.id
  where p.organisation_id=p_school and v.id=p_version;
 if not found then raise exception 'Policy revision not in this school.' using errcode='42501'; end if;
 if p_action in ('check','add') then
  -- Same lock order as approval / archival. No files may be attached after submission.
  perform 1 from public.khpos_ops_policies p where p.id=v_policy and p.status<>'retired' for update;
  if not found then raise exception 'Policy unavailable.' using errcode='42501'; end if;
  select * into v_version from public.khpos_ops_policy_versions v where v.id=p_version and v.policy_id=v_policy for update;
  if v_version.status<>'draft' or v_version.author_id is distinct from p_actor then
   raise exception 'Only the author may attach source documents to an open draft.' using errcode='42501';
  end if;
  if (select count(*) from public.khpos_ops_policy_sources s where s.policy_version_id=p_version)>=5 then
   raise exception 'At most five source files may be attached per draft.' using errcode='22023';
  end if;
  if p_action='check' then return jsonb_build_object('allowed',true); end if;
  if p_source is null or p_file is null then raise exception 'Invalid source document.' using errcode='22023'; end if;
  insert into public.khpos_ops_policy_sources(id,organisation_id,policy_version_id,file_name,media_type,byte_size,object_key,uploaded_by)
  values(p_source,p_school,p_version,p_file->>'name',p_file->>'type',(p_file->>'size')::integer,
    p_school::text||'/'||p_version::text||'/'||p_source::text,p_actor);
 elsif p_action='download' then
  select * into v_source from public.khpos_ops_policy_sources s where s.organisation_id=p_school and s.policy_version_id=p_version and s.id=p_source;
  if not found then raise exception 'Source file unavailable.' using errcode='42501'; end if;
  return jsonb_build_object('path',v_source.object_key,'name',v_source.file_name,'type',v_source.media_type);
 elsif p_action is distinct from 'list' then
  raise exception 'Unknown source file action.' using errcode='22023';
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.file_name,'type',s.media_type,'size',s.byte_size,'uploadedAt',s.uploaded_at) order by s.uploaded_at)
   from public.khpos_ops_policy_sources s where s.organisation_id=p_school and s.policy_version_id=p_version),'[]'::jsonb);
end $$;
revoke all on function public.khpos_policy_sources_server(uuid,uuid,uuid,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_policy_sources_server(uuid,uuid,uuid,text,uuid,jsonb) to service_role;
