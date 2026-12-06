-- Phase 1: isolated equipment inventory foundation
begin;
create table public.equipment_definitions (id text primary key, name text not null, kind text not null check(kind in ('base','magic')), slot text not null check(slot in ('arms','feet','hands','head','neck','ring','waist','armor','weapon','inventory')), equipment_group text, weapon_mode text check(weapon_mode in ('melee','ranged')), hands_required integer not null default 0 check(hands_required between 0 and 2), rank text, rarity text, definition jsonb not null default '{}' check(jsonb_typeof(definition)='object'), is_active boolean not null default true, check((slot='weapon' and hands_required in (1,2) and weapon_mode is not null) or (slot='arms' and hands_required in (0,1)) or (slot not in ('weapon','arms') and hands_required=0)));

create table public.enchantment_definitions (id text primary key, name text not null, applies_to text not null check(applies_to in ('weapon','armor')), allowed_groups text[] not null default array['any'], weapon_mode text not null default 'any' check(weapon_mode in ('any','melee','ranged')), rank text not null, rarity text not null, definition jsonb not null default '{}' check(jsonb_typeof(definition)='object'), is_active boolean not null default true);

create table public.character_equipment (id uuid primary key default gen_random_uuid(), character_id uuid not null references public.characters(id) on delete cascade, equipment_id text not null references public.equipment_definitions(id), enchantment_id text references public.enchantment_definitions(id), equipped_slot text check(equipped_slot in ('arms','feet','hands','head','neck','ring1','ring2','waist','armor','main_hand','off_hand')), acquired_at timestamptz not null default now(), unique(character_id,equipped_slot));

create table public.character_item_power_state (item_id uuid not null references public.character_equipment(id) on delete cascade, power_key text not null, uses_spent integer not null default 0 check(uses_spent>=0), primary key(item_id,power_key));

create table public.character_active_effects (id uuid primary key default gen_random_uuid(), character_id uuid not null references public.characters(id) on delete cascade, item_id uuid references public.character_equipment(id) on delete cascade, effect_key text not null, state jsonb not null default '{}', created_at timestamptz not null default now());

alter table public.equipment_definitions enable row level security;

alter table public.enchantment_definitions enable row level security;

alter table public.character_equipment enable row level security;

alter table public.character_item_power_state enable row level security;

alter table public.character_active_effects enable row level security;

revoke all on public.equipment_definitions,public.enchantment_definitions,public.character_equipment,public.character_item_power_state,public.character_active_effects from public, authenticated, anonymous;

create function public.equipment_validate() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ declare d equipment_definitions; e enchantment_definitions; occupied integer; begin perform 1 from characters where id=new.character_id for update; select * into strict d from equipment_definitions where id=new.equipment_id; if new.enchantment_id is not null then select * into strict e from enchantment_definitions where id=new.enchantment_id; if d.slot<>e.applies_to or not ('any'=any(e.allowed_groups) or coalesce(d.equipment_group,'')=any(e.allowed_groups)) or (d.slot='weapon' and e.weapon_mode<>'any' and e.weapon_mode<>d.weapon_mode) then raise exception 'Incompatible enchantment'; end if; end if; if new.equipped_slot is not null then if not (new.equipped_slot=d.slot and d.slot not in ('ring','weapon','inventory') or d.slot='ring' and new.equipped_slot in ('ring1','ring2') or d.slot='weapon' and new.equipped_slot in ('main_hand','off_hand')) then raise exception 'Invalid equipment slot'; end if; if d.hands_required=2 and new.equipped_slot<>'main_hand' then raise exception 'Two-handed weapon requires main hand'; end if; select coalesce(sum(ed.hands_required),0) into occupied from character_equipment ce join equipment_definitions ed on ed.id=ce.equipment_id where ce.character_id=new.character_id and ce.id<>new.id and ce.equipped_slot is not null; if occupied+d.hands_required>2 then raise exception 'Not enough free hands'; end if; if new.equipped_slot='off_hand' and exists(select 1 from character_equipment ce join equipment_definitions ed on ed.id=ce.equipment_id where ce.character_id=new.character_id and ce.equipped_slot='arms' and ed.hands_required=1) or new.equipped_slot='arms' and d.hands_required=1 and exists(select 1 from character_equipment ce where ce.character_id=new.character_id and ce.equipped_slot='off_hand') then raise exception 'Shield occupies off hand'; end if; end if; return new; end $$;

create trigger equipment_validate before insert or update on public.character_equipment for each row execute function public.equipment_validate();

create function public.get_equipment_catalog() returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$ begin if current_user_id() is null then raise exception 'Authentication required'; end if; return jsonb_build_object('equipment',coalesce((select jsonb_agg(to_jsonb(d) order by name) from equipment_definitions d where is_active),'[]'),'enchantments',coalesce((select jsonb_agg(to_jsonb(e) order by name) from enchantment_definitions e where is_active),'[]')); end $$;

create function public.get_character_equipment(p_character_id uuid) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$ begin if not coalesce(can_read_character(p_character_id),false) then raise exception 'Character access required'; end if; return coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('equipment',to_jsonb(d),'enchantment',to_jsonb(e)) order by c.acquired_at) from character_equipment c join equipment_definitions d on d.id=c.equipment_id left join enchantment_definitions e on e.id=c.enchantment_id where c.character_id=p_character_id),'[]'); end $$;

create function public.add_character_equipment(p_character_id uuid,p_equipment_id text,p_enchantment_id text default null) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$ declare result uuid; begin if not coalesce(can_read_character(p_character_id),false) then raise exception 'Character access required'; end if; if not exists(select 1 from equipment_definitions where id=p_equipment_id and is_active) or (p_enchantment_id is not null and not exists(select 1 from enchantment_definitions where id=p_enchantment_id and is_active)) then raise exception 'Active catalog definition required'; end if; insert into character_equipment(character_id,equipment_id,enchantment_id) values(p_character_id,p_equipment_id,p_enchantment_id) returning id into result; return result; end $$;

create function public.set_character_equipment_slot(p_item_id uuid,p_slot text) returns void language plpgsql security definer set search_path=public,pg_temp as $$ declare cid uuid; begin select character_id into cid from character_equipment where id=p_item_id; if cid is null or not coalesce(can_read_character(cid),false) then raise exception 'Character access required'; end if; perform 1 from characters where id=cid for update; update character_equipment set equipped_slot=p_slot where id=p_item_id; end $$;

revoke all on function public.equipment_validate(),public.get_equipment_catalog(),public.get_character_equipment(uuid),public.add_character_equipment(uuid,text,text),public.set_character_equipment_slot(uuid,text) from public,anonymous,authenticated;

grant execute on function public.get_equipment_catalog(),public.get_character_equipment(uuid),public.add_character_equipment(uuid,text,text),public.set_character_equipment_slot(uuid,text) to authenticated;
commit;
