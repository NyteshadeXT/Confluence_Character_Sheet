-- Retire the shield entry introduced for UAT. Fortified is an armor enchantment.
update public.enchantment_definitions
set is_active = false
where id = 'fortified-shield-faint';
