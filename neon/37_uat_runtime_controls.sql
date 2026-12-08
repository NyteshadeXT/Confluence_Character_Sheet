begin;

create or replace function public.character_combat_lifecycle(
 p_character_id uuid, p_event text, p_mana integer default null,
 p_stamina integer default null, p_surges integer default null
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from characters c where c.id=p_character_id
   and (owns_character(c.id) or is_campaign_gm(c.campaign_id))) then
   raise exception 'Character owner or GM required';
 end if;
 if p_event is null or p_event not in ('long_rest','end_encounter') then
   raise exception 'Invalid lifecycle event';
 end if;
 if p_event='long_rest' and
    (least(p_mana,p_stamina,p_surges)<0 or p_mana is null or p_stamina is null or p_surges is null) then
   raise exception 'Invalid resource maximum';
 end if;
 perform 1 from characters where id=p_character_id for update;
 perform character_item_event(p_character_id,p_event);
 insert into character_runtime_state(character_id) values(p_character_id) on conflict do nothing;
 if p_event='long_rest' then
   update character_runtime_state r set current_mana=p_mana,current_stamina=p_stamina,
     current_healing_surges=p_surges,daily_expended_json='{}',short_rest_recovery_available=true,
     loadout_unlocked=true,conditions_json=advance_condition_instances(r.conditions_json,'rest'),
     modifiers_json=coalesce((select jsonb_agg(m order by ord) from jsonb_array_elements(r.modifiers_json)
       with ordinality a(m,ord) where coalesce(m->>'duration','manual') not in ('until_rest','until_long_rest')),'[]'),
     updated_at=now() where character_id=p_character_id;
 else
   update character_runtime_state r set combat_active=false,round_number=1,
     modifiers_json=coalesce((select jsonb_agg(m order by ord) from jsonb_array_elements(r.modifiers_json)
       with ordinality a(m,ord) where coalesce(m->>'duration','manual') not in ('combat','encounter')),'[]'),
     updated_at=now() where character_id=p_character_id;
 end if;
end $$;

create or replace function public.gm_edit_combat_modifier(
 p_character_id uuid,p_modifier jsonb default null,p_index integer default null,p_expected jsonb default null
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare current_modifiers jsonb;
begin
 perform 1 from characters c where c.id=p_character_id and is_campaign_gm(c.campaign_id) for update;
 if not found then raise exception 'GM access required'; end if;
 insert into character_runtime_state(character_id) values(p_character_id) on conflict do nothing;
 select modifiers_json into current_modifiers from character_runtime_state where character_id=p_character_id for update;
 if p_index is null then
   if jsonb_typeof(p_modifier) is distinct from 'object'
      or coalesce(p_modifier->>'type','') not in ('item','power','circumstance','untyped')
      or coalesce(p_modifier->>'scope','') not in ('all','attacks','power_attacks','weapon_attacks','weapon_damage',
         'defenses','ac','fortitude','reflex','will','initiative','skills')
      or coalesce(p_modifier->>'duration','') not in ('manual','combat','encounter','until_rest','until_long_rest')
      or jsonb_typeof(p_modifier->'value') is distinct from 'number'
      or (p_modifier->>'value')::numeric=0
      or nullif(btrim(p_modifier->>'label'),'') is null then
     raise exception 'Invalid combat modifier';
   end if;
   current_modifiers:=current_modifiers||jsonb_build_array(p_modifier);
 else
   if p_index<0 or p_index>=jsonb_array_length(current_modifiers)
      or current_modifiers is distinct from p_expected then
     raise exception 'Modifiers changed. Reload the sheet and try again.';
   end if;
   current_modifiers:=current_modifiers-p_index;
 end if;
 update character_runtime_state set modifiers_json=current_modifiers,updated_at=now() where character_id=p_character_id;
 return current_modifiers;
end $$;

revoke all on function public.character_combat_lifecycle(uuid,text,integer,integer,integer),
 public.gm_edit_combat_modifier(uuid,jsonb,integer,jsonb) from public,anonymous;
grant execute on function public.character_combat_lifecycle(uuid,text,integer,integer,integer),
 public.gm_edit_combat_modifier(uuid,jsonb,integer,jsonb) to authenticated;

create or replace function public.player_update_runtime(p_character_id uuid,p_state jsonb) returns public.character_runtime_state
language plpgsql security definer set search_path=public as $$
declare r public.character_runtime_state;
begin
 if not public.owns_character(p_character_id) then raise exception 'Character ownership required'; end if;
 insert into public.character_runtime_state(character_id) values(p_character_id) on conflict(character_id) do nothing;
 -- The row lock also serializes GM condition mutations and item effects.
 select * into r from public.character_runtime_state where character_id=p_character_id for update;
 if p_state ? 'conditions_json' and p_state ? 'expected_conditions_json'
    and r.conditions_json is distinct from p_state->'expected_conditions_json'
    and r.conditions_json is distinct from p_state->'conditions_json' then
   raise exception 'Conditions changed on the server. Reload the sheet before applying your condition edits again.'
      using errcode='40001';
 end if;
 if p_state ? 'modifiers_json' and p_state ? 'expected_modifiers_json'
    and r.modifiers_json is distinct from p_state->'expected_modifiers_json'
    and r.modifiers_json is distinct from p_state->'modifiers_json' then
   raise exception 'Modifiers changed on the server. Reload the sheet before applying your modifier edits again.'
      using errcode='40001';
 end if;
 update public.character_runtime_state
 set
  current_hp=coalesce((p_state->>'current_hp')::int,current_hp),
  current_mana=coalesce((p_state->>'current_mana')::int,current_mana),
  current_stamina=coalesce((p_state->>'current_stamina')::int,current_stamina),
  current_healing_surges=coalesce((p_state->>'current_healing_surges')::int,current_healing_surges),
  temporary_hp=coalesce((p_state->>'temporary_hp')::int,temporary_hp),
  barrier=coalesce((p_state->>'barrier')::int,barrier),
  combat_active=coalesce((p_state->>'combat_active')::boolean,combat_active),
  round_number=coalesce((p_state->>'round_number')::int,round_number),
  short_rest_recovery_available=coalesce((p_state->>'short_rest_recovery_available')::boolean,short_rest_recovery_available),
  loadout_unlocked=coalesce((p_state->>'loadout_unlocked')::boolean,loadout_unlocked),
  conditions_json=coalesce(p_state->'conditions_json',conditions_json),
  modifiers_json=coalesce(p_state->'modifiers_json',modifiers_json),
  daily_expended_json=coalesce(p_state->'daily_expended_json',daily_expended_json),
  updated_at=now()
 where character_id=p_character_id returning * into r;
 return r;
end $$;

insert into public.enchantment_definitions(id,name,applies_to,allowed_groups,weapon_mode,rank,rarity,definition)
select 'fortified-shield-faint',name,'arms',array['shield'],weapon_mode,rank,rarity,definition
from public.enchantment_definitions where id='fortified-faint'
on conflict(id) do nothing;

commit;
