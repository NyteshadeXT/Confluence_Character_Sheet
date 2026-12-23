-- Confluence Essence Library foundation (UAT first)
-- Apply to a Neon development branch before production.
create unique index if not exists essence_definitions_unique_normalized_name on public.essence_definitions (lower(btrim(name)));
alter table public.essence_definitions add column if not exists essence_type text not null default 'standard';
alter table public.essence_definitions add column if not exists rarity text;
alter table public.essence_definitions add column if not exists is_forbidden boolean not null default false;
do $$ begin
 if not exists(select 1 from pg_constraint where conname='essence_definitions_type_check') then
  alter table public.essence_definitions add constraint essence_definitions_type_check check(essence_type in ('standard','confluence'));
 end if;
end $$;

create table if not exists public.confluence_essence_patterns (
 id bigint generated always as identity primary key,
 confluence_essence_id text not null references public.essence_definitions(id) on delete restrict,
 essence_a text not null references public.essence_definitions(id) on delete restrict,
 essence_b text not null references public.essence_definitions(id) on delete restrict,
 essence_c text not null references public.essence_definitions(id) on delete restrict,
 pattern_key text generated always as (
 least(essence_a,essence_b,essence_c)||'|'||
 case when essence_a<=essence_b and essence_b<=essence_c then essence_b
 when essence_a<=essence_c and essence_c<=essence_b then essence_c
 when essence_b<=essence_a and essence_a<=essence_c then essence_a
 when essence_b<=essence_c and essence_c<=essence_a then essence_c
 when essence_c<=essence_a and essence_a<=essence_b then essence_a else essence_b end
 ||'|'||greatest(essence_a,essence_b,essence_c)) stored,
 acknowledged_overlap boolean not null default false,
 notes text not null default '',
 constraint confluence_pattern_distinct check(essence_a<>essence_b and essence_a<>essence_c and essence_b<>essence_c),
 constraint confluence_pattern_one_per_essence unique(confluence_essence_id,pattern_key)
);
create index if not exists confluence_patterns_pattern_lookup on public.confluence_essence_patterns(pattern_key);
alter table public.confluence_essence_patterns enable row level security;
revoke all on public.confluence_essence_patterns from public;

create or replace function public.confluence_validate_pattern_rows() returns trigger language plpgsql set search_path=public as $$
begin
 if not exists(select 1 from public.essence_definitions where id=new.confluence_essence_id and essence_type='confluence') then raise exception 'Pattern owner must be a Confluence Essence';end if;
 if (select count(*) from public.essence_definitions where id in(new.essence_a,new.essence_b,new.essence_c) and essence_type='standard')<>3 then raise exception 'All contributors must be Standard Essences';end if;
 return new;
end $$;
drop trigger if exists confluence_pattern_validate on public.confluence_essence_patterns;
create trigger confluence_pattern_validate before insert or update on public.confluence_essence_patterns for each row execute function public.confluence_validate_pattern_rows();

create or replace function public.confluence_guard_essence_type() returns trigger language plpgsql set search_path=public as $$
begin
 if new.essence_type<>old.essence_type and exists(select 1 from public.confluence_essence_patterns where confluence_essence_id=new.id or essence_a=new.id or essence_b=new.id or essence_c=new.id) then raise exception 'Essence type cannot change while referenced by Confluence patterns';end if;
 return new;
end $$;
drop trigger if exists confluence_guard_essence_type on public.essence_definitions;
create trigger confluence_guard_essence_type before update of essence_type on public.essence_definitions for each row execute function public.confluence_guard_essence_type();

create or replace function public.gm_upsert_essence_definition(p_id text,p_name text,p_associated_ability text,p_definition jsonb,p_is_active boolean default true)
returns public.essence_definitions language plpgsql security definer set search_path=public as $$
declare r public.essence_definitions;v_type text;v_rarity text;v_forbidden boolean;
begin
 if not public.is_system_gm() then raise exception 'GM access required';end if;
 v_type:=coalesce(nullif(p_definition->>'essence_type',''),'standard');
 if v_type not in ('standard','confluence') then raise exception 'Invalid Essence Type: %',v_type;end if;
 v_rarity:=nullif(btrim(p_definition->>'rarity'),'');
 v_forbidden:=coalesce((p_definition->>'is_forbidden')::boolean,false);
 insert into public.essence_definitions(id,name,associated_ability,definition,is_active,essence_type,rarity,is_forbidden)
 values(lower(trim(p_id)),trim(p_name),trim(p_associated_ability),coalesce(p_definition,'{}'::jsonb)||jsonb_build_object('id',lower(trim(p_id)),'name',trim(p_name),'associated_ability',trim(p_associated_ability),'essence_type',v_type,'is_forbidden',v_forbidden,'rarity',v_rarity),coalesce(p_is_active,true),v_type,v_rarity,v_forbidden)
 on conflict(id) do update set name=excluded.name,associated_ability=excluded.associated_ability,definition=excluded.definition,is_active=excluded.is_active,essence_type=excluded.essence_type,rarity=excluded.rarity,is_forbidden=excluded.is_forbidden returning * into r;
 return r;
end $$;

create or replace function public.gm_get_system_catalog() returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if not public.is_system_gm() then raise exception 'System GM authorization required';end if;
 return jsonb_build_object(
 'ancestries',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'definition',definition,'is_active',is_active) order by name),'[]'::jsonb) from public.ancestry_definitions),
 'essences',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'associated_ability',associated_ability,'definition',definition,'essence_type',essence_type,'rarity',rarity,'is_forbidden',is_forbidden,'is_active',is_active) order by name),'[]'::jsonb) from public.essence_definitions),
 'confluence_patterns',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'confluence_essence_id',confluence_essence_id,'contributors',jsonb_build_array(essence_a,essence_b,essence_c),'pattern_key',pattern_key,'acknowledged_overlap',acknowledged_overlap,'notes',notes) order by confluence_essence_id,pattern_key),'[]'::jsonb) from public.confluence_essence_patterns),
 'powers',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'slot_index',slot_index,'definition',definition,'is_active',is_active) order by slot_index,name),'[]'::jsonb) from public.power_definitions),
 'eligibility',(select coalesce(jsonb_agg(jsonb_build_object('essence_id',essence_id,'power_id',power_id)),'[]'::jsonb) from public.essence_power_eligibility),
 'conditions',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'definition',definition,'is_active',is_active) order by name),'[]'::jsonb) from public.condition_definitions)
 );
end $$;

create or replace function public.gm_replace_confluence_patterns(p_confluence_essence_id text,p_patterns jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb;ids text[];
begin
 if not public.is_system_gm() then raise exception 'GM access required';end if;
 if (select essence_type from public.essence_definitions where id=p_confluence_essence_id) is distinct from 'confluence' then raise exception 'Confluence Essence required';end if;
 if jsonb_typeof(p_patterns) is distinct from 'array' then raise exception 'Patterns must be an array';end if;
 delete from public.confluence_essence_patterns where confluence_essence_id=p_confluence_essence_id;
 for item in select value from jsonb_array_elements(p_patterns) loop
  if jsonb_typeof(item->'contributors') is distinct from 'array' or jsonb_array_length(item->'contributors')<>3 then raise exception 'Each Confluence pattern needs exactly 3 contributors';end if;
  select array_agg(value order by value) into ids from jsonb_array_elements_text(item->'contributors') as x(value);
  if ids[1]=ids[2] or ids[2]=ids[3] then raise exception 'Confluence contributors must be distinct';end if;
  insert into public.confluence_essence_patterns(confluence_essence_id,essence_a,essence_b,essence_c,acknowledged_overlap,notes)
  values(p_confluence_essence_id,ids[1],ids[2],ids[3],coalesce((item->>'acknowledged_overlap')::boolean,false),coalesce(item->>'notes',''));
 end loop;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'contributors',jsonb_build_array(essence_a,essence_b,essence_c),'pattern_key',pattern_key,'acknowledged_overlap',acknowledged_overlap,'notes',notes) order by pattern_key),'[]'::jsonb) from public.confluence_essence_patterns where confluence_essence_id=p_confluence_essence_id);
end $$;
revoke execute on function public.gm_replace_confluence_patterns(text,jsonb) from public;
grant execute on function public.gm_replace_confluence_patterns(text,jsonb) to authenticated;
