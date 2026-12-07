create or replace function public.gm_manage_condition_instance(p_character_id uuid,p_operation text,p_instance_id text default null,p_condition_id text default null,p_value integer default null,p_source text default null,p_lifecycle text default 'default') returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; d jsonb; rnd integer;
begin
 if not coalesce(can_read_character(p_character_id),false) then raise exception 'Character access required'; end if;
 if p_operation is null or p_operation not in ('add','adjust','remove','clear') then raise exception 'Invalid operation'; end if;
 perform 1 from characters where id=p_character_id for update;
 select conditions_json,round_number into result,rnd from character_runtime_state where character_id=p_character_id for update;
 if not found then raise exception 'Runtime missing'; end if;
 if p_operation='add' then
 select definition into d from condition_definitions where id=p_condition_id and is_active;
 if not found then raise exception 'Unknown condition'; end if;
 if p_lifecycle is null or p_lifecycle not in ('default','persistent') then raise exception 'Invalid lifecycle'; end if;
 if (d->>'valueType'='required' and (p_value is null or p_value<1)) or (d->>'valueType'='none' and p_value is not null) then raise exception 'Invalid condition value'; end if;
 result:=result||jsonb_build_array(jsonb_build_object('instanceId',gen_random_uuid()::text,'conditionId',p_condition_id,'value',p_value,'source',nullif(trim(p_source),''),'notes',null,'lifecycle',p_lifecycle,'appliedRound',rnd));
 elsif p_operation='clear' then result:='[]'::jsonb;
 else
 if p_instance_id is null or not exists(select 1 from jsonb_array_elements(result) c where c->>'instanceId'=p_instance_id) then raise exception 'Condition instance missing'; end if;
 if p_operation='adjust' and (p_value is null or p_value<1 or exists(select 1 from jsonb_array_elements(result) c where c->>'instanceId'=p_instance_id and c->>'value' is null)) then raise exception 'Invalid condition value'; end if;
 select coalesce(jsonb_agg(case when c->>'instanceId'=p_instance_id and p_operation='adjust' then jsonb_set(c,'{value}',to_jsonb(p_value)) else c end order by ord),'[]'::jsonb) into result from jsonb_array_elements(result) with ordinality t(c,ord) where p_operation<>'remove' or c->>'instanceId' is distinct from p_instance_id;
 end if;
 update character_runtime_state set conditions_json=result where character_id=p_character_id;
 return result;
end $$;
revoke all on function public.gm_manage_condition_instance(uuid,text,text,text,integer,text,text) from public,anonymous;
grant execute on function public.gm_manage_condition_instance(uuid,text,text,text,integer,text,text) to authenticated;
update character_runtime_state r set conditions_json=(select jsonb_agg(case when nullif(c->>'instanceId','') is null then c||jsonb_build_object('instanceId',gen_random_uuid()::text) else c end order by ord) from jsonb_array_elements(r.conditions_json) with ordinality t(c,ord)) where exists(select 1 from jsonb_array_elements(r.conditions_json) c where nullif(c->>'instanceId','') is null);