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
