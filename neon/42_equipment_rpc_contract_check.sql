-- READ-ONLY. Run after the equipment migrations. Expected result: zero rows.
-- The Data API resolves JSON RPC payloads by their argument names.
with expected(name, signature, argument_names) as (values
  ('activate_character_item_power','uuid,text',array['p_item_id','p_power_key']),
  ('add_character_equipment','uuid,text,text',array['p_character_id','p_equipment_id','p_enchantment_id']),
  ('character_combat_lifecycle','uuid,text,integer,integer,integer',array['p_character_id','p_event','p_mana','p_stamina','p_surges']),
  ('character_item_event','uuid,text,uuid',array['p_character_id','p_event','p_item_id']),
  ('get_character_equipment','uuid',array['p_character_id']),
  ('get_character_item_runtime','uuid',array['p_character_id']),
  ('get_equipment_catalog','',array[]::text[]),
  ('gm_advance_conditions','uuid,text',array['p_character_id','p_event']),
  ('gm_edit_combat_modifier','uuid,jsonb,integer,jsonb',array['p_character_id','p_modifier','p_index','p_expected']),
  ('gm_get_equipment_catalog','',array[]::text[]),
  ('gm_manage_character_condition','uuid,text,text,integer',array['p_character_id','p_condition_id','p_operation','p_value']),
  ('gm_manage_condition_instance','uuid,text,text,text,integer,text,text',
    array['p_character_id','p_operation','p_instance_id','p_condition_id','p_value','p_source','p_lifecycle']),
  ('gm_save_equipment_definition','text,jsonb,boolean',array['p_kind','p_record','p_create']),
  ('player_update_profile_state','uuid,jsonb,jsonb,jsonb,jsonb',
    array['p_character_id','p_training','p_equipment','p_loadout','p_essence_choices']),
  ('remove_character_equipment','uuid',array['p_item_id']),
  ('set_character_enchantment','uuid,text',array['p_item_id','p_enchantment_id']),
  ('set_character_equipment_slot','uuid,text',array['p_item_id','p_slot']),
  ('set_character_weapon_focus','uuid,text',array['p_item_id','p_group'])
), checks as (
  select e.name, e.signature, e.argument_names as expected_arguments, p.proargnames as actual_arguments,
    array_remove(array[
      case when p.oid is null then 'Missing signature' end,
      case when p.oid is not null and coalesce(p.proargnames,array[]::text[])<>e.argument_names
           then 'Named arguments differ' end,
      case when not has_function_privilege('authenticated',p.oid,'EXECUTE') then 'Authenticated grant missing' end,
      case when has_function_privilege('anonymous',p.oid,'EXECUTE') then 'Anonymous can execute' end,
      case when exists (
        select 1 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
        where acl.grantee=0 and acl.privilege_type='EXECUTE'
      ) then 'PUBLIC can execute' end
    ],null) as issues
  from expected e
  left join pg_proc p on p.oid=to_regprocedure(format('public.%I(%s)',e.name,e.signature))
)
select * from checks where cardinality(issues)>0 order by name;
