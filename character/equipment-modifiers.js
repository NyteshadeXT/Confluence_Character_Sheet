/* Phase 4: derived equipment modifiers, no mutation of character base state. */
(function(root){
function resolve(items,target,weaponId=null){
 const typed=new Map(), penalties=new Map(), applied=[],conditional=[];
 for(const i of items||[]){if(!i.equipped_slot)continue;
 for(const d of [i.equipment,i.enchantment])for(const m of d?.definition?.modifiers||[]){
 if(String(m.target).toLowerCase()!==target.toLowerCase())continue;
 if(target.startsWith('weapon.')&&i.id!==weaponId)continue;
 const value=Number(m.value),type=String(m.type||'untyped').toLowerCase();
 if(!Number.isFinite(value)||!['item','enhancement','power','untyped'].includes(type))continue;
 const entry={value,type,source:d.name};if(m.condition){conditional.push({...entry,condition:m.condition});continue}
 if(type==='untyped'){applied.push(entry);continue}
 const map=value<0?penalties:typed,old=map.get(type);
 if(!old||(value<0?value<old.value:value>old.value))map.set(type,entry);
 }}
 applied.push(...typed.values(),...penalties.values());
 return {total:applied.reduce((a,x)=>a+x.value,0),applied,conditional};
}
root.ConfluenceEquipmentModifiers={resolve};
})(globalThis);
