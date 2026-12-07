-- Read-only view of existing invoices and allocations; never rolls debt into a new invoice.
create function public.khpos_finance_classes_server(p_actor uuid,p_school uuid,p_campus uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  p public.khpos_finance_periods;
  through_date date;
  current_day date := (now() at time zone 'Africa/Lagos')::date;
  can_manage boolean := khpos_private.finance_access(p_actor,p_school,p_campus);
  class_key text := p_input->>'classKey';
  page_offset integer := greatest(0,least(coalesce((p_input->>'offset')::integer,0),250000));
begin
  if p_campus is null or (not can_manage and not khpos_private.finance_guardian_access(p_actor,p_school,p_campus)) then
    raise exception 'An active appointment for this campus is required.' using errcode='42501';
  end if;
  if p_action not in ('summary','learners') or (p_action='learners' and class_key is null) then
    raise exception 'Choose a finance class report.' using errcode='22023';
  end if;
  if p_action='learners' and not can_manage then
    raise exception 'Learner fee records require a Finance appointment.' using errcode='42501';
  end if;
  select * into p from public.khpos_finance_periods f
  where f.id=(p_input->>'period')::uuid and f.school_id=p_school and f.campus_id=p_campus;
  if not found then raise exception 'Choose an accounting period for this campus.' using errcode='22023'; end if;

  through_date := least(p.ends,current_day,coalesce((p_input->>'through')::date,p.ends));
  if through_date<p.starts then
    return jsonb_build_object('from',p.starts,'through',through_date,'future',true,'rows','[]'::jsonb);
  end if;

  return (
    with eligible as materialized (
      select i.* from public.khpos_finance_invoices i
      join public.khpos_finance_periods ip on ip.id=i.period_id and ip.school_id=p_school and ip.campus_id=p_campus
      where i.school_id=p_school and i.campus_id=p_campus and i.issued<=through_date
        and (ip.id=p.id or ip.starts<p.starts)
    ), allocations as (
      select a.invoice_id,
        sum(a.amount) as applied,
        sum(a.amount) filter(where e.posted<p.starts) as before_term,
        sum(a.amount) filter(where coalesce(o.kind,e.kind) in ('discount','scholarship','waiver')) as assistance,
        sum(a.amount) filter(where e.posted>=p.starts and coalesce(o.kind,e.kind) in ('payment','apply','refund')) as settled_this_term
      from eligible i join public.khpos_finance_allocations a on a.invoice_id=i.id
      join public.khpos_finance_entries e on e.id=a.entry_id and e.school_id=p_school and e.campus_id=p_campus
      left join public.khpos_finance_entries o on o.id=e.original_id and e.kind='reverse' and o.school_id=p_school and o.campus_id=p_campus
      where e.posted<=through_date group by a.invoice_id
    ), amounts as (
      select i.id,i.learner_id,i.period_id=p.id and not i.opening as current_invoice,
        i.amount, i.amount-coalesce(a.applied,0) as balance,
        i.amount-coalesce(a.before_term,0) as opening_balance,
        coalesce(a.assistance,0) as assistance, coalesce(a.settled_this_term,0) as settled_this_term,
        coalesce(a.applied,0)-coalesce(a.assistance,0) as collected,i.due,i.issued
      from eligible i left join allocations a on a.invoice_id=i.id
    ), fees as (
      select m.learner_id,
        count(*) filter(where current_invoice) as invoices,
        coalesce(sum(amount) filter(where current_invoice),0) as billed,
        coalesce(sum(assistance) filter(where current_invoice),0) as waived,
        coalesce(sum(collected) filter(where current_invoice),0) as collected,
        coalesce(sum(balance) filter(where current_invoice),0) as outstanding,
        coalesce(sum(opening_balance) filter(where not current_invoice and issued<p.starts),0) as "broughtForward",
        coalesce(sum(amount) filter(where not current_invoice and issued>=p.starts),0) as "openingAdded",
        coalesce(sum(settled_this_term) filter(where not current_invoice),0) as "priorCollected",
        coalesce(sum(balance) filter(where not current_invoice),0) as "priorRemaining",
        coalesce(sum(balance) filter(where due<through_date),0) as overdue,
        coalesce(sum(balance),0) as "totalOwed"
      from amounts m group by m.learner_id
    ), ids as (
      select learner_id from fees where invoices>0 or "broughtForward"<>0 or "openingAdded"<>0 or "priorRemaining"<>0
      union
      select l.id from public.khpos_ops_learner_anchors l
      left join public.khpos_finance_learners f on f.learner_id=l.id and f.school_id=p_school
      where l.organisation_id=p_school and l.campus_id=p_campus and l.status='active'
        and coalesce(f.enrolment_status,'active')='active' and coalesce(f.admitted_on,l.created_at::date,'-infinity'::date)<=through_date
    ), roster as (
      select ids.learner_id as id, coalesce(l.display_name,invoice.learner_name) as name,
        coalesce(l.external_learner_reference,invoice.admission_number) as admission,
        coalesce(case when invoice.current_invoice then nullif(invoice.class_label,'') end,
          nullif(l.class_label,''),nullif(invoice.class_label,''),'Unassigned') as class,
        coalesce(case when invoice.current_invoice then invoice.arm end,l.section_label,invoice.arm,'') as arm,
        (l.id is not null) as "canOpen",
        coalesce(f.invoices,0) as invoices,coalesce(f.billed,0) as billed,coalesce(f.waived,0) as waived,
        coalesce(f.billed-f.waived,0) as expected,coalesce(f.collected,0) as collected,coalesce(f.outstanding,0) as outstanding,
        coalesce(f."broughtForward",0) as "broughtForward",coalesce(f."openingAdded",0) as "openingAdded",
        coalesce(f."priorCollected",0) as "priorCollected",coalesce(f."priorRemaining",0) as "priorRemaining",
        coalesce(f.overdue,0) as overdue,coalesce(f."totalOwed",0) as "totalOwed"
      from ids left join fees f on f.learner_id=ids.learner_id
      left join public.khpos_ops_learner_anchors l on l.id=ids.learner_id and l.organisation_id=p_school and l.campus_id=p_campus
      left join lateral (
        select i.learner_name,i.admission_number,s.class_label,s.arm,i.period_id=p.id and not i.opening as current_invoice
        from eligible i left join public.khpos_finance_schedules s on s.id=i.schedule_id and s.school_id=p_school and s.campus_id=p_campus
        where i.learner_id=ids.learner_id
        order by (i.period_id=p.id and not i.opening) desc,i.issued desc,i.number desc limit 1
      ) invoice on true
    ), tagged as materialized (
      select r.*,jsonb_build_array(r.class,r.arm)::text as "classKey" from roster r
    ), groups as (
      select class,arm,"classKey",count(*) as learners,count(*) filter(where invoices=0) as "notBilled",
        sum(billed) as billed,sum(waived) as waived,sum(expected) as expected,sum(collected) as collected,
        sum(outstanding) as outstanding,sum("broughtForward") as "broughtForward",sum("openingAdded") as "openingAdded",
        sum("priorCollected") as "priorCollected",sum("priorRemaining") as "priorRemaining",
        sum(overdue) as overdue,sum("totalOwed") as "totalOwed"
      from tagged group by class,arm,"classKey"
    )
    select jsonb_build_object('from',p.starts,'through',through_date,'rows',coalesce(
      case when p_action='summary' then (select jsonb_agg(to_jsonb(g) order by g.class,g.arm) from groups g)
      else (select jsonb_agg(to_jsonb(detail) order by lower(detail.name),detail.id) from (
        select id,name,admission,"canOpen",invoices,billed,waived,expected,collected,outstanding,
          "broughtForward","openingAdded","priorCollected","priorRemaining",overdue,"totalOwed"
        from tagged where "classKey"=class_key order by lower(name),id offset page_offset limit 51
      ) detail) end,'[]'::jsonb))
  );
end
$$;
revoke all on function public.khpos_finance_classes_server(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_finance_classes_server(uuid,uuid,uuid,text,jsonb) to service_role;
