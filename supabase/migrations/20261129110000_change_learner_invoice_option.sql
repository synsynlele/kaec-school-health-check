create or replace function khpos_private.finance_correct_invoice(school uuid,campus uuid,period uuid,item jsonb,remove boolean)
returns jsonb language plpgsql set search_path='' as $$
declare
  invoice public.khpos_finance_invoices;
  selected public.khpos_finance_schedules;
  term_session text;
  next_key text;
begin
  select i.* into invoice from public.khpos_finance_invoices i
    where i.id=(item->>'invoice')::uuid and i.school_id=school and i.campus_id=campus and i.period_id=period
    for update;
  if invoice.id is null or invoice.opening then
    raise exception 'Choose a fee invoice from this accounting period.' using errcode='22023';
  end if;
  if exists(select 1 from public.khpos_finance_allocations a where a.invoice_id=invoice.id)
    or exists(select 1 from public.khpos_finance_requests r where r.school_id=school and r.status='pending'
      and r.payload->>'invoice'=invoice.id::text) then
    raise exception 'This invoice has transactions or a pending adjustment. Use the finance adjustment workflow.' using errcode='22023';
  end if;
  if length(btrim(coalesce(item->>'note',''))) not between 3 and 1000 then
    raise exception 'Enter a reason for the correction.' using errcode='22023';
  end if;
  if remove then
    delete from public.khpos_finance_invoices i where i.id=invoice.id;
  else
    select s.* into selected from public.khpos_finance_schedules s
    join public.khpos_ops_learner_anchors a on a.id=invoice.learner_id and a.organisation_id=school
    left join public.khpos_finance_schedules original on original.id=invoice.schedule_id
    where s.id=(item->>'schedule')::uuid and s.school_id=school and s.campus_id=campus and s.period_id=period
      and s.retired_at is null and s.class_label=coalesce(original.class_label,a.class_label)
      and s.arm=case when original.id is not null then original.arm else coalesce(a.section_label,'') end
      and not exists(select 1 from public.khpos_finance_schedules newer where newer.period_id=s.period_id
        and newer.class_id=s.class_id and newer.label=s.label and newer.fee_category=s.fee_category and newer.version>s.version);
    if not found then raise exception 'Choose a current invoice option for this class and term.' using errcode='22023'; end if;
    select t.session_label into term_session from public.khpos_finance_periods p
      join public.khpos_ops_academic_terms t on t.id=p.term_id where p.id=period;
    next_key := (case when selected.annual then 'annual:'||term_session else period::text end)
      ||':'||jsonb_build_array(lower(selected.label))::text;
    if exists(select 1 from public.khpos_finance_invoices i where i.school_id=school and i.campus_id=campus
      and i.learner_id=invoice.learner_id and i.id<>invoice.id and left(i.billing_key,length(next_key)+1)=next_key||'#') then
      raise exception 'This charge has already been issued to this learner.' using errcode='22023';
    end if;
    if selected.due < invoice.issued then
      raise exception 'The selected option is due before this invoice was issued.' using errcode='22023';
    end if;
    update public.khpos_finance_invoices i set label=coalesce(selected.display_label,selected.label),due=selected.due,
      schedule_id=selected.id,billing_key=next_key||'#1',amount=selected.amount,
      payment_limit=greatest(1,least(4,jsonb_array_length(selected.instalments))) where i.id=invoice.id;
  end if;
  return jsonb_build_object('id',invoice.id,'number',invoice.number,'previous',to_jsonb(invoice));
end
$$;
revoke all on function khpos_private.finance_correct_invoice(uuid,uuid,uuid,jsonb,boolean) from public,anon,authenticated,service_role;

