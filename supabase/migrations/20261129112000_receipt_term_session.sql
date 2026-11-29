create or replace function khpos_private.learner_fee_summary(p_school uuid,p_learner uuid,p_campus uuid)
returns jsonb language sql stable set search_path='' as $$
  with cutoff as (select (now() at time zone 'Africa/Lagos')::date as today),
  bills as (
    select i.id,i.amount,i.period_id from public.khpos_finance_invoices i cross join cutoff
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
  ), term_bills as (
    select i.period_id, sum(i.amount) as billed
    from bills i group by i.period_id
  ), term_allocations as (
    select i.period_id,
      sum(a.amount) filter(where coalesce(o.kind,e.kind) in ('payment','apply','refund')) as paid,
      sum(a.amount) filter(where coalesce(o.kind,e.kind) in ('discount','scholarship','waiver')) as relief,
      sum(a.amount) as applied
    from bills i join public.khpos_finance_allocations a on a.invoice_id=i.id
    join public.khpos_finance_entries e on e.id=a.entry_id
    left join public.khpos_finance_entries o on o.id=e.original_id and e.kind='reverse'
    cross join cutoff where e.posted<=cutoff.today
    group by i.period_id
  ), term_totals as (
    select t.id,t.term_name,t.session_label,t.start_date,
      sum(b.billed-coalesce(a.relief,0)) as total,
      coalesce(sum(a.paid),0) as paid,
      greatest(sum(b.billed-coalesce(a.applied,0)),0) as outstanding
    from term_bills b join public.khpos_finance_periods p on p.id=b.period_id
    join public.khpos_ops_academic_terms t on t.id=p.term_id
    left join term_allocations a on a.period_id=b.period_id
    group by t.id
  )
  select jsonb_build_object('school',o.name,'schoolId',o.id,'name',a.display_name,
    'admission',coalesce(f.admission_number,a.external_learner_reference),'through',cutoff.today,
    'total',b.billed-allocations.relief,'paid',allocations.paid,
    'outstanding',greatest(b.billed-allocations.applied,0),'otherPaid',outside.paid,
    'terms',coalesce((select jsonb_agg(jsonb_build_object('term',t.term_name,'session',t.session_label,
      'total',t.total,'paid',t.paid,'outstanding',t.outstanding) order by t.start_date,t.id) from term_totals t),'[]'::jsonb),
    'enrolledTerm',enrolment.term_name,'enrolledSession',enrolment.session_label)
  from public.khpos_ops_learner_anchors a
  join public.organisations o on o.id=a.organisation_id
  left join public.khpos_finance_learners f on f.school_id=p_school and f.learner_id=a.id
  left join public.khpos_ops_academic_terms enrolment on enrolment.id=f.academic_term_id
  cross join (select coalesce(sum(amount),0) as billed from bills) b
  cross join allocations cross join outside cross join cutoff
  where a.id=p_learner and a.organisation_id=p_school;
$$;
