alter table public.kaec_hq_members
  add column if not exists additional_roles text[] not null default '{}'
  check (array_position(additional_roles,null) is null and
    additional_roles <@ array['system_steward','alliance_catalyst','product_architect',
      'movement_curator','finance_steward','team_member','school_pathfinder']::text[]);

-- Pathfinder eligibility derives from active HQ membership. The existing
-- portfolio, engagement and launch assignments continue to scope actual access.
do $migration$
declare
  target record;
  source text;
begin
  for target in select * from (values
    ('public.kaec_hq_network_snapshot(uuid,text)', $a$coalesce(v_role='school_pathfinder',false)$a$, 'v_role is not null'),
    ('public.kaec_hq_network_snapshot(uuid,text)', $a$ and m.role='school_pathfinder'$a$, ''),
    ('public.kaec_hq_network_snapshot(uuid,text)', $a$v_role='school_pathfinder' and m.user_id=p_actor$a$, 'v_role is not null and m.user_id=p_actor'),
    ('public.kaec_hq_network_snapshot(uuid,text)', $a$ and (role='school_pathfinder' or (v_vision and role='team_member'))$a$, ''),
    ('public.kaec_hq_network_action(uuid,text,jsonb)', $a$ and role='school_pathfinder' for share$a$, ' for share'),
    ('public.kaec_hq_kns_access(uuid,text,uuid)', $a$exists(select 1 from actor where role='school_pathfinder')$a$, 'exists(select 1 from actor)'),
    ('public.kaec_hq_rollout_adoption(uuid,uuid[])', $a$m.role = 'school_pathfinder' and e.representative_user_id = p_actor$a$, 'e.representative_user_id = p_actor'),
    ('khpos_private.attendance_hq_scope(uuid,uuid,boolean)', $a$m.role='school_pathfinder' and e.representative_user_id=p_actor$a$, 'e.representative_user_id=p_actor'),
    ('public.kaec_hq_network_intelligence(uuid,text)', $a$s->'viewer'->>'role'='school_pathfinder'$a$, $a$s->'viewer'->>'role' is not null$a$),
    ('public.kaec_hq_launch_scope(uuid,text)', $a$m.role='school_pathfinder'$a$, 'true'),
    ('public.kaec_hq_launch_snapshot(uuid,text,uuid)', $a$ and role='school_pathfinder'$a$, ''),
    ('public.kaec_hq_launch_action(uuid,text,jsonb,text)', $a$ and role='school_pathfinder'$a$, '')
  ) as patches(signature, old_text, new_text)
  loop
    source := pg_get_functiondef(target.signature::regprocedure);
    if strpos(source,target.old_text)=0 then
      raise exception 'Pathfinder scope changed for %',target.signature;
    end if;
    execute replace(source,target.old_text,target.new_text);
  end loop;
end;
$migration$;
