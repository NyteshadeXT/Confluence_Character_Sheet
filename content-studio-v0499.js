
/* v0.4.9.9 — Friendly Power Rank Progression Builder */
const POWER_RANKS=[3,6,9];
const POWER_TIERS=['Iron','Bronze','Silver','Gold'];
const powerRanksForTier=t=>t==='Iron'?POWER_RANKS:[0,...POWER_RANKS];
const POWER_EFFECT_TYPES=[
 ['replace_damage_dice','Replace Damage Dice'],
 ['replace_damage_formula','Replace Damage Formula'],
 ['add_damage_modifier','Add Damage Modifier'],
 ['add_attack_bonus','Add Attack Bonus'],
 ['change_damage_type','Change Damage Type'],
 ['change_range','Change Range'],
 ['change_target','Change Target / Target Count'],
 ['append_hit','Add Hit Effect'],
 ['replace_hit','Replace Hit Text'],
 ['append_miss','Add Miss Effect'],
 ['append_effect','Add Effect / Rider'],
 ['change_cost','Change Resource Cost'],
 ['custom_text','Custom Player-Facing Rank Effect']
];
function v0499Esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function v0499Json(){try{return JSON.parse(powerDefinitionJson.value||'{}')}catch{return {}}}
function v0499Expressions(tier='Iron'){
 const d=v0499Json(),arr=Array.isArray(d.rank_expressions?.[tier])?d.rank_expressions[tier]:[];
 return powerRanksForTier(tier).map(rank=>{
  const e=arr.find(x=>Number(x.rank)===rank)||{};
  return {rank,name:e.name||'',effect:e.effect||e.description||'',operations:Array.isArray(e.operations)?e.operations:[]};
 });
}
function v0499OperationValue(op={}){
 if(op.ui_value!=null)return String(op.ui_value);
 if(op.operation==='replace_text_once')return [op.section||op.target_section||'hit',op.find??'',op.replace??''].join(' | ');
 if(op.operation==='modify_named_effect')return [op.effect_name,op.find??'',op.replace??''].join(' | ');
 if(op.operation==='enhance_named_effect')return [op.effect_name,op.value??''].join(' | ');
 if(op.operation==='append_text'&&typeof op.trigger==='string'&&op.trigger)return [op.section||'effect',op.trigger,op.value??op.text??''].join(' | ');
 return String(op.value??op.replace??op.amount??'');
}
function v0499EffectRow(rank,op={},index=0){
 const type=op.ui_type||v0499InferType(op);
 const val=v0499OperationValue(op);
 return `<div class="rank-operation" data-rank="${rank}" data-op="${index}">
   <select class="rank-effect-type">${POWER_EFFECT_TYPES.map(([v,l])=>`<option value="${v}" ${v===type?'selected':''}>${l}</option>`).join('')}</select>
   <input class="rank-effect-value" value="${v0499Esc(val)}" placeholder="${v0499Placeholder(type)}">
   <input class="rank-effect-requirement" value="${v0499Esc(typeof op.requirement==='string'?op.requirement:'')}" placeholder="Optional requirement (e.g. Bloodied)">
   <button type="button" class="danger-lite remove-rank-effect">Remove</button>
  </div>`;
}
function v0499InferType(op){
 if(op.ui_type)return op.ui_type;
 if(op.operation==='add_damage_modifier')return'add_damage_modifier';
 if(op.operation==='replace_text'&&op.section==='hit'&&/^\d+d\d+$/i.test(String(op.replace||'')))return'replace_damage_dice';
 if(op.operation==='replace_text'&&op.section==='hit')return'replace_hit';
 if(op.operation==='append_text'&&op.section==='hit')return'append_hit';
 if(op.operation==='append_text'&&op.section==='miss')return'append_miss';
 if(op.operation==='append_text'&&op.section==='effect')return'append_effect';
 if(op.operation==='modify'&&op.target==='power_attack')return'add_attack_bonus';
 return'custom_text';
}
function v0499Placeholder(t){
 return ({
  replace_damage_dice:'e.g. 1d8',replace_damage_formula:'e.g. 2d6 + Essence ability modifier',
  add_damage_modifier:'e.g. Constitution modifier',add_attack_bonus:'e.g. 1',change_damage_type:'e.g. psychic',change_range:'e.g. Ranged 10',
  change_target:'e.g. Two creatures',append_hit:'Additional Hit effect text',
  replace_hit:'Complete replacement Hit text',append_miss:'Miss effect text',
  append_effect:'Additional effect / rider',change_cost:'e.g. Mana 2',
  custom_text:'Describe the Rank enhancement'
 })[t]||'Value';
}
function renderPowerRankProgression(){
 const host=document.getElementById('powerRankProgression');if(!host)return;
 host.innerHTML=POWER_TIERS.map(tier=>`<details ${tier==='Iron'?'open':''}><summary>${tier} Progression</summary>${v0499Expressions(tier).map(e=>`<article class="rank-builder-card" data-tier="${tier}" data-rank="${e.rank}">
  <div class="rank-builder-head"><b>${e.rank===0?"Rank 0 — Tier Expression":`Rank ${e.rank}`}</b><span>${e.operations.length?'Configured':'Not Defined'}</span></div>
  <div class="rank-builder-grid">
   <label>Name<input class="rank-name" value="${v0499Esc(e.name)}" placeholder="Rank ${e.rank} enhancement"></label>
   <label class="wide">Description<textarea class="rank-description" rows="2" placeholder="Player-facing explanation">${v0499Esc(e.effect)}</textarea></label>
  </div>
  <div class="rank-effects">${e.operations.map((op,i)=>v0499EffectRow(e.rank,op,i)).join('')}</div>
  <button type="button" class="add-rank-effect" data-rank="${e.rank}">+ Add Mechanical Effect</button>
 </article>`).join('')}</details>`).join('');
 for(const card of host.querySelectorAll('.rank-builder-card')){
  const entry=v0499Expressions(card.dataset.tier).find(e=>e.rank===Number(card.dataset.rank));
  for(const row of card.querySelectorAll('.rank-operation'))row.originalOperation=entry?.operations?.[Number(row.dataset.op)];
 }
}
function v0499BuildOperation(type,value,base){
 const op={...(base||{}),ui_type:type,ui_value:value};
 delete op.find;delete op.replace;delete op.amount;delete op.target;delete op.section;delete op.value;
 switch(type){
  case'replace_damage_dice':return{...op,operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_DICE__',replace:value};
  case'replace_damage_formula':return{...op,operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_FORMULA__',replace:value};
  case'add_damage_modifier':return{...op,operation:'add_damage_modifier',section:'hit',value};
  case'add_attack_bonus':return{...op,operation:'modify',target:'power_attack',amount:Number(value)||0};
  case'change_damage_type':return{...op,operation:'replace',target:'damage_type',value};
  case'change_range':return{...op,operation:'replace_text',section:'attack',find:'__CURRENT_RANGE__',replace:value};
  case'change_target':return{...op,operation:'replace',target:'target',value};
  case'append_hit':return{...op,operation:'append_text',section:'hit',value};
  case'replace_hit':return{...op,operation:'replace_text',section:'hit',value};
  case'append_miss':return{...op,operation:'append_text',section:'miss',value};
  case'append_effect':return{...op,operation:'append_text',section:'effect',value};
  case'change_cost':return{...op,operation:'replace',target:'resource_cost',value};
  default:return{...op,operation:'append_text',section:'effect',value};
 }
}
function syncPowerRankBuilderToJson(){
 const d=parseJsonField(powerDefinitionJson,'Power Definition JSON','object');
 d.rank_expressions={...(d.rank_expressions||{})};
 for(const tier of POWER_TIERS){
  const existing=Array.isArray(d.rank_expressions[tier])?d.rank_expressions[tier]:[];
  const cards=[...document.querySelectorAll('#powerRankProgression .rank-builder-card')].filter(c=>c.dataset.tier===tier);
  if(!cards.length)continue;
  const built=cards.map(card=>{
   const rank=Number(card.dataset.rank),name=card.querySelector('.rank-name').value.trim(),effect=card.querySelector('.rank-description').value.trim();
   const prior=existing.find(x=>Number(x.rank)===rank)||{};
   const operations=[...card.querySelectorAll('.rank-operation')].map(row=>{
    const type=row.querySelector('.rank-effect-type').value,value=row.querySelector('.rank-effect-value').value.trim();
    const base=row.originalOperation;
    const requirement=row.querySelector('.rank-effect-requirement').value.trim();
    const unchanged=base&&type===(base.ui_type||v0499InferType(base))&&value===v0499OperationValue(base).trim();
    const operation=unchanged?{...base}:value?v0499BuildOperation(type,value):null;
    if(operation){
      if(requirement)operation.requirement=requirement;
      else if(typeof operation.requirement==='string')delete operation.requirement;
    }
    return operation;
   }).filter(Boolean);
   return(name||effect||operations.length)?{...prior,rank,name,effect,operations}:null;
  }).filter(Boolean);
  d.rank_expressions[tier]=[...existing.filter(x=>!powerRanksForTier(tier).includes(Number(x.rank))),...built].sort((a,b)=>Number(a.rank)-Number(b.rank));
 }
 powerDefinitionJson.value=pretty(d);
}
document.addEventListener('click',e=>{
 if(e.target.matches('.add-rank-effect')){
  const card=e.target.closest('.rank-builder-card'),box=card.querySelector('.rank-effects');
  box.insertAdjacentHTML('beforeend',v0499EffectRow(Number(card.dataset.rank),{},Date.now()));
  syncPowerRankBuilderToJson();
 }
 if(e.target.matches('.remove-rank-effect')){e.target.closest('.rank-operation').remove();syncPowerRankBuilderToJson()}
});
document.addEventListener('input',e=>{
 if(e.target.closest?.('#powerRankProgression'))syncPowerRankBuilderToJson();
});
document.addEventListener('change',e=>{
 if(e.target.matches('.rank-effect-type')){
  e.target.closest('.rank-operation').querySelector('.rank-effect-value').placeholder=v0499Placeholder(e.target.value);
  syncPowerRankBuilderToJson();
 }
});
const v0499LoadPower=loadPower;
loadPower=function(id){v0499LoadPower(id);renderPowerRankProgression()};
const v0499NewPower=newPowerEditor;
newPowerEditor=function(){v0499NewPower();renderPowerRankProgression()};
const v0499SavePower=savePowerRecord;
savePowerRecord=async function(){syncPowerRankBuilderToJson();return v0499SavePower()};

/* Explicit base costs: absent retains legacy defaults; [] means free. */
const costHost=document.createElement('section');
costHost.className='subpanel';
costHost.innerHTML='<div class="eyebrow">RESOURCE COST</div><label><input type="checkbox" id="explicitPowerCosts"> Define explicit costs (unchecked uses legacy defaults)</label><div id="powerCostRows"></div><button type="button" id="addPowerCost">+ Add Resource Cost</button>';
document.getElementById('powerRankProgression').before(costHost);
const explicitCosts=costHost.querySelector('#explicitPowerCosts'),costRows=costHost.querySelector('#powerCostRows'),addCost=costHost.querySelector('#addPowerCost');
const costTypes=['stamina','mana','surges','either_mana_stamina'];
let originalCosts=[];
function addPowerCostRow(c={}){
 const row=document.createElement('div');row.className='rank-operation';
 const select=document.createElement('select');
 const raw=String(c.resource||'stamina').toLowerCase().replaceAll(' ','_');
 const resource=({mana_or_stamina:'either_mana_stamina',stamina_or_mana:'either_mana_stamina',healing_surge:'surges'})[raw]||raw;
 for(const k of [...new Set([...costTypes,resource])])select.add(new Option(({surges:'Healing Surge',either_mana_stamina:'Mana or Stamina'})[k]||k,k));
 select.value=resource;
 const amount=document.createElement('input');amount.type='number';amount.min='1';amount.step='1';amount.value=c.amount??1;amount.setAttribute('aria-label','Resource amount');
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>row.remove();
 row.append(select,amount,remove);row.originalCost=c;row.originalResource=resource;costRows.append(row);
}
function togglePowerCosts(){costRows.hidden=!explicitCosts.checked;addCost.disabled=!explicitCosts.checked}
function readPowerCosts(){
 const d=v0499Json();originalCosts=Array.isArray(d.costs)?d.costs:[];
 explicitCosts.checked=Array.isArray(d.costs);costRows.replaceChildren();
 originalCosts.filter(c=>c.consumed!==false).forEach(addPowerCostRow);togglePowerCosts();
}
function syncPowerCosts(){
 const d=parseJsonField(powerDefinitionJson,'Power Definition JSON','object');
 if(!explicitCosts.checked){delete d.costs;}else{
  d.costs=[...originalCosts.filter(c=>c.consumed===false),...[...costRows.children].map(row=>{
   const resource=row.querySelector('select').value,amount=Number(row.querySelector('input').value);
   if(!Number.isSafeInteger(amount)||amount<1)throw new Error('Resource costs must be positive whole numbers.');
   return {...row.originalCost,resource:resource===row.originalResource?(row.originalCost.resource||resource):resource,amount};
  })];
 }
 powerDefinitionJson.value=pretty(d);
}
explicitCosts.onchange=togglePowerCosts;addCost.onclick=()=>addPowerCostRow();
const costLoadPower=loadPower;loadPower=function(id){costLoadPower(id);readPowerCosts()};
const costNewPower=newPowerEditor;newPowerEditor=function(){costNewPower();readPowerCosts()};
const costSavePower=savePowerRecord;savePowerRecord=async function(){syncPowerCosts();return costSavePower()};
readPowerCosts();
