-- One-time rollout. Existing inventory keeps its definitions and remains usable.
-- Use GM Studio to release definitions for future acquisition.
begin;

update public.equipment_definitions
set is_active = false
where kind = 'magic' and is_active;

update public.enchantment_definitions
set is_active = false
where is_active;

commit;
