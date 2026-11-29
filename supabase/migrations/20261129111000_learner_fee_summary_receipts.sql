create function khpos_private.learner_fee_summary(p_school uuid,p_learner uuid,p_campus uuid)
returns jsonb language sql stable set search_path='' as $$
  with cutoff as (select (now() at time zone 'Africa/Lagos')::date as today),
  bills as (
    select i.id,i.amount from public.khpos_finance_invoices i cross join cutoff
    where i.school_id=p_school and i.learner_id=p_learner and (p_campus is null or i.campus_id=p_campus)
      and i.issued<=cutoff.today
  ), allocations as (
    select coalesce(sum(a.amount) filter(where coalesce(o.kind,e.kind) in ('payment','apply','refund')),0) as paid,
      coalesce(sum(a.amount) filter(where coalesce(o.kind,e.kind) in ('discount','scholarship','waiver')),0) as relief,
      coalesce(sum(a.amount),0) as applied
    from bills i join public.khpos_finance_allocations a on a.invoice_id=i.id
    join public.khpos_finance_entries e on e.id=a.entry_id
    left join public.khpos_finance_entries o on o.id=e.original_id and e.kind='reverse'
    cross join cutoff where e.posted<=cutoff.today
  ), outside as (
    select coalesce(sum(case
      when e.kind='payment' then e.amount-coalesce(a.amount,0)
      when e.kind='refund' or (e.kind='reverse' and o.kind='payment') then -e.amount-coalesce(a.amount,0)
      else 0 end),0) as paid
    from public.khpos_finance_entries e
    left join public.khpos_finance_allocations a on a.entry_id=e.id
    left join public.khpos_finance_entries o on o.id=e.original_id
    cross join cutoff
    where e.school_id=p_school and e.learner_id=p_learner and (p_campus is null or e.campus_id=p_campus)
      and e.posted<=cutoff.today
  )
  select jsonb_build_object('school',o.name,'name',a.display_name,
    'admission',coalesce(f.admission_number,a.external_learner_reference),'through',cutoff.today,
    'total',b.billed-allocations.relief,'paid',allocations.paid,
    'outstanding',greatest(b.billed-allocations.applied,0),'otherPaid',outside.paid)
  from public.khpos_ops_learner_anchors a
  join public.organisations o on o.id=a.organisation_id
  left join public.khpos_finance_learners f on f.school_id=p_school and f.learner_id=a.id
  cross join (select coalesce(sum(amount),0) as billed from bills) b
  cross join allocations cross join outside cross join cutoff
  where a.id=p_learner and a.organisation_id=p_school;
$$;
revoke all on function khpos_private.learner_fee_summary(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create function public.khpos_fee_summary_receipt(p_actor uuid,p_school uuid,p_campus uuid,p_learner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if p_campus is null then raise exception 'Choose a campus.' using errcode='22023'; end if;
  perform khpos_private.finance_scope(p_actor,p_school,p_campus);
  if not exists(select 1 from public.khpos_ops_learner_anchors a
    where a.id=p_learner and a.organisation_id=p_school and a.campus_id=p_campus) then
    raise exception 'Choose a learner in this campus.' using errcode='22023';
  end if;
  return khpos_private.learner_fee_summary(p_school,p_learner,p_campus);
end
$$;
revoke all on function public.khpos_fee_summary_receipt(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_fee_summary_receipt(uuid,uuid,uuid,uuid) to service_role;

create or replace function public.khpos_parent_fee_totals(p_workspace uuid,p_learners jsonb)
returns jsonb language sql stable security definer set search_path='' as $$
  with requested as (
    select * from jsonb_to_recordset(case when jsonb_typeof(p_learners)='array' then
      case when jsonb_array_length(p_learners)<=30 then p_learners else '[]'::jsonb end else '[]'::jsonb end)
      as r(id uuid, school uuid, learner uuid)
  ), candidates as (
    select distinct r.id, i.organisation_id as school_id, a.id as learner_id
    from requested r
    join public.khpos_integrations i on i.external_tenant_id=p_workspace::text and i.provider='ksi' and i.status='active'
    left join public.khpos_ksi_learner_links l on l.school_id=i.organisation_id
      and l.workspace_id=p_workspace and l.ksi_learner_id=r.id
    join public.khpos_ops_learner_anchors a on a.organisation_id=i.organisation_id
      and (a.id=l.learner_id or (i.organisation_id=r.school and a.id=r.learner))
  ), matched as (
    select c.* from candidates c where not exists (
      select 1 from candidates other where other.id=c.id
      and (other.school_id,other.learner_id)<>(c.school_id,c.learner_id)
    )
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id)||khpos_private.learner_fee_summary(m.school_id,m.learner_id,null)), '[]'::jsonb)
  from matched m;
$$;
