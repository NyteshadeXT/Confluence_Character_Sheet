CREATE OR REPLACE FUNCTION public.gm_upsert_essence_definition(p_id text, p_name text, p_associated_ability text, p_definition jsonb, p_is_active boolean DEFAULT true)
 RETURNS essence_definitions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare r public.essence_definitions;v_type text;v_rarity text;v_forbidden boolean;begin
if not public.is_system_gm() then raise exception 'GM access required';end if;
v_type:=coalesce(nullif(p_definition->>'essence_type',''),'standard');
if v_type not in ('standard','confluence') then raise exception 'Invalid Essence Type: %',v_type;end if;
v_rarity:=nullif(btrim(p_definition->>'rarity'),'');
v_forbidden:=coalesce((p_definition->>'is_forbidden')::boolean,false);
insert into public.essence_definitions(id,name,associated_ability,definition,is_active,essence_type,rarity,is_forbidden)
values(lower(trim(p_id)),trim(p_name),trim(p_associated_ability),(coalesce(p_definition,'{}'::jsonb)-'confluence_pattern_draft')||jsonb_build_object('id',lower(trim(p_id)),'name',trim(p_name),'associated_ability',trim(p_associated_ability),'essence_type',v_type,'is_forbidden',v_forbidden,'rarity',v_rarity),coalesce(p_is_active,true),v_type,v_rarity,v_forbidden)
on conflict(id) do update set name=excluded.name,associated_ability=excluded.associated_ability,definition=excluded.definition,is_active=excluded.is_active,essence_type=excluded.essence_type,rarity=excluded.rarity,is_forbidden=excluded.is_forbidden returning * into r;
if p_definition ? 'confluence_pattern_draft' then perform public.gm_replace_confluence_patterns(r.id,p_definition->'confluence_pattern_draft');end if;
return r;end $function$
;
