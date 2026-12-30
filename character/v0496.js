
/* Confluence Character v0.4.9.6 — Resolved Power Display */

const v0496Esc=typeof v0492Esc==='function'?v0492Esc:(s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
function v0496PowerExpressionList(id){
 const p=pdef(id),cp=state.powers[id];if(!p||!cp)return [];
 const tiers=['Iron','Bronze','Silver','Gold'];
 const tier=cp.tier||'Iron', index=tiers.indexOf(tier);
 if(index<0)return [];
 const seen=new Set(),out=[];
 for(const [i,t] of tiers.entries()){
  if(i>index)break;
  const legacy=Array.isArray(p.rank_expressions?.[t])?p.rank_expressions[t]:[];
  const structured=p.tier_progression?.find?.(entry=>entry.tier===t)?.rank_expressions||[];
  const all=[...structured,...legacy].filter(ex=>Number.isFinite(Number(ex.rank))&&Number(ex.rank)<=(i===index?Number(cp.rank):9)).sort((a,b)=>Number(a.rank)-Number(b.rank));
  for(const ex of all){
   const key=JSON.stringify([t,ex.rank,ex.name||'',ex.effect||ex.description||'',ex.operations||[]]);
   if(seen.has(key))continue;
   seen.add(key);out.push({...ex,tier:t});
  }
 }
 return out;
}
activeExpressions=function(id){return v0496PowerExpressionList(id)};

function v049681ApplyLegacyExpression(model,ex){
 const text=String(ex.effect||ex.description||'').trim();
 if(!text)return;
 model.text=model.text||{};
 const hit=String(model.text.hit??model.hit_text??'');

 const dmg=text.match(/damage\s+(?:increases|changes|becomes)\s+(?:to\s+)?((?:\d+d\d+|\d+\[W\])(?:\s*[+\-]\s*[^.;]+)?)/i);
 if(dmg&&hit){
  const replacement=dmg[1].trim();
  const current=hit.match(/(?:\d+d\d+|\d+\[W\])(?:\s*[+\-]\s*[^.,;]+)?/i);
  if(current)model.text.hit=hit.replace(current[0],replacement);
 }

 const atk=text.match(/gain\s+([+-]?\d+)\s+(?:bonus\s+)?to\s+attack rolls?/i);
 if(atk){
  model.resolved_rank_effects=model.resolved_rank_effects||[];
  model.resolved_rank_effects.push({type:'rank_attack_bonus',amount:Number(atk[1])||0,text});
 }

 if(!(dmg&&hit)){
  model.resolved_rank_effects=model.resolved_rank_effects||[];
  model.resolved_rank_effects.push({type:'rank_expression_text',rank:ex.rank,name:ex.name||`Rank ${ex.rank}`,text});
 }
}

function v0496ApplyTextOperation(model,op){
 const section=op.section||op.target_section;
 if(!section)return;
 model.text=model.text||{};
 let current=String(model.text[section]??model[`${section}_text`]??'');
 if(op.operation==='replace_text_once'){
  const find=String(op.find??'');
  if(find){
   const idx=current.indexOf(find);
   if(idx>=0)current=current.slice(0,idx)+String(op.replace??'')+current.slice(idx+find.length);
  }
 }else if(op.operation==='replace_text'){
  if(op.find==='__CURRENT_DAMAGE_DICE__'&&String(op.replace||'').includes('|')){
   // Legacy Content Studio stores a targeted replacement as "Section | old text | new text".
   // This is not a dice expression; replacing a dice token leaves the Power unchanged.
   const pieces=String(op.replace).split('|').map(s=>s.trim());
   const before=pieces[1],after=pieces.slice(2).join('|').trim();
   if(before&&current.includes(before))current=current.replace(before,after);
  }else if(op.find==='__CURRENT_DAMAGE_DICE__'){
   current=current.replace(/(?:\b\d+d\d+\b|\b\d+\[W\])/i,String(op.replace??''));
  }else if(op.find==='__CURRENT_DAMAGE_FORMULA__'){
   current=current.replace(/(?:\b\d+d\d+|\b\d+\[W\])(?:\s*[+\-]\s*[^.,;\n]+)?/i,String(op.replace??''));
  }else if(op.find==='__CURRENT_RANGE__'){
   current=current.replace(/\b(?:Melee|Ranged)\s+\d+\b/i,String(op.replace??''));
  }else if(op.find!=null)current=current.split(String(op.find)).join(String(op.replace??''));
  else if(op.value!=null)current=String(op.value);
 }else if(op.operation==='append_text'){
  current=[current,String(op.value||op.text||'')].filter(Boolean).join(current?'\n\n':'');
 }else if(op.operation==='prepend_text'){
  current=[String(op.value||op.text||''),current].filter(Boolean).join(current?'\n\n':'');
 }
 model.text[section]=current;
}
const applyExpressionOperationV0496Base=applyExpressionOperation;
applyExpressionOperation=function(model,op){
 if(op.operation==='add_damage_modifier'){
  model.text=model.text||{};
  const hit=String(model.text.hit??model.hit_text??'');
  const modifier=String(op.value||'').trim();
  if(modifier)model.text.hit=hit.replace(/((?:\d+d\d+|\d+\[W\])[^.;\n]*?)(\s+damage\b)/i,(_,formula,suffix)=>formula+' + '+modifier+suffix);
  return;
 }
 if(op.operation==='replace'&&op.target==='resource_cost'){
  const value=String(op.value??'').trim();
  if(/^none$|^free$|^0$/i.test(value)){model.costs=[];return;}
  const match=value.match(/^(mana|stamina|surges|healing surge|mana or stamina)\s+([+-]?\d+)$/i);
  if(match){
   const normalize=r=>({healing_surge:'surges',healing_surges:'surges',mana_or_stamina:'either_mana_stamina',stamina_or_mana:'either_mana_stamina'})[r]||r;
   const resource=normalize(match[1].toLowerCase().replaceAll(' ','_'));
   const meta=powerMeta(model),freq=String(meta?.frequency||'').toLowerCase(),traits=(meta?.traits||[]).map(t=>String(t).toLowerCase());
   const martial=traits.includes('martial'),magical=traits.some(t=>['arcane','divine','implement','primal','psionic'].includes(t));
   const defaults=['encounter','resource'].includes(freq)?[{resource:martial?(magical?'either_mana_stamina':'stamina'):'mana',amount:1}]:[];
   const costs=Array.isArray(model.costs)?model.costs:defaults;
   const matches=c=>c.consumed!==false&&normalize(String(c.resource).toLowerCase().replaceAll(' ','_'))===resource;
   const prior=costs.filter(matches).reduce((n,c)=>n+Number(c.amount||0),0);
   const amount=Math.max(0,/^[+-]/.test(match[2])?prior+Number(match[2]):Number(match[2]));
   model.costs=[...costs.filter(c=>!matches(c)),...(amount?[{resource,amount}]:[])];
   return;
  }
  return;
 }
 if(['replace_text','replace_text_once','append_text','prepend_text'].includes(op.operation))return v0496ApplyTextOperation(model,op);
 return applyExpressionOperationV0496Base(model,op);
};
resolvedPowerModel=function(id){
 const source=pdef(id);if(!source)return null;
 const model=clone(source);model.resolved_rank_effects=[];
 for(const ex of v0496PowerExpressionList(id)){
  const ops=ex.operations||[];
  if(ops.length){
   for(const op of ops){
    if(['add_damage_modifier','modify','add','replace','remove','unlock','replace_text','replace_text_once','append_text','prepend_text','modify_named_effect','enhance_named_effect'].includes(op.operation)&&!op.trigger&&!op.requirement&&!op.condition){
      applyExpressionOperation(model,op);
    }
   }
  }else{
   v049681ApplyLegacyExpression(model,ex);
  }
  model.resolved_rank_effects.push({
   type:'rank_expression',
   tier:ex.tier,
   rank:ex.rank,
   name:ex.name||`Rank ${ex.rank}`,
   text:ex.effect||ex.description||''
  });
 }
 return model;
};

function v0496EssenceDamageType(id,rawText=''){
 const essence=sourceEssenceForPower(id);if(!essence)return null;
 const text=String(rawText||'');
 // Explicit structured mapping wins when present.
 const p=pdef(id)||{};
 const map=p.damage_type_by_essence||p.essence_damage_types||{};
 const direct=map[essence]||map[essence.toLowerCase?.()];
 if(direct)return String(direct);
 // Support the existing player-facing mapping convention in Hit text.
 const lines=text.replace(/\r/g,'').split('\n');
 for(const line of lines){
  const clean=line.replace(/\*/g,'').replace(/^[-•]\s*/,'').trim();
  const m=clean.match(/^(.+?)\s*[:\-]?\s+(Radiant|Psychic|Mental|Sonic|Force|Fire|Cold|Lightning|Thunder|Acid|Poison|Necrotic|Physical)\s+damage\.?$/i);
  if(!m)continue;
  const names=m[1].split('&').map(x=>x.trim().toLowerCase());
  if(names.includes(essence.toLowerCase())){
   const type=m[2].toLowerCase();
   return type==='mental'?'psychic':type;
  }
 }
 return null;
}
function v0496ResolveDamageText(text,id){
 let out=String(text||''),damageType=v0496EssenceDamageType(id,out);
 if(!damageType)return out;
 // Remove the explanatory mapping once the character's source Essence is known.
 out=out.replace(/\s*The damage type is determined by the Essence that unlocked this power:\s*(?:\n\s*[-•].*)+/i,'');
 out=out.replace(/\s*The damage type is determined by the Essence that unlocked this power:[\s\S]*$/i,'');
 // Add the resolved type before the first untyped "damage".
 out=out.replace(/(\b(?:\d+d\d+(?:\s*[+\-]\s*[^.,;\n]+)?|[\d]+\[W\](?:\s*[+\-]\s*[^.,;\n]+)?)\s+)damage\b/i,`$1${damageType} damage`);
 return out.trim();
}
function v0496ResolveAttackText(text,id){
 const atk=powerAttackBonus(id);
 let out=String(text||'');
 if(/\bPower Attack\b/i.test(out)){
  out=out.replace(/\bPower Attack\b(?!\s*\()/i,`Power Attack (${signed(atk.total)})`);
 }
 return out;
}
function v0496ResolveSectionText(section,value,id){
 let text=asText(value);
 if(section==='attack')text=v0496ResolveAttackText(text,id);
 if(section==='hit'||section==='effect'||section==='miss')text=v0496ResolveDamageText(text,id);
 return replaceModifierReferences(text,id);
}

function powerDisplayAttack(p){
 const r=p?.profile?.resolution||p?.resolution||{};
 return [r.attack,...(Array.isArray(r.attacks)?r.attacks:[])].find(a=>typeof a?.defense==='string'&&a.defense.trim())||null;
}
powerSections=function(p,id){
 const r=p.profile?.resolution||p.resolution||{},attack=powerDisplayAttack(p);
 const attackText=powerField(p,'text.attack','attack_text')||(attack?`Power Attack vs. ${String(attack.defense||'Defense')}`:'');
 const hit=powerField(p,'text.hit','hit_text')||r.hit;
 const miss=powerField(p,'text.miss','miss_text')||r.miss;
 const effect=powerField(p,'text.effect','effect_text')||p.profile?.effects||p.effects;
 const special=powerField(p,'text.special','special_text','special_rules');
 const sustain=powerField(p,'text.sustain','sustain_text');
 return [['attack','Attack',attackText,'attack'],['hit','Hit',hit,'hit'],['miss','Miss',miss,'miss'],['effect','Effect',effect,'effect'],['special','Special',special,'special'],['sustain','Sustain',sustain,'special']]
 .filter(x=>x[2]!=null&&asText(x[2]).trim()).map(([section,label,val,cls])=>{
   const resolved=v0496ResolveSectionText(section,val,id);
   return `<div class="power-text-section ${cls}"><b>${label}</b>${formatPowerRichText(resolved,id)}</div>`;
 }).join('');
};

function v0496ExpressionSummary(id){
 const ex=v0496PowerExpressionList(id);if(!ex.length)return '';
 return `<details class="power-progression"><summary>Applied Rank Effects</summary>${ex.map(x=>`<div class="rank-effect-row"><b>${v0496Esc(x.tier||'Iron')} ${x.rank}${x.name?` — ${v0496Esc(x.name)}`:''}</b>${x.effect?`<span>${formatPowerRichText(x.effect,id)}</span>`:''}</div>`).join('')}</details>`;
}
const resolvedPowerCardV0496Base=resolvedPowerCard;
resolvedPowerCard=function(id,combat=false){
 let html=resolvedPowerCardV0496Base(id,combat);
 const marker='</article>';
 if(html.includes(marker))html=html.replace(marker,`${v0496ExpressionSummary(id)}${marker}`);
 return html;
};

/* Resolve weapon dice without multiplying fixed modifiers. */
function resolveWeaponDiceText(text,dice){
 const match=String(dice||'').match(/^(\d+)d(\d+)$/i);
 if(!match)return String(text||'');
 return String(text||'').replace(/(?:\b(\d+)|(?<!\w))\[W\]/gi,(_,count)=>`${Number(count||1)*Number(match[1])}d${match[2]}`);
}
function powerWeaponProfiles(){
 const inventory=window.confluenceEquipmentDerived?.weaponProfiles?.();
 const equipped=Array.isArray(inventory)?inventory.filter(p=>!p.equippedSlot||p.equippedSlot==='main_hand'):(state.equipment||[]).filter(i=>i.equipped&&!i.destroyed&&def(i.definitionId)?.kind==='weapon').map(i=>({name:def(i.definitionId).name,dice:def(i.definitionId).damage}));
 const intrinsic=typeof naturalAttacks==='function'?naturalAttacks().map(i=>({name:i.weaponDefinition.name,dice:i.weaponDefinition.damage})):[];
 // Preserve equipped weapon previews; intrinsic attacks are fallback options when no weapon is equipped.
 if(equipped.length)return equipped.slice(0,1);
 const unarmed=typeof def==='function'?def('weapon:unarmed'):null;
 return [...intrinsic,...(unarmed?.damage?[{name:unarmed.name,dice:unarmed.damage}]:[])];
}
function resolvePowerWeaponText(text){
 if(!/(?:\b\d+|(?<!\w))\[W\]/i.test(String(text||'')))return text;
 const profiles=powerWeaponProfiles();
 if(!profiles.length)return String(text)+' (Equip a weapon to resolve [W].)';
 const resolveProfile=p=>{
  if(!/^\d+d\d+$/i.test(String(p.dice||'')))return String(text)+' (Weapon damage profile unavailable.)';
  let result=resolveWeaponDiceText(text,p.dice);
  const derived=window.confluenceEquipmentDerived;
  const bonus=p.inventoryId?Number(derived?.powerWeaponDamageBonus?.(p.inventoryId)??derived?.resolve?.('weapon.damage',p.inventoryId)?.total)||0:0;
  if(bonus){
   const engine=window.ConfluencePowerProgression;
   if(engine){const holder={text:{hit:result}};engine.apply(holder,{operation:'add_damage_modifier',section:'hit',value:String(bonus)});result=holder.text.hit.replace(/\+\s*-\s*(\d+)/g,'- $1');}
   else result=result.replace(/((?:\d+d\d+)[^.;\n]*?)(\s+damage\b)/i,(_,formula,suffix)=>formula+(bonus>0?' + ':' - ')+Math.abs(bonus)+suffix);
  }
  return result;
 };
 if(profiles.length===1)return resolveProfile(profiles[0]);
 return profiles.map(p=>p.name+': '+resolveProfile(p)).join('\n');
}
const v0496SectionBeforeWeapon=v0496ResolveSectionText;
v0496ResolveSectionText=function(section,value,id){
 const text=v0496SectionBeforeWeapon(section,value,id);
 return ['hit','miss','effect'].includes(section)?resolvePowerWeaponText(text):text;
};

/* Conditional operations are previews, never applied to the base model. */
function powerConditionalPreviews(id){
 const model=resolvedPowerModel(id);if(!model)return [];
 const out=[];
 for(const ex of v0496PowerExpressionList(id)){
  for(const op of ex.operations||[]){
   const requirement=op.requirement||op.condition;
   if(!requirement||op.trigger)continue;
   const alternative=clone(model);
   applyExpressionOperation(alternative,op);
   const before=String(model.text?.hit??model.hit_text??''),after=String(alternative.text?.hit??alternative.hit_text??'');
   if(after&&after!==before)out.push({requirement:typeof requirement==='string'?requirement:JSON.stringify(requirement),text:v0496ResolveSectionText('hit',after,id)});
  }
 }
 return out;
}
const v0496PowerSectionsBeforeConditional=powerSections;
powerSections=function(p,id){
 const base=v0496PowerSectionsBeforeConditional(p,id);
 const alternatives=powerConditionalPreviews(id);
 return base+alternatives.map(x=>`<div class="power-text-section"><b>Requirement — ${v0496Esc(x.requirement)}</b>${formatPowerRichText(x.text,id)}</div>`).join('');
};
