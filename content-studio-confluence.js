/* Confluence Essence Library — GM-only editor extension.
 * Loaded after the existing Essence progression/milestone editors.
 */
(function () {
 'use strict';
 const $=id=>document.getElementById(id);
 const v=x=>String(x??'').trim();
 const typeFilter=$('essenceTypeFilter'),typeSelect=$('essenceType'),rarity=$('essenceRarity'),forbidden=$('essenceForbidden');
 let patterns=[], patternsLoadedFor=null, errors=[];
 let patternDraft=[], dirtyPatterns=false;
 const pane=document.createElement('section');pane.id='confluenceEditorPanel';pane.className='subpanel';pane.innerHTML=`
 <div class="panel-head"><div><div class="eyebrow">CONFLUENCE ESSENCE · GM ONLY</div><h3>Formation and Resonance</h3></div></div>
 <label>Acquisition ability options (comma-separated)<input id="confluenceAbilityOptions" placeholder="Strength, Constitution"></label><label>Nature<input id="confluenceNature" placeholder="Authority / Control"></label>
 <label>Formation Criteria (description)<textarea id="confluenceFormation" rows="3" placeholder="Narrative conditions for this Confluence to form"></textarea></label>
 <label>Structured Criteria (JSON)<textarea id="confluenceRules" class="code-field" rows="4" spellcheck="false">[]</textarea><span class="field-help">Rules: {"mode":"any","essences":["Adept","Knowledge"]}, {"mode":"all","essences":["Death","Entropy"]}, or {"mode":"none","essences":["Pure"]}. Every top-level rule must pass. Use any_of or all_of with a nested rules array for alternative pathways. Rules use Standard Essence names or IDs.</span></label>
 <div class="panel-head"><div><h3>Contributing Essence Patterns</h3></div><button id="confluenceAddPattern" type="button">Add Pattern</button></div>
 <div id="confluencePatternList"></div>
 <p class="field-help">Exactly three different Standard Essences per pattern. Order does not matter. Matching another Confluence produces a warning, not an error.</p>
 <div class="form-grid"><label>Backlash Name<input id="confluenceBacklashName"></label><label>Backlash Trigger<input id="confluenceBacklashTrigger" placeholder="Use an Encounter power while Strained"></label></div>
 <label>Backlash Effect<textarea id="confluenceBacklashEffect" rows="3"></textarea></label>
 <label>Backlash Resonance Effect<textarea id="confluenceBacklashResonance" rows="2"></textarea></label>
 <div class="eyebrow">DUNGEON RESONANCE BIAS · GM ONLY</div>
 <div class="form-grid"><label>Initial Bias<input id="confluenceBiasInitial" placeholder="Neutral"></label><label>Escalation Bias<input id="confluenceBiasEscalation" placeholder="Escalating"></label></div>
 <label>Escalation Criteria<textarea id="confluenceBiasCriteria" rows="2"></textarea></label>
 <label>Dungeon Response<textarea id="confluenceBiasResponse" rows="3"></textarea></label>
 <label>Additional Lore<textarea id="confluenceBiasLore" rows="2"></textarea></label>
 <div class="panel-head"><h3>Library Validation</h3><button type="button" id="confluenceValidate">Validate Essence Library</button></div>
 <div id="confluenceValidation" role="status" aria-live="polite"></div>`;
 const main=$('essenceEditorTitle')?.closest('.editor-pane');
 if(!main)return;
 main.appendChild(pane);
 const fields={nature:'confluenceNature',formation_criteria:'confluenceFormation'};
 function display(){
  const confluence=typeSelect.value==='confluence';pane.classList.toggle('hidden',!confluence);
 }
 function groupKey(ids){return [...ids].sort().join('|')}
 function listPatterns(){return Array.isArray(patterns)?patterns:[]}
 function standardOptions(selected){
  return '<option value="">Select standard Essence</option>'+essenceRows.filter(x=>((x.definition||{}).essence_type||x.essence_type||'standard')==='standard').sort((a,b)=>a.name.localeCompare(b.name)).map(x=>'<option value="'+esc(x.id)+'"'+(selected===x.id?' selected':'')+'>'+esc(x.name)+(x.is_active?'':' (inactive)')+'</option>').join('');
 }
 function renderPatterns(){
  $('confluencePatternList').innerHTML=patternDraft.length?patternDraft.map((p,i)=>'<div class="repeatable-card" data-cp-row="'+i+'"><div class="form-grid three">'+[0,1,2].map(j=>'<label>Contributor '+(j+1)+'<select data-cp-slot="'+j+'">'+standardOptions(p.contributors[j])+'</select></label>').join('')+'</div><label class="checkline"><input type="checkbox" data-cp-ack '+(p.acknowledged_overlap?'checked':'')+'> Acknowledge cross-Confluence overlap</label><button type="button" class="danger compact" data-cp-remove="'+i+'">Remove Pattern</button></div>').join(''):'<div class="empty">No contributing patterns defined.</div>';
 }
 function capturePatterns(){
  $('confluencePatternList').querySelectorAll('[data-cp-row]').forEach(row=>{
   const i=Number(row.dataset.cpRow);
   patternDraft[i]={...patternDraft[i],contributors:[...row.querySelectorAll('[data-cp-slot]')].map(s=>s.value),acknowledged_overlap:row.querySelector('[data-cp-ack]').checked};
  });
 }
 function validRule(x,depth=0){
  if(!x||depth>8)return false;
  if(x.mode==='any_of'||x.mode==='all_of')return Array.isArray(x.rules)&&x.rules.length>0&&x.rules.every(r=>validRule(r,depth+1));
  return ['any','all','none'].includes(x.mode)&&Array.isArray(x.essences)&&x.essences.length>0&&x.essences.every(n=>typeof n==='string'&&v(n));
 }
 function matchesRule(rule,names){
  if(rule.mode==='any_of')return rule.rules.some(r=>matchesRule(r,names));
  if(rule.mode==='all_of')return rule.rules.every(r=>matchesRule(r,names));
  const req=rule.essences.map(n=>v(n).toLowerCase()),matches=req.filter(n=>names.includes(n));
  return rule.mode==='any'?matches.length>0:rule.mode==='all'?matches.length===req.length:matches.length===0;
 }
 function ruleLabel(r){return r.rules?r.mode+' ('+r.rules.map(ruleLabel).join('; ')+')':r.mode+' ('+r.essences.join(', ')+')'}
 function rules(){
  let r;try{r=JSON.parse($('confluenceRules').value||'[]')}catch(e){throw new Error('Structured Formation Criteria must be valid JSON: '+e.message)}
  if(!Array.isArray(r)||!r.every(x=>validRule(x)))throw new Error('Invalid formation criteria. Use any/all/none with Essence lists, or any_of/all_of with nested rules.');
  return r;
 }
 function validate(){
  capturePatterns();const issues=[],seen=new Set(),name=essenceName.value.trim(),id=editingEssenceId||slugify(essenceId.value||name),rs=rules();
  if(essenceRows.some(x=>x.id!==id&&v(x.name).toLowerCase()===name.toLowerCase()))issues.push({severity:'error',text:'Duplicate Essence name across Standard / Confluence: '+name});
  if(typeSelect.value==='confluence'){
   const others=(window.confluenceCatalogPatterns||[]).filter(p=>p.confluence_essence_id!==id);
   for(const [i,p] of patternDraft.entries()){
    const ids=p.contributors||[];
    if(ids.length!==3||ids.some(n=>!n)||new Set(ids).size!==3){issues.push({severity:'error',text:'Pattern '+(i+1)+' must contain three distinct Standard Essences.'});continue}
    if(ids.some(n=>!essenceRows.some(x=>x.id===n&&((x.definition||{}).essence_type||x.essence_type||'standard')==='standard')))issues.push({severity:'error',text:'Pattern '+(i+1)+' has a missing or non-Standard contributor.'});
    const key=groupKey(ids);
    if(seen.has(key))issues.push({severity:'error',text:'Duplicate pattern within this Confluence: '+ids.join(' + ')});
    seen.add(key);
    const overlaps=others.filter(x=>x.pattern_key===key);
    if(overlaps.length)issues.push({severity:'warning',text:'Pattern '+ids.join(' + ')+(p.acknowledged_overlap?' (acknowledged)':'')+' is also registered under '+overlaps.map(x=>essenceRows.find(e=>e.id===x.confluence_essence_id)?.name||x.confluence_essence_id).join(', ')});
    const names=ids.flatMap(n=>[n.toLowerCase(),essenceRows.find(e=>e.id===n)?.name.toLowerCase()||n.toLowerCase()]);
    for(const rule of rs){
     if(!matchesRule(rule,names))issues.push({severity:'warning',text:'Pattern '+ids.join(' + ')+' does not meet '+ruleLabel(rule)+'.'});
    }
    const inactive=ids.filter(n=>essenceRows.some(x=>x.id===n&&!x.is_active));
    if(inactive.length)issues.push({severity:'warning',text:'Pattern has inactive contributors: '+inactive.join(', ')});
    const banned=ids.filter(n=>essenceRows.some(x=>x.id===n&&((x.definition||{}).is_forbidden||x.is_forbidden)));
    if(banned.length)issues.push({severity:'warning',text:'Pattern has Forbidden contributors: '+banned.join(', ')});
   }
  }else if((window.confluenceCatalogPatterns||[]).some(x=>x.confluence_essence_id===id))issues.push({severity:'error',text:'Cannot make this Essence Standard while it owns Confluence patterns.'});
  const allPatterns=(window.confluenceCatalogPatterns||[]).filter(p=>p.confluence_essence_id!==id).concat(typeSelect.value==='confluence'?patternDraft.filter(p=>p.contributors.every(Boolean)).map(p=>({...p,confluence_essence_id:id,pattern_key:groupKey(p.contributors)})):[]);
  const label=e=>essenceRows.find(x=>x.id===e)?.name||e;
  for(const owner of essenceRows.filter(e=>e.id!==id&&(e.essence_type||e.definition?.essence_type)==='confluence')){
   const own=allPatterns.filter(p=>p.confluence_essence_id===owner.id);
   if(!own.length)issues.push({severity:'warning',text:owner.name+': no registered patterns.'});
   for(const p of own){const ids=p.contributors||[];
    if(ids.length!==3||new Set(ids).size!==3||ids.some(n=>!essenceRows.some(e=>e.id===n&&(e.essence_type||e.definition?.essence_type||'standard')==='standard')))issues.push({severity:'error',text:owner.name+': invalid contributor references.'});
    for(const n of ids){const e=essenceRows.find(x=>x.id===n);if(e&&!e.is_active)issues.push({severity:'warning',text:owner.name+': inactive contributor '+label(n)});if(e&&(e.is_forbidden||e.definition?.is_forbidden))issues.push({severity:'warning',text:owner.name+': Forbidden contributor '+label(n)});}
    const names=ids.flatMap(n=>[n.toLowerCase(),label(n).toLowerCase()]);
    for(const rule of owner.definition?.formation_rules||[]){if(!validRule(rule)||!matchesRule(rule,names))issues.push({severity:'warning',text:owner.name+': '+ids.map(label).join(' + ')+' violates '+(validRule(rule)?ruleLabel(rule):'invalid structured rule')});}
   }
  }
  const groups=new Map();for(const p of allPatterns){const key=p.pattern_key||groupKey(p.contributors);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(p);}
  for(const [key,ps] of groups)if(new Set(ps.map(p=>p.confluence_essence_id)).size>1)issues.push({severity:'warning',text:'Library overlap: '+key.split('|').map(label).join(' + ')+' → '+ps.map(p=>label(p.confluence_essence_id)).join(', ')});
  const dupNames=new Map();for(const e of essenceRows){const k=v(e.name).toLowerCase();if(dupNames.has(k))issues.push({severity:'error',text:'Library duplicate name: '+e.name});dupNames.set(k,e.id)}
  $('confluenceValidation').innerHTML=issues.length?issues.map(x=>'<p class="'+(x.severity==='error'?'error':'field-help')+'">'+esc(x.severity.toUpperCase()+': '+x.text)+'</p>').join(''):'<p class="field-help">No structural issues detected. Narrative criteria require GM review.</p>';
  errors=issues;return issues;
 }
 function restore(row){
  const d=row?.definition||{};
  typeSelect.value=d.essence_type||row?.essence_type||'standard';rarity.value=d.rarity||row?.rarity||'';forbidden.checked=!!(d.is_forbidden??row?.is_forbidden);
  $('confluenceAbilityOptions').value=(d.associated_scores||[]).join(', ');$('confluenceNature').value=d.nature||'';$('confluenceFormation').value=d.formation_criteria||'';$('confluenceRules').value=JSON.stringify(d.formation_rules||[],null,2);
  const back=d.confluence_backlash||{},bias=d.dungeon_resonance_bias||{};
  $('confluenceBacklashName').value=back.name||'';$('confluenceBacklashTrigger').value=back.trigger||'';$('confluenceBacklashEffect').value=back.effect||'';$('confluenceBacklashResonance').value=back.resonance_effect||'';
  $('confluenceBiasInitial').value=bias.initial||'';$('confluenceBiasEscalation').value=bias.escalation||'';$('confluenceBiasCriteria').value=bias.criteria||'';$('confluenceBiasResponse').value=bias.response||'';$('confluenceBiasLore').value=bias.lore||'';
  const catalog=window.confluenceCatalogPatterns||[];
  patternDraft=catalog.filter(x=>x.confluence_essence_id===row?.id).map(x=>({contributors:x.contributors||[],acknowledged_overlap:!!x.acknowledged_overlap,notes:x.notes||''}));
  patternsLoadedFor=row?.id||null;dirtyPatterns=false;renderPatterns();display();$('confluenceValidation').innerHTML='';
 }
 const previousLoad=loadEssence,previousNew=newEssenceEditor,previousSave=saveEssenceRecord,previousRender=renderEssenceList,previousCatalog=loadLibrary;
 loadLibrary=async function(...args){await previousCatalog(...args);renderEssenceList()};
 loadEssence=function(id){previousLoad(id);const row=essenceRows.find(x=>x.id===id);if(row)restore(row)};
 newEssenceEditor=function(){previousNew();restore(null)};
 renderEssenceList=function(){
  const q=typeFilter.value;previousRender();
  $('essenceList').querySelectorAll('[data-essence-id]').forEach(btn=>{
    const row=essenceRows.find(x=>x.id===btn.dataset.essenceId),t=(row?.definition||{}).essence_type||row?.essence_type||'standard';
    btn.hidden=q!=='all'&&t!==q;
    const meta=btn.querySelector('.library-meta');if(meta){const tag=document.createElement('small');tag.textContent=' · '+(t==='confluence'?'CONFLUENCE':'STANDARD')+((row.definition||{}).is_forbidden?' · FORBIDDEN':'');meta.appendChild(tag)}
  });
 };
 saveEssenceRecord=async function(){
  const issues=validate(),fatal=issues.filter(x=>x.severity==='error');if(fatal.length)throw new Error(fatal.map(x=>x.text).join('; '));
  const extra=parseJsonField(essenceExtraJson,'Advanced Essence JSON','object');
  if(typeSelect.value==='confluence'){const opts=$('confluenceAbilityOptions').value.split(',').map(v).filter(Boolean);if(!opts.length||opts.some(x=>!['Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma'].includes(x))||!opts.includes(essenceAbility.value))throw new Error('Enter valid acquisition abilities including the selected default ability.');}
  const additions={essence_type:typeSelect.value,rarity:rarity.value||null,is_forbidden:forbidden.checked};
  if(typeSelect.value==='confluence')Object.assign(additions,{associated_scores:[...new Set($('confluenceAbilityOptions').value.split(',').map(v).filter(Boolean))],nature:v($('confluenceNature').value),formation_criteria:v($('confluenceFormation').value),formation_rules:rules(),confluence_backlash:{name:v($('confluenceBacklashName').value),trigger:v($('confluenceBacklashTrigger').value),effect:v($('confluenceBacklashEffect').value),resonance_effect:v($('confluenceBacklashResonance').value)},dungeon_resonance_bias:{initial:v($('confluenceBiasInitial').value),escalation:v($('confluenceBiasEscalation').value),criteria:v($('confluenceBiasCriteria').value),response:v($('confluenceBiasResponse').value),lore:v($('confluenceBiasLore').value)}});
  else Object.assign(additions,{nature:undefined,formation_criteria:undefined,formation_rules:undefined,confluence_backlash:undefined,dungeon_resonance_bias:undefined});
  if(typeSelect.value==='confluence')additions.confluence_pattern_draft=patternDraft.map(p=>({...p,contributors:[...p.contributors]}));
  essenceExtraJson.value=JSON.stringify({...extra,...additions});
  const id=editingEssenceId||slugify(essenceId.value||essenceName.value);
  try{
    const result=await previousSave();
    dirtyPatterns=false;
    if(issues.some(x=>x.severity==='warning'))validate();
    return result+(issues.some(x=>x.severity==='warning')?' (see GM validation warnings)':'');
  }finally{delete additions.confluence_pattern_draft;const current=parseJsonField(essenceExtraJson,'Advanced Essence JSON','object');delete current.confluence_pattern_draft;essenceExtraJson.value=JSON.stringify(current)}
 };
 typeSelect.addEventListener('change',display);typeFilter.addEventListener('change',renderEssenceList);
 $('confluenceAddPattern').onclick=()=>{capturePatterns();patternDraft.push({contributors:['','',''],acknowledged_overlap:false});dirtyPatterns=true;renderPatterns()};
 $('confluencePatternList').addEventListener('click',e=>{const btn=e.target.closest('[data-cp-remove]');if(!btn)return;capturePatterns();patternDraft.splice(Number(btn.dataset.cpRemove),1);dirtyPatterns=true;renderPatterns()});
 $('confluencePatternList').addEventListener('change',()=>{dirtyPatterns=true});
 $('confluenceValidate').onclick=()=>{try{validate()}catch(e){$('confluenceValidation').textContent=e.message}};
 restore(null);
})();
