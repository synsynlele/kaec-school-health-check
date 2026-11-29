create function khpos_private.finance_correct_invoice(school uuid,campus uuid,period uuid,item jsonb,remove boolean)
returns jsonb language plpgsql set search_path='' as $$
declare
  invoice public.khpos_finance_invoices;
  new_label text := btrim(item->>'label');
  new_due date := nullif(item->>'due','')::date;
  new_limit integer := nullif(item->>'paymentLimit','')::integer;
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
    if coalesce(length(new_label),0) not between 1 and 140 or new_due is null or new_due<invoice.issued
      or coalesce(new_limit,0) not between 1 and 4 then
      raise exception 'Enter a charge name, due date and one to four payments.' using errcode='22023';
    end if;
    update public.khpos_finance_invoices i set label=new_label,due=new_due,
      amount=khpos_private.finance_amount(item->>'amount'),payment_limit=new_limit where i.id=invoice.id;
  end if;
  return jsonb_build_object('id',invoice.id,'number',invoice.number,'previous',to_jsonb(invoice));
end
$$;
revoke all on function khpos_private.finance_correct_invoice(uuid,uuid,uuid,jsonb,boolean) from public,anon,authenticated,service_role;

do $migration$
declare
  original text;
  updated text;
begin
  original := pg_get_functiondef('khpos_private.finance_billing(uuid,uuid,uuid,public.khpos_finance_periods,jsonb,text)'::regprocedure);
  updated := replace(original,
    '(select coalesce(max(i.number),0)+1 from public.khpos_finance_invoices i where i.school_id=school)',
    $new$(select greatest(
      coalesce((select max(i.number) from public.khpos_finance_invoices i where i.school_id=school),0),
      coalesce((select max((a.detail->'result'->>'number')::bigint) from public.khpos_finance_audit a
        where a.school_id=school and a.action='deleteInvoice'),0))+1)$new$);
  if updated=original then raise exception 'Invoice numbering hook missing'; end if;
  execute updated;

  original := pg_get_functiondef('public.khpos_finance_ledger_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  updated := replace(original,$old$    when 'saveSchedule','billSchedule','billLearner' then$old$,$new$    when 'billLearnerBatch' then
      if jsonb_typeof(p_input->'rows') is distinct from 'array'
        or jsonb_array_length(p_input->'rows') not between 1 and 50 then
        raise exception 'Choose between one and 50 learners.' using errcode='22023';
      end if;
      if (select count(distinct value->>'learner') from jsonb_array_elements(p_input->'rows'))<>jsonb_array_length(p_input->'rows') then
        raise exception 'Choose each learner only once.' using errcode='22023';
      end if;
      declare
        charge jsonb;
      begin
        for charge in select value from jsonb_array_elements(p_input->'rows') loop
          if not exists(select 1 from public.khpos_finance_learners f
            join public.khpos_ops_learner_anchors a on a.id=f.learner_id
            where f.school_id=p_school and a.campus_id=p_campus and a.organisation_id=p_school and f.academic_term_id=p.term_id
              and f.learner_id=(charge->>'learner')::uuid and f.enrolment_status='active' and a.status='active') then
            raise exception 'Choose active learners enrolled in this campus and term.' using errcode='22023';
          end if;
          perform khpos_private.finance_billing(p_actor,p_school,p_campus,p,
            charge||jsonb_build_object('key',p_input->>'key','label',p_input->>'label','date',p_input->>'date','due',p_input->>'due'),'billLearner');
        end loop;
      end;
      result := jsonb_build_object('created',jsonb_array_length(p_input->'rows'));
    when 'editInvoice','deleteInvoice' then
      result := khpos_private.finance_correct_invoice(p_school,p_campus,p.id,p_input,p_action='deleteInvoice');
      found_id := (result->>'id')::uuid;
      action_kind := null;
      audit_desc := btrim(p_input->>'note');
    when 'saveSchedule','billSchedule','billLearner' then$new$);
  if updated=original then raise exception 'Invoice action hook missing'; end if;
  if position('i.opening,i.payment_limit,' in updated)=0 then raise exception 'Invoice payment limit projection missing'; end if;
  updated := replace(updated, 'i.opening,i.payment_limit,', $new$i.opening,i.payment_limit,
            (not i.opening and not exists(select 1 from public.khpos_finance_allocations a where a.invoice_id=i.id)
             and not exists(select 1 from public.khpos_finance_requests r where r.school_id=i.school_id and r.status='pending'
               and r.payload->>'invoice'=i.id::text)) as editable,$new$);
  execute updated;
end
$migration$;
