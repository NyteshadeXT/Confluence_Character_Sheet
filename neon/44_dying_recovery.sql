-- Resolve recovery in the same write as HP and condition changes.
begin;

insert into public.condition_definitions(id,name,definition,is_active)
values ('wounded','Wounded','{"id":"wounded","name":"Wounded","valueType":"required","lifecycle":{"type":"event"},"derived":[],"overrides":[],"automation":"reference","summary":"Serious injury increases future Dying severity.","reminder":"Ends after specified healing/rest procedures."}',true)
on conflict (id) do nothing;

create or replace function public.resolve_dying_recovery()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  dying_filter constant jsonb := '[{"conditionId":"dying"}]';
  wounded_entry jsonb;
  wounded_position bigint;
  previous_wounded integer;
  next_wounded integer;
begin
  if not (old.conditions_json @> dying_filter or new.conditions_json @> dying_filter) then
    return new;
  end if;

  if new.current_hp >= 1 and new.conditions_json @> dying_filter then
    select coalesce(jsonb_agg(condition order by position), '[]'::jsonb)
    into new.conditions_json
    from jsonb_array_elements(new.conditions_json) with ordinality as items(condition, position)
    where condition->>'conditionId' is distinct from 'dying';
  end if;

  -- Multiple sources can contribute to Dying. Award Wounded once when the last
  -- active instance ends, even when a single write clears several instances.
  if not exists (
    select 1 from jsonb_array_elements(old.conditions_json) as items(condition)
    where condition->>'conditionId' = 'dying'
      and condition->>'value' is distinct from '0'
      and condition->>'expired' is distinct from 'true'
  ) or exists (
    select 1 from jsonb_array_elements(new.conditions_json) as items(condition)
    where condition->>'conditionId' = 'dying'
      and condition->>'value' is distinct from '0'
      and condition->>'expired' is distinct from 'true'
  ) then
    return new;
  end if;

  select condition, position
  into wounded_entry, wounded_position
  from jsonb_array_elements(new.conditions_json) with ordinality as items(condition, position)
  where condition->>'conditionId' = 'wounded'
    and condition->>'value' is distinct from '0'
    and condition->>'expired' is distinct from 'true'
  order by coalesce((condition->>'value')::integer, 1) desc, position
  limit 1;

  -- Preserve Wounded severity even when the same action clears every condition.
  select coalesce(max(coalesce((condition->>'value')::integer, 1)), 0)
  into previous_wounded
  from jsonb_array_elements(old.conditions_json) as items(condition)
  where condition->>'conditionId' = 'wounded'
    and condition->>'value' is distinct from '0'
    and condition->>'expired' is distinct from 'true';

  next_wounded := greatest(previous_wounded, coalesce((wounded_entry->>'value')::integer, 0)) + 1;
  if wounded_position is null then
    new.conditions_json := new.conditions_json || jsonb_build_array(jsonb_build_object(
      'instanceId', gen_random_uuid()::text, 'conditionId', 'wounded',
      'value', next_wounded, 'source', 'Dying recovery', 'notes', null,
      'lifecycle', 'default', 'appliedRound', new.round_number
    ));
  else
    new.conditions_json := jsonb_set(
      new.conditions_json, array[(wounded_position - 1)::text, 'value'], to_jsonb(next_wounded)
    );
  end if;
  return new;
end;
$$;

revoke all on function public.resolve_dying_recovery() from public, anonymous, authenticated;

create or replace trigger resolve_dying_recovery
before update of current_hp, conditions_json on public.character_runtime_state
for each row
when (old.current_hp is distinct from new.current_hp or old.conditions_json is distinct from new.conditions_json)
execute function public.resolve_dying_recovery();

-- Return the persisted conditions, including changes made by the trigger.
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
 update character_runtime_state
 set conditions_json=result
 where character_id=p_character_id
 returning conditions_json into result;
 return result;
end $$;

commit;
