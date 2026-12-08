create or replace function public.character_item_event(p_character_id uuid,p_event text,p_item_id uuid default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$ begin
if not coalesce(owns_character(p_character_id),false) then raise exception 'Character owner required'; end if;
perform 1 from characters where id=p_character_id for update;
if p_event='long_rest' then
update character_item_power_state s set uses_spent=0 from character_equipment i where s.item_id=i.id and i.character_id=p_character_id;
update character_active_effects set state=state||'{"expired":true}'::jsonb where character_id=p_character_id;
elsif p_event='end_encounter' then
update character_item_power_state s set uses_spent=0 from character_equipment i join equipment_definitions d on d.id=i.equipment_id left join enchantment_definitions e on e.id=i.enchantment_id where s.item_id=i.id and i.character_id=p_character_id and exists(select 1 from jsonb_array_elements(coalesce(d.definition->'powers','[]')||coalesce(e.definition->'powers','[]')) p where p->>'key'=s.power_key and p->>'frequency'='encounter');
update character_active_effects set state=state||'{"expired":true}'::jsonb where character_id=p_character_id and state->>'duration' in ('encounter','turn');
elsif p_event='next_turn' then
update character_active_effects set state=state||'{"expired":true}'::jsonb where character_id=p_character_id and state->>'duration'='turn';
elsif p_event='hit_ac' then
update character_active_effects e set state=jsonb_set(e.state,'{remaining}',to_jsonb(greatest(0,(e.state->>'remaining')::int-1))) from character_equipment i where e.character_id=p_character_id and e.item_id=i.id and i.character_id=p_character_id and i.equipped_slot is not null and e.state->>'kind'='ward' and e.state->>'target'='ac' and not coalesce((e.state->>'expired')::boolean,false);
elsif p_event='weapon_attack' then
if not exists(select 1 from character_equipment where id=p_item_id and character_id=p_character_id and equipped_slot is not null) then raise exception 'Equipped weapon required'; end if;
update character_active_effects set state=state||'{"expired":true}'::jsonb where character_id=p_character_id and item_id=p_item_id and state->>'kind'='weapon_advantage';
else raise exception 'Unknown item event'; end if;
end $$;
revoke all on function public.character_item_event(uuid,text,uuid) from public,anonymous;
grant execute on function public.character_item_event(uuid,text,uuid) to authenticated;