(()=>{'use strict';
let items=[];
const resolve=(target,id)=>ConfluenceEquipmentModifiers.resolve(items.filter(canUseEquipmentAbilities),target,id);
function armorProficiencyModifiers(target){
 const armor=equippedTraining('armor');
 if(!armor.item)return [];
 const trained=armor.name&&isTrained(armor.name);
 const definition=armor.item.equipment?.definition||def(armor.item.definitionId);
 const modifiers=[];
 if(target==='speed'&&Number(definition?.speedPenalty)){
   modifiers.push({type:'untyped',source:definition.name||'Armor',value:Number(definition.speedPenalty)});
 }
 if(!trained){
   const value=target==='speed'?-1:-2;
   modifiers.push({type:'untyped',source:'Untrained armor',value});
 }
 return modifiers;
}
const bonus=(target,id)=>resolve(target,id).total;
function combined(target,manual,extra=[],weaponId=null){
 const gear=resolve(target,weaponId);
 const entries=[...gear.applied,...gear.suppressed,...manual.applied,...manual.suppressed,...extra].map(m=>({...m,target}));
 return {...ConfluenceModifierResolver.resolve(entries,{target,weaponId,equipmentIds:items.filter(i=>i.equipped_slot&&canUseEquipmentAbilities(i)).map(i=>i.id)}),conditional:gear.conditional||[]};
}

window.confluenceEquipmentDerived={weaponProfiles(){return items.filter(i=>i.equipped_slot==='main_hand'&&i.equipment?.slot==='weapon').map(i=>{const d=i.equipment.definition||{},legacy=def(d.legacy_id||d.id);return {name:i.equipment.name,dice:legacy?.damage||d.damage,inventoryId:i.id,equippedSlot:i.equipped_slot};})},replace(next){items=Array.isArray(next)?next:[];const max=resourceMaxes();for(const k of ['hp','mana','stamina','surges'])if(Number.isFinite(state.resources[k])&&state.resources[k]>max[k])state.resources[k]=max[k];render()},resolve,powerWeaponDamageBonus(weaponId){
 const item=items.find(i=>i.id===weaponId&&i.equipped_slot&&i.equipment?.slot==='weapon');
 if(!item)return 0;
 const d=item.equipment.definition||{},legacy=def(d.legacy_id||d.id),definition=legacy?{...legacy,weapon_properties:d.weapon_properties}:d;
 const limit=weaponProperties(definition).find(property=>property.id==='mighty')?.value??definition.mighty;
 const mighty=Number.isSafeInteger(limit)&&limit>0?Math.min(limit,Math.max(0,ability('Str').bonus)):0;
 // Essence ability references already include applicable condition damage penalties.
 return mighty+resolveDerived('weapon.damage',['weapon_damage','weapon.damage'],[],weaponId).total;
},applyDefenseModifiers};
function equipmentOtherStats(){const targets=new Set(['speed']);for(const i of items.filter(x=>x.equipped_slot))for(const d of [i.equipment,i.enchantment])for(const m of d?.definition?.modifiers||[])if(/^(resistance|vulnerability)\./i.test(m.target))targets.add(m.target.toLowerCase());return [...targets].map(target=>({target,...(target==='speed'?combined(target,{applied:[],suppressed:[]},armorProficiencyModifiers(target)):resolve(target))})).filter(x=>x.applied.length||x.conditional.length)}
function renderEquipmentOtherStats(){let section=document.getElementById('equipmentOtherStats');if(!section){section=document.createElement('section');section.id='equipmentOtherStats';section.className='panel';document.getElementById('defenseGrid')?.after(section)}section.replaceChildren();const stats=equipmentOtherStats();section.hidden=!stats.length;if(!stats.length)return;const h=document.createElement('h3');h.textContent='Other equipment modifiers';section.append(h);for(const s of stats){const p=document.createElement('p');p.textContent=s.target.replaceAll('.',' — ')+': '+signed(s.total)+' · '+s.applied.map(x=>x.source+' ('+x.type+') '+signed(x.value)).join(', ');section.append(p)}}
const oldRenderDefenses=renderDefenses;renderDefenses=function(d){oldRenderDefenses(d);renderEquipmentOtherStats()};
const oldAbility=ability;ability=function(k){const a=oldAbility(k),equipment=bonus('attribute.'+k.toLowerCase()),score=a.score+equipment;return {...a,equipment,score,bonus:ABILITY_BONUS[score]??Math.floor((score-10)/2)}};
function resolveDerived(target, scopes, conditions, weaponId=null, extra=[]){
 const manual={applied:manualModifierEntries().filter(m=>scopes.includes(String(m.target).trim().toLowerCase())),suppressed:[]};
 return combined(target,manual,[...conditions,...extra],weaponId);
}

const oldSkill=skillValue;
skillValue=function(name){
 const skill=oldSkill(name), target='skill.'+name.toLowerCase();
 const modifiers=resolveDerived(target,['skill:'+name.toLowerCase(),'skills','all'],conditionModifiers('skill',name));
 return {...skill,total:skill.total-skill.manual-skill.condition+modifiers.total,modifierResolution:modifiers};
};

// Worn inventory gear takes precedence per slot, including for untrained characters.
const oldEquippedTraining=equippedTraining;
equippedTraining=function(kind){
 const item=items.find(i=>i.equipped_slot===(kind==='armor'?'armor':'arms')&&i.equipment?.definition?.kind===kind);
 if(!item)return oldEquippedTraining(kind);
 const definition=item.equipment.definition, name=definition.trainingName||null;
 const trained=name&&isTrained(name);
 return {item,name,rank:name?rating(name):0,bonus:trained?rankedTrainingBonus(name):0,gear:trained?Number(definition.ac)||0:0};
};

const oldPower=powerAttackBonus;
powerAttackBonus=function(id){
 const attack=oldPower(id);
 const modifiers=resolveDerived('power.attack',['power_attacks','attacks','all'],conditionModifiers('attack',attack.abilityKey),null,armorProficiencyModifiers('power.attack'));
 return {...attack,total:attack.total-attack.manual-attack.condition+modifiers.total,modifierResolution:modifiers};
};

const oldWeaponAttack=weaponAttack;
weaponAttack=function(item){
 const attack=oldWeaponAttack(item), definition=weaponDefinition(item);
 const limit=weaponProperties(definition).find(property=>property.id==='mighty')?.value??definition.mighty;
 const mighty=Number.isSafeInteger(limit)&&limit>0
   ?Math.min(limit,Math.max(0,ability('Str').bonus)):0;
 const weaponId=item.inventoryId??null;
 for(const profile of [attack.normal,attack.thrown]){
   if(!profile)continue;
   const attackModifiers=resolveDerived('weapon.attack',['weapon_attacks','attacks','all'],conditionModifiers('attack',profile.attr),weaponId,armorProficiencyModifiers('weapon.attack'));
   const damageModifiers=resolveDerived('weapon.damage',['weapon_damage','weapon.damage'],conditionModifiers('damage',profile.attr),weaponId);
   const damageBonus=profile.b+mighty+damageModifiers.total;
   profile.toHit+=attackModifiers.total-profile.manual-profile.condition;
   profile.damage=definition.damage+' '+signed(damageBonus);
   profile.mighty=mighty;
   profile.attackModifiers=attackModifiers;
   profile.damageModifiers=damageModifiers;
 }
 return attack;
};

function applyDefenseModifiers(defense){
 for(const key of ['ac','fortitude','reflex','will','initiative']){
   const initiative=key==='initiative';
   const name=key==='ac'?'AC':key[0].toUpperCase()+key.slice(1);
   const extra=key==='ac'?window.confluenceItemRuntime?.wardModifiers?.()||[]:key==='reflex'?armorProficiencyModifiers(key):[];
   const scopes=initiative?[key,'all']:[key,'defenses','all'];
   const modifiers=resolveDerived(key,scopes,conditionModifiers(initiative?'initiative':'defense',name),null,extra);
   const breakdown=defense.breakdown[key];
   const replaced=breakdown.filter(([label])=>label==='Active'||label==='Conditions');
   defense[key]+=modifiers.total-replaced.reduce((sum,[,value])=>sum+value,0);
   defense.breakdown[key]=breakdown.filter(([label])=>label!=='Active'&&label!=='Conditions')
     .concat(modifiers.applied.map(m=>[m.source+' ('+m.type+')',m.value]))
     .concat(modifiers.suppressed.map(m=>[m.source+' ('+m.type+', suppressed '+signed(m.value)+')',0]));
 }
 return defense;
}
const oldMax=resourceMaxes;
resourceMaxes=function(){
 const max=oldMax();
 for(const key of ['hp','mana','stamina','surges'])max[key]=Math.max(0,max[key]+bonus('max.'+key));
 const drained=conditionValue('drained');
 if(drained){
  const progress=characterProgress();
  const level=Math.max(1,tierIndex(progress.tier)*10+progress.rank);
  max.hp=Math.max(0,max.hp-level*drained);
 }
 return max;
};
const oldAttributes=renderAttributes;renderAttributes=function(){oldAttributes();const rows=document.querySelectorAll('#attributeGrid .attribute');for(const [n,k] of ['Str','Dex','Con','Int','Wis','Cha'].entries()){const a=ability(k);if(a.equipment){const s=rows[n]?.querySelector('.small');if(s)s.textContent+=' · Equipment '+signed(a.equipment)}}};
const oldCombat=renderCombat;renderCombat=function(max,ds){oldCombat(max,ds);const target=document.getElementById('combatWeapons');const weapons=items.filter(i=>i.equipped_slot&&i.equipment?.slot==='weapon');if(!target||!weapons.length)return;
const intrinsicAttacks=[...target.querySelectorAll('[data-unarmed-attack],[data-natural-attack-card]')];target.replaceChildren();const section=document.createElement('section');section.className='panel';const title=document.createElement('h3');title.textContent='Inventory weapons';section.append(title);
for(const i of weapons){const d=i.equipment.definition||{},legacy=def(d.legacy_id||d.id),profileDefinition=legacy?{...legacy,weapon_properties:d.weapon_properties}:(d.kind==='weapon'&&['melee','ranged'].includes(d.mode)&&/^\d+d\d+$/.test(d.damage)?d:null);const card=document.createElement('article');card.className='weapon-quick-card';const h=document.createElement('h3');h.textContent=i.enchantment?i.enchantment.name.replace(/\s*\([^)]*\)$/,'')+' '+i.equipment.name+(i.enchantment.name.match(/\([^)]*\)$/)?.[0]?' '+i.enchantment.name.match(/\([^)]*\)$/)[0]:''):i.equipment.name;card.append(h);
if(profileDefinition){
 renderWeaponProperties(card,profileDefinition);
 const attack=weaponAttack({weaponDefinition:profileDefinition,focusGroup:i.focus_group||null,inventoryId:i.id});
 for(const [label,profile] of [['Attack',attack.normal],['Thrown',attack.thrown]]){
   if(!profile)continue;
   const result=document.createElement('p');
   result.textContent=label+': 1d20 '+signed(profile.toHit)+' · Damage '+profile.damage;
   card.append(result);
   const details=document.createElement('details'),summary=document.createElement('summary');
   summary.textContent='Math';
   details.append(summary);
   const focus=document.createElement('p');
   focus.textContent='Weapon focus: '+(i.focus_group||'Not selected');
   details.append(focus);
   const attribute=['Attribute ('+profile.attr+')',profile.b];
   const attackParts=[attribute,['Weapon training',profile.trainingBonus],['Rank',profile.rankBonus],
     ['Potency',profile.potency],['Essence',profile.essenceAttack],['Round',profile.roundBonus]];
   for(const [heading,parts,modifiers] of [
     ['Attack',attackParts,profile.attackModifiers],['Damage',[attribute,['Mighty',profile.mighty]],profile.damageModifiers]
   ]){
     const line=document.createElement('p');
     const base=parts.filter(([,value],index)=>index===0||value).map(([name,value])=>name+' '+signed(value));
     line.textContent=heading+': '+[...base,...modifierMathParts(modifiers)].join(' · ');
     details.append(line);
   }
   card.append(details);
 }
}else{
 const p=document.createElement('p');
 p.textContent='Base weapon attack profile not available.';
 card.append(p);
}
for(const source of [i.equipment,i.enchantment]){const d=source?.definition;if(!d)continue;if(d.critical||d.conditional_critical){const p=document.createElement('p');p.textContent=(d.critical?'Critical extra damage: '+d.critical:'')+(d.conditional_critical?' · '+d.conditional_critical.condition+': '+d.conditional_critical.replacement+' instead':'');card.append(p)}}section.append(card);
 const reference=i.enchantment?.definition?.inventory_reference;
 if(reference?.rules){
   const details=document.createElement('details'),summary=document.createElement('summary'),rules=document.createElement('p');
   summary.textContent=reference.category+' rules · resolve at the table';
   rules.textContent=reference.rules;rules.style.whiteSpace='pre-line';
   details.append(summary,rules);card.append(details);
 }
}target.append(section);target.append(...intrinsicAttacks)};
})();