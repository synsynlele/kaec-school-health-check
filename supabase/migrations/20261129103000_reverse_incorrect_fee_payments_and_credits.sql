do $migration$
declare
  original text;
  updated text;
begin
  original := pg_get_functiondef('khpos_private.finance_learner_credit(uuid,uuid,uuid,date)'::regprocedure);
  updated := replace(original,$old$when 'reverse' then case when o.kind='apply' then e.amount else 0 end$old$,
    $new$when 'reverse' then case o.kind
      when 'apply' then e.amount
      when 'credit' then -e.amount
      when 'payment' then -e.amount-coalesce(a.amount,0)
      else 0 end$new$);
  if updated=original then raise exception 'Learner credit reversal hook missing'; end if;
  execute updated;

  original := pg_get_functiondef('khpos_private.finance_post(uuid,uuid,uuid,public.khpos_finance_periods,jsonb,text)'::regprocedure);
  updated := replace(original,$old$original.kind not in ('income','expense','transfer','discount','scholarship','waiver','apply')$old$,
    $new$original.kind not in ('income','expense','transfer','discount','scholarship','waiver','apply','credit','payment')$new$);
  if updated=original then raise exception 'Transaction reversal kinds hook missing'; end if;
  original := updated;
  updated := replace(original,$old$    elsif original.kind in ('discount','scholarship','waiver','apply') then$old$,
    $new$    elsif original.kind in ('credit','payment') then
      invoice_id := null;
      if original.kind='payment' then
        select a.invoice_id,a.amount into invoice_id,original_allocation
          from public.khpos_finance_allocations a where a.entry_id=original.id;
        allocation := -coalesce(original_allocation,0);
      end if;
      if amt+allocation>0 and (
        khpos_private.finance_learner_credit(school,campus,learner,booked)<amt+allocation
        or khpos_private.finance_learner_credit(school,campus,learner)<amt+allocation
      ) then
        raise exception 'Part of this credit was already applied to an invoice.' using errcode='22023';
      end if;
    elsif original.kind in ('discount','scholarship','waiver','apply') then$new$);
  if updated=original then raise exception 'Credit correction hook missing'; end if;
  execute updated;
end
$migration$;
