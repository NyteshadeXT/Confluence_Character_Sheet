begin;

insert into public.condition_definitions(id,name,definition,is_active)
values ('drained','Drained','{
  "id":"drained","name":"Drained","valueType":"required",
  "lifecycle":{"type":"rest_decay","amount":1},
  "derived":[],"overrides":[],"automation":"numeric",
  "summary":"Penalty equal to the condition value on Constitution-based rolls and DCs, including Fortitude.",
  "reminder":"When Drained increases, lose HP and maximum HP equal to the increase times character level. This is HP loss. A Long Rest reduces Drained by 1 and restores maximum HP without healing."
}',true)
on conflict (id) do update set
  definition = condition_definitions.definition || excluded.definition,
  updated_at = now();

-- Mirror the sheet's nested average: five power slots per Essence, four Essence
-- slots per character. Empty slots count as Iron 1; higher tiers contribute
-- ten when mixed into a lower tier.
create or replace function public.drained_character_level(p_character_id uuid)
returns integer
language sql
stable
set search_path = public, pg_temp
as $$
  with power_slots as (
    select e.slot_index as essence_slot,
           greatest(0, array_position(array['Iron','Bronze','Silver','Gold','Platinum'], p.tier) - 1) as tier,
           coalesce(p.rank, 1) as rank
    from public.character_essences e
    cross join generate_series(1, 5) as slot(number)
    left join public.character_powers p on p.character_essence_id = e.id and p.slot_index = slot.number
    where e.character_id = p_character_id
  ), essence_floors as (
    select *, min(tier) over (partition by essence_slot) as floor_tier from power_slots
  ), essences as (
    select essence_slot,
           floor_tier * 10 + sum(case when tier > floor_tier then 10 else rank end)::int / 5 as progression
    from essence_floors
    group by essence_slot, floor_tier
  ), character_slots as (
    select coalesce(e.progression, 1) as progression
    from generate_series(1, 4) as slot(number)
    left join essences e on e.essence_slot = slot.number
  ), character_floor as (
    select progression, min(least(progression / 10, 4)) over () as floor_tier from character_slots
  )
  select greatest(1, floor_tier * 10
    + sum(least(progression - floor_tier * 10, 10))::int / 4)
  from character_floor
  group by floor_tier
$$;

create or replace function public.apply_drained_hp_loss()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  previous_value integer;
  next_value integer;
begin
  select coalesce(max(coalesce((condition->>'value')::integer, 1)), 0)
  into previous_value
  from jsonb_array_elements(old.conditions_json) as items(condition)
  where condition->>'conditionId' = 'drained'
    and condition->>'expired' is distinct from 'true';

  select coalesce(max(coalesce((condition->>'value')::integer, 1)), 0)
  into next_value
  from jsonb_array_elements(new.conditions_json) as items(condition)
  where condition->>'conditionId' = 'drained'
    and condition->>'expired' is distinct from 'true';

  if next_value > previous_value then
    new.current_hp := greatest(0, new.current_hp
      - public.drained_character_level(new.character_id) * (next_value - previous_value));
  end if;
  return new;
end;
$$;

revoke all on function public.drained_character_level(uuid), public.apply_drained_hp_loss()
from public, anonymous, authenticated;

create or replace trigger apply_drained_hp_loss
before update of conditions_json on public.character_runtime_state
for each row
when (old.conditions_json is distinct from new.conditions_json
      and new.conditions_json @> '[{"conditionId":"drained"}]')
execute function public.apply_drained_hp_loss();

commit;
