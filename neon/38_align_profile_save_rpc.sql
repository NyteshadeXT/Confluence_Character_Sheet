-- Older Neon branches expose JSON-suffixed input names. PostgREST matches
-- requests by name, so the character sheet needs the canonical RPC signature.
do $migration$
begin
 if (select p.proargnames from pg_proc p
     where p.oid=to_regprocedure('public.player_update_profile_state(uuid,jsonb,jsonb,jsonb,jsonb)'))
    = array['p_character_id','p_training_json','p_equipment_json','p_loadout_json','p_essence_choices_json'] then
   alter function public.player_update_profile_state(uuid,jsonb,jsonb,jsonb,jsonb)
     rename to player_update_profile_state_legacy;
   revoke all on function public.player_update_profile_state_legacy(uuid,jsonb,jsonb,jsonb,jsonb)
     from public, anonymous, authenticated;
 end if;
end $migration$;

create or replace function public.player_update_profile_state(
 p_character_id uuid,p_training jsonb,p_equipment jsonb,p_loadout jsonb,p_essence_choices jsonb
) returns public.characters
language plpgsql security definer set search_path=public,pg_temp as $$
declare saved public.characters;
begin
 if not coalesce(public.owns_character(p_character_id),false) then
   raise exception 'Character ownership required';
 end if;
 update public.characters set
   training_json=coalesce(p_training,training_json),
   equipment_json=coalesce(p_equipment,equipment_json),
   loadout_json=coalesce(p_loadout,loadout_json),
   essence_choices_json=coalesce(p_essence_choices,essence_choices_json),
   updated_at=now()
 where id=p_character_id returning * into saved;
 if not found then raise exception 'Character not found'; end if;
 return saved;
end $$;

revoke all on function public.player_update_profile_state(uuid,jsonb,jsonb,jsonb,jsonb) from public,anonymous;
grant execute on function public.player_update_profile_state(uuid,jsonb,jsonb,jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
