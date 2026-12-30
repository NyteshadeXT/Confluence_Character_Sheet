/* GM rank-effect authoring, validation, and unsaved resolved preview. */
(function(){
'use strict';
const engine=window.ConfluencePowerProgression, esc=v0499Esc;
const help={
 replace_damage_dice:['Replace the first dice expression in Hit, leaving other modifiers intact.','2d8 or 3[W]'],
 replace_damage_formula:['Replace the first dice formula in Hit, preserving its damage type and surrounding rule.','2d6 + your Essence ability modifier'],
 add_damage_modifier:['Add to the first Hit damage formula.','Constitution modifier'],
 add_attack_bonus:['Add a whole-number modifier to this Power’s attack total. Conditional bonuses are table-adjudicated.','2'],
 change_damage_type:['Change supported damage formula types in Hit, Miss and Effect.','psychic'],
 modify_text_value:['Replace one exact occurrence in a selected section. Case and punctuation matter.','Hit | 3 squares | 5 squares'],
 change_range:['Change the displayed attack type / range.','Ranged 15'],
 change_target:['Replace the target description.','Two creatures'],
 append_hit:['Append an additional Hit rule.','The target is also weakened until the end of your next turn.'],
 modify_existing_effect:['Find an explicitly named effect, then replace text within that effect only. Use **Expose:** or Expose: as the heading.','Expose | +2 | +3'],
 enhance_existing_effect:['Append a rule within an explicitly named effect.','Expose | The target also cannot shift.'],
 replace_hit:['Replace the complete Hit section.','The target is stunned (save ends).'],
 append_miss:['Append a Miss rule.','The target is slowed until the end of your next turn.'],
 append_effect:['Append an Effect rule that does not depend on a hit.','You may shift 1 square.'],
 append_special:['Append a Special rule.','You may use this Power once per round.'],
 append_sustain:['Append a Sustain rule.','Minor Action: The zone persists until the end of your next turn.'],
 triggered_effect:['Show an additional rule when the specified trigger occurs; resolve it at the table.','Effect | A creature enters the zone | It takes 2 psychic damage.'],
 change_cost:['Set a named resource cost, adjust it with + or -, or clear all consumed costs.','Mana 2; Mana +1; Stamina -1; Free'],
 custom_text:['Show a player-facing rule in Effect when no other mechanical operation fits.','Choose one: shift 2 squares or gain 3 temporary HP.']
};
POWER_EFFECT_TYPES.splice(POWER_EFFECT_TYPES.findIndex(x=>x[0]==='change_cost'),0,['append_special','Add Special Effect'],['append_sustain','Add Sustain Effect'],['triggered_effect','Add Triggered Effect']);
const build=v0499BuildOperation;
v0499BuildOperation=function(type,value,base){
 if(type==='append_special'||type==='append_sustain')return {ui_type:type,ui_value:value,operation:'append_text',section:type==='append_special'?'special':'sustain',value};
 if(type==='triggered_effect'){
  const [section,trigger,...rest]=String(value).split('|').map(x=>x.trim());
  return {ui_type:type,ui_value:value,operation:'append_text',section:section.toLowerCase(),trigger,value:rest.join('|').trim()};
 }
 return build(type,value,base);
};
const infer=v0499InferType;
v0499InferType=function(op){
 if(op.ui_type)return op.ui_type;
 if(op.operation==='modify_named_effect')return 'modify_existing_effect';
 if(op.operation==='enhance_named_effect')return 'enhance_existing_effect';
 if(op.operation==='append_text'&&op.trigger&&typeof op.trigger==='string')return 'triggered_effect';
 if(op.operation==='append_text'&&['special','sustain'].includes(op.section))return 'append_'+op.section;
 if(op.operation==='replace'&&op.target==='target')return 'change_target';
 if(op.operation==='replace'&&op.target==='damage_type')return 'change_damage_type';
 if(op.operation==='replace'&&op.target==='resource_cost')return 'change_cost';
 if(op.find==='__CURRENT_RANGE__'||op.target==='range')return 'change_range';
 if(op.find==='__CURRENT_DAMAGE_FORMULA__')return 'replace_damage_formula';
 if(op.find==='__CURRENT_DAMAGE_DICE__')return 'replace_damage_dice';
 return infer(op);
};
const placeholder=v0499Placeholder;
v0499Placeholder=function(type){return help[type]?.[1]||placeholder(type);};
function validate(type,value){
 if(type==='triggered_effect'){
  const [section,trigger,...rule]=value.split('|').map(s=>s.trim());
  return engine.SECTIONS.includes(section?.toLowerCase())&&trigger&&rule.join('|').trim()?'':'Choose a section and enter the trigger and the rule.';
 }
 return engine.validate(type,value);
}
function valueOf(row){return row.querySelector('.rank-effect-value').value.trim();}
function originalValue(op){return v0499OperationValue(op||{}).trim();}
function changed(row){
 const op=row.originalOperation, type=row.querySelector('.rank-effect-type').value,req=row.querySelector('.rank-effect-requirement').value.trim();
 return !op||type!==(op.ui_type||v0499InferType(op))||valueOf(row)!==originalValue(op)||req!==(typeof op.requirement==='string'?op.requirement:'');
}
const structured={
 modify_text_value:[['Section','section'],['Exact text to find','text'],['Replacement (may be empty)','text']],
 modify_existing_effect:[['Effect name','text'],['Exact text to find','text'],['Replacement (may be empty)','text']],
 enhance_existing_effect:[['Effect name','text'],['Additional rule','text']],
 triggered_effect:[['Section','section'],['Trigger','text'],['Additional rule','text']]
};
function enhanceRow(row,reset=false){
 const type=row.querySelector('.rank-effect-type').value,value=row.querySelector('.rank-effect-value');
 row.querySelector('.rank-operation-help')?.remove();row.querySelector('.rank-structured')?.remove();
 if(reset)value.value='';
 value.hidden=false;value.style.display='';
 value.setAttribute('aria-label','Effect value');
 row.querySelector('.rank-effect-type').setAttribute('aria-label','Mechanical effect type');
 row.querySelector('.rank-effect-requirement').setAttribute('aria-label','Optional requirement');
 if(structured[type]){
  const parts=value.value.split('|').map(x=>x.trim()),group=document.createElement('div');
  group.className='rank-structured';value.hidden=true;value.style.display='none';
  structured[type].forEach(([label,kind],i)=>{
   const wrap=document.createElement('label');wrap.textContent=label;
   const input=document.createElement(kind==='section'?'select':'input');input.className='rank-structured-value';
   if(kind==='section')for(const s of engine.SECTIONS)input.add(new Option(s[0].toUpperCase()+s.slice(1),s));
   input.value=kind==='section'?(parts[i]?.toLowerCase()||'hit'):(parts[i]||'');
   if(kind==='section'&&!input.value)input.value='hit';
   wrap.append(input);group.append(wrap);
  });
  value.after(group);
 }
 const info=document.createElement('div');info.className='rank-operation-help field-help';
 info.textContent=(help[type]?.[0]||'')+' Example: '+(help[type]?.[1]||'');
 row.append(info);
}
function enhanceRows(){for(const row of document.querySelectorAll('#powerRankProgression .rank-operation'))enhanceRow(row);}
const originalRender=renderPowerRankProgression;
renderPowerRankProgression=function(){originalRender();enhanceRows();};
const rankHost=document.getElementById('powerRankProgression');
rankHost.addEventListener('input',e=>{
 if(!e.target.matches('.rank-structured-value'))return;
 const row=e.target.closest('.rank-operation');
 row.querySelector('.rank-effect-value').value=[...row.querySelectorAll('.rank-structured-value')].map(x=>x.value.trim()).join(' | ');
},true);
rankHost.addEventListener('change',e=>{
 if(e.target.matches('.rank-effect-type'))enhanceRow(e.target.closest('.rank-operation'),true);
 if(e.target.matches('.rank-structured-value')){
  const row=e.target.closest('.rank-operation');
  row.querySelector('.rank-effect-value').value=[...row.querySelectorAll('.rank-structured-value')].map(x=>x.value.trim()).join(' | ');
  syncPowerRankBuilderToJson();
 }
},true);
document.addEventListener('click',e=>{
 if(e.target.matches('.add-rank-effect')){
  const rows=e.target.closest('.rank-builder-card').querySelectorAll('.rank-operation');
  if(rows.length)enhanceRow(rows[rows.length-1]);
 }
});
const preview=document.createElement('section');preview.className='subpanel power-resolved-preview';
preview.innerHTML=`<h3>Resolved Power Preview</h3><p class="muted">Preview unsaved edits at any tier and rank. Conditional additions appear alongside the rule they supplement; conditional changes are not automatically applied.</p>
<div class="form-grid preview-settings">
<label>Tier<select id="previewPowerTier">${engine.TIERS.map(t=>'<option>'+t+'</option>').join('')}</select></label>
<label>Rank<select id="previewPowerRank"></select></label>
<label>Test weapon dice<input id="previewWeaponDice" value="1d8" placeholder="1d8"></label>
<label>Test Essence / chosen ability modifier<input id="previewAbilityMod" type="number" step="1" value="3"></label>
</div>
<details><summary>Other test ability modifiers</summary><div class="form-grid preview-settings">${['Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma'].map(a=>'<label>'+a+'<input class="preview-other-ability" data-ability="'+a+'" type="number" step="1" value="3"></label>').join('')}</div></details>
<div id="previewPowerOutput" aria-live="polite"></div>`;
rankHost.closest('.power-rank-builder').after(preview);
const tier=preview.querySelector('#previewPowerTier'),rank=preview.querySelector('#previewPowerRank'),output=preview.querySelector('#previewPowerOutput');
function setRanks(){const old=rank.value===''?1:Number(rank.value);rank.innerHTML=Array.from({length:tier.value==='Iron'?9:10},(_,i)=>i+(tier.value==='Iron'?1:0)).map(i=>'<option>'+i+'</option>').join('');rank.value=String(old);}
setRanks();
function snapshot(){
 const original=powerDefinitionJson.value;
 try{
  syncPowerJsonHeader();syncBasePower();v04100SyncAttackConfig();syncPowerCosts();syncPowerRankBuilderToJson();
  return parseJsonField(powerDefinitionJson,'Power Definition JSON','object');
 }finally{powerDefinitionJson.value=original;}
}
function sampleText(v){
 let s=String(v??'');const weapon=preview.querySelector('#previewWeaponDice').value.trim().match(/^(\d+)d(\d+)$/i);
 if(weapon)s=s.replace(/(\d*)\[W\]/gi,(_,n)=>Number(n||1)*Number(weapon[1])+'d'+weapon[2]);
 const mod=Number(preview.querySelector('#previewAbilityMod').value)||0;
 const modifiers=[['(?:your )?(?:Essence|chosen) ability modifier',mod],...[...preview.querySelectorAll('.preview-other-ability')].map(x=>['(?:your )?'+x.dataset.ability+' modifier',Number(x.value)||0])];
 for(const [pattern,n] of modifiers){
  s=s.replace(new RegExp('\\+\\s*'+pattern,'gi'),n>=0?'+ '+n:'- '+Math.abs(n)).replace(new RegExp('-\\s*'+pattern,'gi'),n>=0?'- '+n:'+ '+Math.abs(n)).replace(new RegExp(pattern,'gi'),String(n));
 }
 return s;
}
const labels={attack:'Attack',hit:'Hit',miss:'Miss',effect:'Effect',special:'Special',sustain:'Sustain',range:'Range',target:'Target',cost:'Resource Cost',attack_bonus:'Attack Bonus'};
const line=(label,text)=>text?'<div class="preview-rule"><b>'+esc(label)+'</b><div>'+esc(text).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>')+'</div></div>':'';
function conditionalLines(r,section){return r.alternatives.flatMap(a=>a.changes.filter(c=>section?c.section===section:!engine.SECTIONS.includes(c.section)).map(c=>'<div class="preview-conditional"><b>Requirement / Trigger — '+esc(a.requirement)+'</b>'+line(engine.conditionalLabel(c,labels[c.section]),sampleText(c.text))+(c.replaces?line('Replaces only',sampleText(c.replaces)):'')+'</div>')).join('');}
function formatStructured(v){
 if(v==null)return '';
 if(Array.isArray(v))return v.map(formatStructured).filter(Boolean).join('; ');
 if(typeof v!=='object')return String(v);
 if(v.type==='damage')return (v.amount||'')+(v.damage_type?' '+v.damage_type:'')+' damage';
 if(v.type==='weapon_damage')return (v.weapon_damage?.weapon_multiplier||'')+'[W]'+(v.weapon_damage?.ability_modifier?' + '+v.weapon_damage.ability_modifier:'');
 if(v.type==='half_damage')return 'Half damage'+(v.text?': '+v.text:'');
 if(v.type==='condition'||v.type==='condition_escalation')return (v.condition_name||'')+(v.duration?.type?' ('+v.duration.type.replaceAll('_',' ')+')':'');
 return v.text||engine.defaultText(v);
}
function diagnosticText(d){return d.tier+' '+d.rank+', effect '+(d.index+1)+': '+d.message+(d.requirement?' ('+d.requirement+')':'');}
function draw(){
 try{
  const d=snapshot(),r=engine.resolve(d,tier.value,Number(rank.value),{format:formatStructured}),p=r.model;
  const warnings=r.diagnostics.map(diagnosticText);
  for(const row of rankHost.querySelectorAll('.rank-operation')){
   if(!changed(row))continue;
   const msg=validate(row.querySelector('.rank-effect-type').value,valueOf(row));
   if(msg){const card=row.closest('.rank-builder-card');warnings.push(card.dataset.tier+' '+card.dataset.rank+': '+msg);}
  }
  output.innerHTML='<div class="preview-power-card"><h4>'+esc(powerName.value||'Untitled Power')+' · '+esc(tier.value)+' '+esc(rank.value)+'</h4>'+
   line('Action',p.activation?.action_type||p.action_type)+line('Range',engine.range(p))+line('Target',engine.target(p))+line('Resource Cost',engine.costLabel(p))+
   (engine.section(p,'attack',formatStructured)?line('Test attack contribution',String(Math.ceil(Math.max(1,Number(rank.value))/2)+(Number(preview.querySelector('#previewAbilityMod').value)||0)+(p.rank_attack_bonus||0)+engine.baseAttackBonus(p))+' (Power rank mastery + test ability + base attack bonus + rank effects; excludes character rank, equipment, and other character modifiers)'):'')+
   (engine.section(p,'attack',formatStructured)&&engine.baseAttackBonus(p)?line('Base attack bonus',(engine.baseAttackBonus(p)>0?'+':'')+engine.baseAttackBonus(p)):'')+
   (p.rank_attack_bonus?line('Rank attack adjustment',(p.rank_attack_bonus>0?'+':'')+p.rank_attack_bonus+' (in addition to character attack math)'):'')+
   engine.SECTIONS.map(s=>line(labels[s],sampleText(engine.section(p,s,formatStructured)))+conditionalLines(r,s)).join('')+
   conditionalLines(r,null)+
   '</div>'+ (r.list.length?'<details><summary>Applied rank and tier expressions ('+r.list.length+')</summary>'+r.list.map(x=>line(x.tier+' '+x.rank+(x.name?' — '+x.name:''),x.effect||x.description||'Mechanical effects')).join('')+'</details>':'')+
   (warnings.length?'<div class="status bad" role="status"><b>Check rank effects</b><ul>'+[...new Set(warnings)].map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul></div>':'');
 }catch(e){output.textContent='Preview unavailable: '+(e.message||String(e));}
}
let frame=0;function refresh(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);}
preview.addEventListener('input',refresh);preview.addEventListener('change',e=>{if(e.target===tier)setRanks();refresh();});
document.addEventListener('input',e=>{if(e.target.closest('#powerRankProgression')||e.target.closest('.power-rank-builder')||e.target.id?.startsWith('basePower_')||['powerName','powerDefinitionJson','powerSlot','powerFrequency','powerDefense','powerAlternateAbility','powerBaseAttackBonus'].includes(e.target.id))refresh();});
document.addEventListener('change',e=>{if(e.target.closest('.power-rank-builder')||e.target.id?.startsWith('basePower_')||['powerSlot','powerFrequency','powerDefense','powerAlternateAbility','powerBaseAttackBonus'].includes(e.target.id))refresh();});
document.addEventListener('click',e=>{if(e.target.closest('.power-rank-builder'))refresh();});
const beforeLoad=loadPower;loadPower=function(id){beforeLoad(id);refresh();};
const beforeNew=newPowerEditor;newPowerEditor=function(){beforeNew();refresh();};
newPower.onclick=()=>newPowerEditor();
const beforeSave=savePowerRecord;
savePowerRecord=async function(){
 const changedKeys=new Set();
 for(const card of rankHost.querySelectorAll('.rank-builder-card')){
  const rows=[...card.querySelectorAll('.rank-operation')];
  for(const [i,row] of rows.entries()){
   if(!changed(row))continue;
   const msg=validate(row.querySelector('.rank-effect-type').value,valueOf(row));
   if(msg){row.closest('details').open=true;throw new Error(card.dataset.tier+' '+card.dataset.rank+', effect '+(i+1)+': '+msg);}
   changedKeys.add(card.dataset.tier+'|'+card.dataset.rank+'|'+i);
  }
 }
 const d=snapshot();
 // Validate new or edited replacements at their own milestone. Later edits may intentionally supersede them.
 for(const t of engine.TIERS)for(const n of t==='Iron'?[3,6,9]:[0,3,6,9]){
  const result=engine.resolve(d,t,n,{format:formatStructured});
  const failure=result.diagnostics.find(x=>x.tier===t&&x.rank===n&&changedKeys.has(x.tier+'|'+x.rank+'|'+x.index));
  if(failure)throw new Error(diagnosticText(failure));
 }
 return beforeSave();
};
window.confluencePowerSandboxSource=()=>{
 const draft=snapshot(),saved=powerRows.find(x=>x.id===editingPowerId);
 return {draft,saved:saved?structuredClone(saved.definition):null,essences:essenceRows.filter(e=>(draft.eligible_essences||[]).includes(e.name)).map(e=>({...structuredClone(e.definition||{}),name:e.name,associated_ability:e.definition?.associated_ability||e.associated_ability}))};
};
enhanceRows();refresh();
})();
