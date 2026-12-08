-- Track Wyrm's Hunger as a Daily item power and an encounter effect.
create or replace function public.activate_character_item_power(p_item_id uuid,p_power_key text) returns void language plpgsql security definer set search_path=public,pg_temp as $$ declare i character_equipment; gear jsonb; p jsonb; freq text; spent int; effect jsonb; begin select * into i from character_equipment where id=p_item_id; if not found or not coalesce(can_read_character(i.character_id),false) then raise exception 'Character access required'; end if; perform 1 from characters where id=i.character_id for update; select * into strict i from character_equipment where id=p_item_id; if i.equipped_slot is null then raise exception 'Item must be equipped'; end if;
 select definition into gear from equipment_definitions where id=i.equipment_id;
 if gear->>'kind' in ('armor','shield') and coalesce(
   (select training_json->(gear->>'trainingName')->>'status' from characters where id=i.character_id),
   'Untrained')='Untrained' then
   raise exception 'Equipment proficiency required';
 end if;
 select x into p from (select jsonb_array_elements(coalesce(d.definition->'powers','[]')) x from equipment_definitions d where d.id=i.equipment_id union all select jsonb_array_elements(coalesce(e.definition->'powers','[]')) from enchantment_definitions e where e.id=i.enchantment_id) q where x->>'key'=p_power_key; if p is null then raise exception 'Unknown item power'; end if; freq:=lower(p->>'frequency'); if freq is null or freq not in ('at-will','encounter','daily') then raise exception 'Invalid frequency'; end if; if p->>'requirement_condition'='prone' then if not exists(select 1 from character_runtime_state r cross join lateral jsonb_array_elements(r.conditions_json) c where r.character_id=i.character_id and c->>'conditionId'='prone') then raise exception 'You must be Prone'; end if; end if; effect:=p->'runtime_effect'; if effect is not null and (jsonb_typeof(effect)<>'object' or coalesce(effect->>'kind','') not in ('ward','weapon_advantage','remove_condition','resistance_penetration')) then raise exception 'Unsupported runtime effect'; end if; if effect->>'kind'='ward' and (effect->>'target' is distinct from 'ac' or effect->>'type' is distinct from 'power' or effect->>'duration' is distinct from 'encounter' or coalesce(effect->>'remaining','') !~ '^[1-9][0-9]{0,3}$') then raise exception 'Invalid ward definition'; end if; if effect->>'kind'='weapon_advantage' and (effect->>'duration' is distinct from 'turn' or i.equipped_slot not in ('main_hand','off_hand')) then raise exception 'Invalid weapon advantage definition'; end if; if effect->>'kind'='resistance_penetration' and (
   freq<>'daily' or effect->>'duration' is distinct from 'encounter'
   or coalesce(effect->>'amount','') !~ '^[1-9][0-9]{0,3}$'
   or i.equipped_slot not in ('main_hand','off_hand')) then
   raise exception 'Invalid resistance penetration definition';
 end if;
 if effect->>'kind'='remove_condition' and (effect->>'condition' is distinct from 'prone' or p->>'requirement_condition' is distinct from 'prone') then raise exception 'Invalid condition removal definition'; end if; if freq<>'at-will' then select uses_spent into spent from character_item_power_state where item_id=i.id and power_key=p_power_key; if coalesce(spent,0)>0 then raise exception 'Power already expended'; end if; insert into character_item_power_state(item_id,power_key,uses_spent) values(i.id,p_power_key,1) on conflict(item_id,power_key) do update set uses_spent=1; end if; if effect->>'kind'='remove_condition' then update character_runtime_state r set conditions_json=coalesce((select jsonb_agg(c) from jsonb_array_elements(r.conditions_json) c where c->>'conditionId'<>effect->>'condition'),'[]') where r.character_id=i.character_id; elsif effect is not null then insert into character_active_effects(character_id,item_id,effect_key,state) values(i.character_id,i.id,p_power_key,effect); end if; end $$;

-- Update the imported definition in place so all existing copies gain the power.
with imported as (select '{"powers": [{"key": "wyrms-hunger", "name": "Wyrm''s Hunger", "frequency": "daily", "actions": 0, "effect": "Until the end of the encounter, attacks made using this weapon have Resistance Penetration 10 instead of Resistance Penetration 5 against creatures of this item''s Rank or lower.", "trigger": "You hit a creature of this item''s rank or lower with an attack using this weapon.", "runtime_effect": {"kind": "resistance_penetration", "duration": "encounter", "amount": 10}}], "inventory_reference": {"category": "Wyrmtooth", "rules": "Attacks with this weapon gain Resistance Penetration 5 against creatures of the item''s rank or lower. Penetration only reduces the resistance applied to the attack, to a minimum of 0.\n\nCritical hit: reduce the target''s Damage Resistances by 5 (save ends)."}}'::jsonb as definition)
update public.enchantment_definitions e
set definition = e.definition || jsonb_build_object(
  'inventory_reference', imported.definition->'inventory_reference',
  'powers', coalesce((select jsonb_agg(power order by ord)
     from jsonb_array_elements(coalesce(e.definition->'powers','[]')) with ordinality p(power,ord)
     where power->>'key' is distinct from 'wyrms-hunger'),'[]') || (imported.definition->'powers')
)
from imported
where e.id = 'wyrmtooth-faint';
