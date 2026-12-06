-- Run on isolated development database. Fixtures rolled back.
do $$ declare cid uuid; a uuid; b uuid; c uuid; rejected boolean; begin select id into cid from characters limit 1; if cid is null then raise exception 'No test character'; end if; begin
insert into equipment_definitions(id,name,kind,slot,equipment_group,weapon_mode,hands_required) values ('test-rapier','Test Rapier','base','weapon','light blade','melee',1),('test-greatsword','Test Greatsword','base','weapon','heavy blade','melee',2),('test-shield','Test Shield','base','arms',null,null,1),('test-ring','Test Ring','base','ring',null,null,0),('test-hide','Test Hide','base','armor','hide',null,0),('test-plate','Test Plate','base','armor','plate',null,0);
insert into character_equipment(character_id,equipment_id,equipped_slot) values(cid,'test-ring','ring1') returning id into a;
insert into character_equipment(character_id,equipment_id,equipped_slot) values(cid,'test-ring','ring2');
rejected:=false; begin insert into character_equipment(character_id,equipment_id,equipped_slot) values(cid,'test-ring','ring2'); exception when unique_violation then rejected:=true; end; if not rejected then raise exception 'Duplicate ring accepted'; end if;
insert into character_equipment(character_id,equipment_id,equipped_slot,enchantment_id) values(cid,'test-rapier','main_hand','opportunist-faint') returning id into b;
insert into character_equipment(character_id,equipment_id,equipped_slot) values(cid,'test-shield','arms') returning id into c;
rejected:=false; begin insert into character_equipment(character_id,equipment_id,equipped_slot) values(cid,'test-rapier','off_hand'); exception when raise_exception then rejected:=true; end; if not rejected then raise exception 'Shield conflict accepted'; end if;
update character_equipment set equipped_slot=null where id in (b,c);
insert into character_equipment(character_id,equipment_id,equipped_slot,enchantment_id) values(cid,'test-greatsword','main_hand','augmented-faint');
rejected:=false; begin update character_equipment set equipped_slot='arms' where id=c; exception when raise_exception then rejected:=true; end; if not rejected then raise exception 'Two-handed shield conflict accepted'; end if;
insert into character_equipment(character_id,equipment_id,equipped_slot,enchantment_id) values(cid,'test-hide','armor','barkskin-faint');
rejected:=false; begin insert into character_equipment(character_id,equipment_id,enchantment_id) values(cid,'test-plate','barkskin-faint'); exception when raise_exception then rejected:=true; end; if not rejected then raise exception 'Invalid armor enchantment accepted'; end if;
rejected:=false; begin insert into character_equipment(character_id,equipment_id,enchantment_id) values(cid,'test-greatsword','opportunist-faint'); exception when raise_exception then rejected:=true; end; if not rejected then raise exception 'Invalid weapon enchantment accepted'; end if;
rejected:=false; begin insert into character_equipment(character_id,equipment_id,equipped_slot) values(cid,'acrobat-boots','head'); exception when raise_exception then rejected:=true; end; if not rejected then raise exception 'Invalid slot accepted'; end if;
raise sqlstate 'Z0001' using message='Successful test rollback'; exception when sqlstate 'Z0001' then null; end; end $$;
