-- Read-only intersection of HQ finance and existing school custodian finance scope.
-- Canonical school finance_summary calculates reversals, transfers and reconciliations.
-- Never return individual learner, invoice, transaction, or account records to HQ.
create function public.kaec_hq_campus_finance_summary(
 p_actor uuid,p_email text,p_portfolio uuid default null,p_from date default null,p_to date default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare target record; s jsonb; account_count int;
begin
 if not exists(select 1 from public.kaec_hq_members m
   where m.user_id=p_actor and lower(m.email)=lower(p_email) and m.status='active'
     and (m.role in ('vision_custodian','finance_steward') or 'finance_steward'=any(m.additional_roles))) then
   raise exception 'No active HQ finance appointment.' using errcode='42501';
 end if;
 if p_portfolio is null then
   return jsonb_build_object('campuses',coalesce((select jsonb_agg(jsonb_build_object(
      'id',p.id,'school',o.name,'campus',c.name) order by o.name,c.name)
     from public.kaec_hq_kns_portfolios p join public.organisations o on o.id=p.organisation_id
     join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=o.id
     where p.active and o.status='active' and c.status='active'
       and khpos_private.finance_access(p_actor,p.organisation_id,p.campus_id,true)),'[]'::jsonb));
 end if;
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>92
    or p_to>(now() at time zone 'Africa/Lagos')::date then
   raise exception 'Choose a valid period of up to 93 days ending today or earlier.' using errcode='22023';
 end if;
 select p.organisation_id,p.campus_id,o.name as school,c.name as campus
 into target from public.kaec_hq_kns_portfolios p join public.organisations o on o.id=p.organisation_id
 join public.khpos_ops_campuses c on c.id=p.campus_id and c.organisation_id=o.id
 where p.id=p_portfolio and p.active and o.status='active' and c.status='active'
   and khpos_private.finance_access(p_actor,p.organisation_id,p.campus_id,true);
 if not found then raise exception 'Campus finance outside your authorised scope.' using errcode='42501'; end if;
 s:=khpos_private.finance_summary(target.organisation_id,target.campus_id,p_from,p_to);
 if s is null then raise exception 'School ledger summary unavailable.' using errcode='55000'; end if;
 account_count:=jsonb_array_length(coalesce(s->'accounts','[]'::jsonb));
 return jsonb_build_object('summary',jsonb_build_object(
   'school',target.school,'campus',target.campus,'from',p_from,'to',p_to,
   'feeReceipts',s->'feeReceipts','otherIncome',s->'otherIncome',
   'expenses',s->'expenses','netCashFlow',s->'netCashFlow',
   'overdueFees',s->'overdue','entries',s->'entries','invoices',s->'invoices',
   'unreconciled',s->'unreconciled','reconciliationComplete',s->'reconciliationComplete',
   'accountCount',account_count,'ledgerCash',case when account_count>0 then s->'cash' else null end
 ));
end;
$$;
revoke all on function public.kaec_hq_campus_finance_summary(uuid,text,uuid,date,date) from public,anon,authenticated;
grant execute on function public.kaec_hq_campus_finance_summary(uuid,text,uuid,date,date) to service_role;
