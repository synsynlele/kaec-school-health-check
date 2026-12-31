-- Preserve all historical domain labels, totals, bands, and coaching records.
-- Existing rows are version 1 (8 domains/max 24); only newly submitted rows use v2.
alter table public.khpos_ops_hqls_fidelity_observations
  drop constraint khpos_ops_hqls_fidelity_observations_total_score_check,
  add constraint khpos_hqls_versioned_score check (
    total_score is null or
    (rubric_version='KAEC-HQLS-CLASSROOM-v1' and total_score between 8 and 24) or
    (rubric_version='KAEC-HQLS-CLASSROOM-v2' and total_score between 7 and 21)
  );
alter table public.khpos_ops_hqls_fidelity_observations alter column rubric_version set default 'KAEC-HQLS-CLASSROOM-v2';

-- Change only the exact rubric clauses, preserving all later attendance,
-- timetable, permission and review changes in these existing RPCs.
do $migration$
declare src text; revised text;
begin
 src:=pg_get_functiondef('public.khpos_ops_presence_action_server(uuid,uuid,text,jsonb)'::regprocedure);
 revised:=replace(src,$old$v_codes text[]:=array['awakening','exploration','micro_illumination','first_trial','full_illumination','second_trial','integration','teacher_role_fidelity'];$old$,
 $new$v_codes text[]:=array['awakening','exploration','micro_illumination','first_trial','full_illumination','reflection','teacher_role_fidelity'];$new$);
 if revised=src then raise exception 'HQLS domain hook changed';end if;src:=revised;
 revised:=replace(src,$old$v_domains:=p_input->'domains';$old$,$new$if p_input->>'rubricVersion' is distinct from 'KAEC-HQLS-CLASSROOM-v2' then raise exception 'Reload KHP-OS to use the current HQLS observation rubric.';end if;
    v_domains:=p_input->'domains';$new$);
 if revised=src then raise exception 'HQLS version hook changed';end if;src:=revised;
 revised:=replace(src,$old$jsonb_array_length(v_domains)>8$old$,$new$jsonb_array_length(v_domains)>7$new$);
 if revised=src then raise exception 'HQLS count hook changed';end if;src:=revised;
 revised:=replace(src,$old$array['awakening','exploration','micro_illumination','first_trial','full_illumination','integration']$old$,$new$array['awakening','exploration','micro_illumination','first_trial','full_illumination','reflection']$new$);
 if revised=src then raise exception 'HQLS automatic failure hook changed';end if;src:=revised;
 revised:=replace(src,$old$v_count<>8 or not (v_seen @> v_codes)$old$,$new$v_count<>7 or not (v_seen @> v_codes)$new$);
 if revised=src then raise exception 'HQLS full rubric hook changed';end if;src:=revised;
 revised:=replace(src,$old$Full fidelity scoring requires evidence for all eight HQLS domains.$old$,$new$Full fidelity scoring requires evidence for six HQLS stages and the separate teacher-role criterion.$new$);
 if revised=src then raise exception 'HQLS full evidence message hook changed';end if;src:=revised;
 -- Preserve the original minimum percentage thresholds: ceil(22/24*21)=20
 -- and ceil(17/24*21)=15; preserve automatic failure and work-item logic.
 revised:=replace(src,$old$v_total>=22 then 'model' when v_total>=17$old$,$new$v_total>=20 then 'model' when v_total>=15$new$);
 if revised=src then raise exception 'HQLS band hook changed';end if;src:=revised;
 revised:=replace(src,$old$observation_mode,request_key,domains,total_score,fidelity_band,automatic_failure,$old$,$new$observation_mode,request_key,domains,total_score,fidelity_band,automatic_failure,rubric_version,$new$);
 if revised=src then raise exception 'HQLS column hook changed';end if;src:=revised;
 revised:=replace(src,$old$v_mode,(p_input->>'requestKey')::uuid,v_domains,v_total,v_band,v_failure,left$old$,$new$v_mode,(p_input->>'requestKey')::uuid,v_domains,v_total,v_band,v_failure,'KAEC-HQLS-CLASSROOM-v2',left$new$);
 if revised=src then raise exception 'HQLS insert hook changed';end if;execute revised;
 src:=pg_get_functiondef('public.khpos_ops_presence_workspace_server(uuid,uuid)'::regprocedure);
 revised:=replace(src,$old$'domains',o.domains,'total',o.total_score,'band',o.fidelity_band,$old$,$new$'rubricVersion',o.rubric_version,'domains',o.domains,'total',o.total_score,'band',o.fidelity_band,$new$);
 if revised=src then raise exception 'HQLS historical read hook changed';end if;execute revised;
end $migration$;
