create or replace function public.advance_condition_instances(p_conditions jsonb,p_event text) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(updated order by ord) filter(where updated is not null and updated->>'value' is distinct from '0'),'[]'::jsonb)
 from (select ord,case when c->>'lifecycle'='persistent' then c
 when p_event='rest' and d.definition#>>'{lifecycle,type}'='rest' then null
 when (p_event='round' and d.definition#>>'{lifecycle,type}'='round_decay') or (p_event='rest' and d.definition#>>'{lifecycle,type}'='rest_decay') then jsonb_set(c,'{value}',to_jsonb(greatest(0,coalesce((c->>'value')::integer,1)-coalesce((d.definition#>>'{lifecycle,amount}')::integer,1))))
 else c end updated from jsonb_array_elements(p_conditions) with ordinality t(c,ord) left join condition_definitions d on d.id=c->>'conditionId') s
$$;
create or replace function public.gm_advance_conditions(p_character_id uuid,p_event text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
 if not coalesce(can_read_character(p_character_id),false) then raise exception 'Character access required'; end if;
 if p_event is null or p_event not in ('round','rest') then raise exception 'Invalid condition event'; end if;
 perform 1 from characters where id=p_character_id for update;
 update character_runtime_state set conditions_json=advance_condition_instances(conditions_json,p_event) where character_id=p_character_id returning conditions_json into result;
 if not found then raise exception 'Runtime missing'; end if;
 return result;
end $$;
revoke all on function public.gm_advance_conditions(uuid,text) from public,anonymous;
grant execute on function public.gm_advance_conditions(uuid,text) to authenticated;