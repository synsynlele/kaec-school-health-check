-- Explicit accounting preparation dates; the academic dates and existing periods do not change.
-- Patch only the two scoped ledger branches, preserving all intervening finance revisions.
do $migration$
declare original text; updated text;
begin
  original := pg_get_functiondef('public.khpos_finance_ledger_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  updated := replace(original,$old$t.status,t.start_date as starts,t.end_date as ends,$old$,$new$t.status,coalesce(f.starts,t.start_date) as starts,coalesce(f.ends,t.end_date) as ends,t.start_date as "academicStarts",t.end_date as "academicEnds",$new$);
  if updated=original then raise exception 'Finance period listing anchor not found'; end if;
  original := updated;
  updated := replace(original,$old$    when 'openPeriod' then
      select * into term from public.khpos_ops_academic_terms t where t.id=(p_input->>'term')::uuid
        and t.organisation_id=p_school and (t.campus_id is null or t.campus_id=p_campus) and t.status<>'cancelled';
      if not found then raise exception 'Choose a term for this campus.' using errcode='22023'; end if;
      select f.id into found_id from public.khpos_finance_periods f where f.campus_id=p_campus and f.term_id=term.id;
      if found_id is null then
        if exists(select 1 from public.khpos_finance_periods f where f.campus_id=p_campus and f.starts<=term.end_date and f.ends>=term.start_date) then
          raise exception 'The dates overlap another accounting period for this campus.' using errcode='22023';
        end if;
        insert into public.khpos_finance_periods(school_id,campus_id,term_id,starts,ends)
          values(p_school,p_campus,term.id,term.start_date,term.end_date) returning id into found_id;
      end if;
$old$,$new$    when 'openPeriod' then
      select * into term from public.khpos_ops_academic_terms t where t.id=(p_input->>'term')::uuid
        and t.organisation_id=p_school and (t.campus_id is null or t.campus_id=p_campus) and t.status<>'cancelled';
      if not found then raise exception 'Choose a term for this campus.' using errcode='22023'; end if;
      date_value := coalesce(nullif(p_input->>'accountingStart','')::date,term.start_date);
      select * into p from public.khpos_finance_periods f where f.school_id=p_school and f.campus_id=p_campus and f.term_id=term.id;
      found_id := p.id;
      if found_id is not null then
        if p_input ? 'accountingStart' and date_value<>p.starts then
          raise exception 'This accounting period already exists. Its original dates are preserved.' using errcode='22023';
        end if;
      else
        if date_value>term.start_date then
          raise exception 'Accounting must start on or before the academic term start.' using errcode='22023';
        end if;
        if date_value<term.start_date then
          perform khpos_private.finance_scope(p_actor,p_school,p_campus,true);
          audit_desc := btrim(p_input->>'note');
          if coalesce(length(audit_desc),0) not between 10 and 1000 then
            raise exception 'Enter a reason for the earlier accounting start (10–1000 characters).' using errcode='22023';
          end if;
          if term.end_date<(now() at time zone 'Africa/Lagos')::date or term.status not in ('active','draft') then
            raise exception 'Earlier accounting starts are for upcoming or current terms only.' using errcode='22023';
          end if;
          if not exists(select 1 from public.khpos_ops_academic_terms t where t.organisation_id=p_school
            and (t.campus_id is null or t.campus_id=p_campus) and t.status<>'cancelled' and t.end_date<term.start_date)
            or exists(select 1 from public.khpos_ops_academic_terms t where t.organisation_id=p_school
            and (t.campus_id is null or t.campus_id=p_campus) and t.id<>term.id and t.status<>'cancelled'
            and t.start_date<=term.end_date and t.end_date>=date_value) then
            raise exception 'Earlier accounting must follow the previous academic term without overlapping another term.' using errcode='22023';
          end if;
        end if;
        if exists(select 1 from public.khpos_finance_periods f where f.campus_id=p_campus and f.starts<=term.end_date and f.ends>=date_value) then
          raise exception 'The dates overlap another accounting period for this campus.' using errcode='22023';
        end if;
        insert into public.khpos_finance_periods(school_id,campus_id,term_id,starts,ends)
          values(p_school,p_campus,term.id,date_value,term.end_date) returning id into found_id;
        result := jsonb_build_object('id',found_id,'starts',date_value,'ends',term.end_date);
      end if;
$new$);
  if updated=original then raise exception 'Finance open-period anchor not found'; end if;
  execute updated;
end
$migration$;
