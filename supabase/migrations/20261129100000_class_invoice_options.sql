do $migration$
declare
  original text;
  updated text;
begin
  original := pg_get_functiondef('khpos_private.finance_billing(uuid,uuid,uuid,public.khpos_finance_periods,jsonb,text)'::regprocedure);
  updated := replace(original,
    'and (lower(f.fee_category)=lower(schedule.fee_category) or (schedule.fee_category='''' and not exists(',
    'and ((target is not null and item->>''selectedOption''=''true'') or lower(f.fee_category)=lower(schedule.fee_category) or (schedule.fee_category='''' and not exists(');
  if updated=original then raise exception 'Fee category selection hook missing'; end if;
  execute updated;

  original := pg_get_functiondef('public.khpos_finance_ledger_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  updated := replace(original,$old$          perform khpos_private.finance_billing(p_actor,p_school,p_campus,p,
            charge||jsonb_build_object('key',p_input->>'key','label',p_input->>'label','date',p_input->>'date','due',p_input->>'due'),'billLearner');$old$,
    $new$          if charge ? 'schedule' then
            if coalesce((khpos_private.finance_billing(p_actor,p_school,p_campus,p,
                jsonb_build_object('schedule',charge->>'schedule','learner',charge->>'learner','date',p_input->>'date',
                  'selectedOption',true),'billSchedule')->>'created')::integer,0)<>1 then
              raise exception 'A selected learner already has an invoice for this accounting period or charge.' using errcode='22023';
            end if;
          else
            perform khpos_private.finance_billing(p_actor,p_school,p_campus,p,
              charge||jsonb_build_object('key',p_input->>'key','label',p_input->>'label','date',p_input->>'date','due',p_input->>'due'),'billLearner');
          end if;$new$);
  if updated=original then raise exception 'Class invoice batch selection hook missing'; end if;
  execute updated;

  original := pg_get_functiondef('public.khpos_finance_register_server(uuid,uuid,uuid,text,jsonb)'::regprocedure);
  updated := replace(original,
    $old$          and (nullif(p_input->>'class','') is null or a.class_label=p_input->>'class')$old$,
    $new$          and (nullif(p_input->>'class','') is null or a.class_label=p_input->>'class')
          and (not (p_input ? 'arm') or coalesce(a.section_label,'')=p_input->>'arm')
          and (not (p_input ? 'period') or exists (
            select 1 from public.khpos_finance_periods period where period.id::text=p_input->>'period'
              and period.school_id=p_school and period.campus_id=p_campus and period.term_id=f.academic_term_id
          ))$new$);
  if updated=original then raise exception 'Register class arm filter hook missing'; end if;
  execute updated;
end
$migration$;
