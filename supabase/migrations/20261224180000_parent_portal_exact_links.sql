-- Refactor verified parent/learner/workspace/campus proof from the January
-- fee guard without changing fee calculations. Both parent attendance reads
-- consume the same private, all-or-nothing proof; never grant it to clients.
create function khpos_private.parent_portal_verified_links(p_workspace uuid,p_parent uuid,p_parents jsonb,p_learners jsonb)
returns table(verified_ksi_id uuid,verified_school_id uuid,verified_learner_id uuid,verified_campus_id uuid)
language plpgsql stable security definer set search_path='' as $$
declare bound_school uuid; schools uuid[]; parents uuid[]; local_parent uuid; learners uuid[]; local_learner uuid; campus uuid; r record;
begin
 if p_workspace is null or p_parent is null or jsonb_typeof(p_parents) is distinct from 'array'
  or jsonb_typeof(p_learners) is distinct from 'array'
  then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;
 if jsonb_array_length(p_parents)>30 or jsonb_array_length(p_learners) not between 1 and 30
  then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;
 if exists(select 1 from jsonb_to_recordset(p_parents) as x(school uuid,parent uuid) where x.school is null or x.parent is null)
  or exists(select 1 from jsonb_to_recordset(p_learners) as x(id uuid,school uuid,learner uuid)
    where x.id is null or (x.school is null) is distinct from (x.learner is null))
  or (select count(distinct x.id) from jsonb_to_recordset(p_learners) as x(id uuid))<>jsonb_array_length(p_learners)
  then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;

 -- A KSI school workspace must match one active KHP-OS school integration.
 select array_agg(i.organisation_id) into schools from public.khpos_integrations i
 where i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active';
 if cardinality(schools) is distinct from 1 then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;
 bound_school:=schools[1];
 if not exists(select 1 from public.organisations o where o.id=bound_school and o.status='active' and o.partner_status='active'
   and 'khpos_core'=any(coalesce(o.partner_entitlements,'{}'::text[]))) then
  raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;

 -- Bidirectional directory mappings: either the exact KHP-side imported
 -- mapping or the server-attested KSI-side imported parent mapping is valid.
 -- Any disagreement is refused before filtering active records.
 select array_agg(distinct c.id) into parents from (
  select k.parent_id as id from public.khpos_family_ksi_links k where k.school_id=bound_school and k.workspace_id=p_workspace and k.ksi_parent_id=p_parent
  union
  select x.parent from jsonb_to_recordset(p_parents) as x(school uuid,parent uuid) where x.school=bound_school
 ) c;
 if cardinality(parents) is distinct from 1 then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;
 local_parent:=parents[1];

 for r in select * from jsonb_to_recordset(p_learners) as x(id uuid,school uuid,learner uuid) loop
  if r.school is not null and r.school<>bound_school then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;
  select array_agg(distinct c.id) into learners from (
   select l.learner_id as id from public.khpos_ksi_learner_links l where l.school_id=bound_school and l.workspace_id=p_workspace and l.ksi_learner_id=r.id
   union select r.learner where r.school=bound_school and r.learner is not null
  ) c;
  if cardinality(learners) is distinct from 1 then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;
  local_learner:=learners[1];
  select a.campus_id into campus from public.khpos_ops_learner_anchors a
   join public.khpos_ops_campuses c on c.id=a.campus_id and c.organisation_id=bound_school and c.status='active'
   join public.khpos_family_parents p on p.id=local_parent and p.organisation_id=bound_school and p.campus_id=a.campus_id and p.active
   join public.khpos_family_links l on l.organisation_id=bound_school and l.parent_id=p.id and l.learner_id=a.id
   join public.khpos_family_shares sh on sh.school_id=bound_school and sh.workspace_id=p_workspace and sh.campus_id=a.campus_id and sh.enabled
   where a.id=local_learner and a.organisation_id=bound_school and a.status='active';
  if campus is null then raise exception 'Parent portal access unavailable.' using errcode='42501'; end if;


  verified_ksi_id:=r.id;
  verified_school_id:=bound_school;
  verified_learner_id:=local_learner;
  verified_campus_id:=campus;
  return next;
 end loop;
 return;
end $$;
revoke all on function khpos_private.parent_portal_verified_links(uuid,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;

create or replace function public.khpos_parent_fee_totals_guarded(p_workspace uuid,p_parent uuid,p_parents jsonb,p_learners jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare bound_school uuid; local_learner uuid; campus uuid; linked record;
 result jsonb:='[]'::jsonb; today date:=(now() at time zone 'Africa/Lagos')::date;
begin
 for linked in select * from khpos_private.parent_portal_verified_links(p_workspace,p_parent,p_parents,p_learners) loop
  bound_school:=linked.verified_school_id; local_learner:=linked.verified_learner_id; campus:=linked.verified_campus_id;
  -- The existing receipt includes term/session breakdown and enrolled term.
  -- A mismatched period or enrolment would make that metadata partial or
  -- disclose another school's term, so refuse rather than repair on read.
  if exists(select 1 from public.khpos_finance_invoices i
    left join public.khpos_finance_periods p on p.id=i.period_id
    left join public.khpos_ops_academic_terms t on t.id=p.term_id
    where i.school_id=bound_school and i.learner_id=local_learner and i.issued<=today
      and (p.id is null or p.school_id is distinct from bound_school or p.campus_id is distinct from i.campus_id
        or t.id is null or t.organisation_id is distinct from bound_school or (t.campus_id is not null and t.campus_id<>i.campus_id)))
    or exists(select 1 from public.khpos_finance_learners f left join public.khpos_ops_academic_terms t on t.id=f.academic_term_id
      where f.school_id=bound_school and f.learner_id=local_learner and f.academic_term_id is not null
        and (t.id is null or t.organisation_id is distinct from bound_school or (t.campus_id is not null and t.campus_id<>campus)))
    then raise exception 'Parent fee access unavailable.' using errcode='42501'; end if;

  -- Preserve whole-learner historical obligations, never return a misleading
  -- partial campus-only balance. All contributing history must still be in
  -- this school and explicitly shared through active campuses. Bank/ledger
  -- calculations themselves are unchanged.
  if exists(
   with bills as (
    select i.id,i.campus_id,i.school_id,i.learner_id from public.khpos_finance_invoices i
    where i.school_id=bound_school and i.learner_id=local_learner and i.issued<=today
   ), posted as (
    select e.id,e.school_id,e.campus_id,e.original_id,e.learner_id from public.khpos_finance_entries e
    where e.school_id=bound_school and e.learner_id=local_learner and e.posted<=today
    union
    select e.id,e.school_id,e.campus_id,e.original_id,e.learner_id from bills b
    join public.khpos_finance_allocations al on al.invoice_id=b.id
    join public.khpos_finance_entries e on e.id=al.entry_id where e.posted<=today
   ), contributing as (
    select b.school_id,b.campus_id,b.learner_id from bills b
    union select e.school_id,e.campus_id,e.learner_id from posted e
    union select e.school_id,e.campus_id,e.learner_id from posted p join public.khpos_finance_entries e on e.id=p.original_id
   )
   select 1 from contributing h where h.school_id is distinct from bound_school or h.learner_id is distinct from local_learner or not exists (
    select 1 from public.khpos_ops_campuses c join public.khpos_family_shares sh
      on sh.school_id=bound_school and sh.workspace_id=p_workspace and sh.campus_id=c.id and sh.enabled
    where c.id=h.campus_id and c.organisation_id=bound_school and c.status='active'
   )
  ) then raise exception 'Parent fee access unavailable.' using errcode='42501'; end if;
  result:=result||jsonb_build_array(jsonb_build_object('id',linked.verified_ksi_id)||khpos_private.learner_fee_summary(bound_school,local_learner,null));
 end loop;
 return result;
exception when insufficient_privilege then
 raise exception 'Parent fee access unavailable.' using errcode='42501';
end $$;
revoke all on function public.khpos_parent_fee_totals_guarded(uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_parent_fee_totals_guarded(uuid,uuid,jsonb,jsonb) to service_role;
