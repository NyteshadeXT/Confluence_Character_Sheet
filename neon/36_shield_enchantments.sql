begin;

alter table public.enchantment_definitions
  drop constraint enchantment_definitions_applies_to_check,
  add constraint enchantment_definitions_applies_to_check check (applies_to in ('weapon','armor','arms'));

create or replace function public.equipment_validate() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare
 d equipment_definitions;
 e enchantment_definitions;
 occupied integer;
begin
 perform 1 from characters where id=new.character_id for update;
 select * into strict d from equipment_definitions where id=new.equipment_id;
 if new.enchantment_id is not null then
   select * into strict e from enchantment_definitions where id=new.enchantment_id;
   if d.slot<>e.applies_to
      or (e.applies_to='arms' and d.definition->>'kind' is distinct from 'shield')
      or not ('any'=any(e.allowed_groups) or coalesce(d.equipment_group,'')=any(e.allowed_groups))
      or (d.slot='weapon' and e.weapon_mode<>'any' and e.weapon_mode<>d.weapon_mode) then
     raise exception 'Incompatible enchantment';
   end if;
 end if;
 if new.equipped_slot is null then return new; end if;
 if not (new.equipped_slot=d.slot and d.slot not in ('ring','weapon','inventory')
         or d.slot='ring' and new.equipped_slot in ('ring1','ring2')
         or d.slot='weapon' and new.equipped_slot in ('main_hand','off_hand')) then
   raise exception 'Invalid equipment slot';
 end if;
 if d.hands_required=2 and new.equipped_slot<>'main_hand' then
   raise exception 'Two-handed weapon requires main hand';
 end if;
 select coalesce(sum(ed.hands_required),0) into occupied
 from character_equipment ce join equipment_definitions ed on ed.id=ce.equipment_id
 where ce.character_id=new.character_id and ce.id<>new.id and ce.equipped_slot is not null;
 if occupied+d.hands_required>2 then raise exception 'Not enough free hands'; end if;
 if (new.equipped_slot='off_hand' and exists(
       select 1 from character_equipment ce join equipment_definitions ed on ed.id=ce.equipment_id
       where ce.character_id=new.character_id and ce.equipped_slot='arms' and ed.hands_required=1
     )) or (new.equipped_slot='arms' and d.hands_required=1 and exists(
       select 1 from character_equipment ce
       where ce.character_id=new.character_id and ce.equipped_slot='off_hand'
     )) then
   raise exception 'Shield occupies off hand';
 end if;
 return new;
end $$;

commit;
