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
