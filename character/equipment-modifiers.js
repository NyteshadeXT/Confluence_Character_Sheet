/* Phase 4: derived equipment modifiers, no mutation of character base state. */
(function(root){
function resolve(items,target,weaponId=null){
 const entries=[],conditional=[],equipmentIds=[];
 for(const i of items||[]){if(!i.equipped_slot)continue;equipmentIds.push(i.id);
 for(const d of [i.equipment,i.enchantment])for(const m of d?.definition?.modifiers||[]){
 if(String(m.target).toLowerCase()!==target.toLowerCase())continue;
 if(target.startsWith('weapon.')&&i.id!==weaponId)continue;
 const value=Number(m.value),type=String(m.type||'untyped').toLowerCase();
 if(!Number.isFinite(value)||!['item','enhancement','power','untyped'].includes(type))continue;
 const entry={value,type,source:d.name,target:m.target,equipmentId:i.id,...(target.startsWith('weapon.')?{weaponId:i.id}:{})};if(m.condition){conditional.push({...entry,condition:m.condition});continue}
 entries.push(entry);
 }}
 return {...root.ConfluenceModifierResolver.resolve(entries,{target,weaponId,equipmentIds}),conditional};
}
root.ConfluenceEquipmentModifiers={resolve};
})(globalThis);
