(()=>{
'use strict';
const id='sandbox-power', $=id=>document.getElementById(id), abilities=['Str','Dex','Con','Int','Wis','Cha'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let scenario=null,maxima=null,manualOutcomes=[],parentOrigin=null;
try{parentOrigin=new URL(document.referrer).origin;}catch{}
const send=m=>{if(parentOrigin)parent.postMessage(m,parentOrigin);};
const report=m=>{$('sandboxStatus').textContent=m;};
const error=e=>{report(e.message||String(e));send({type:'confluence-sandbox-result',ok:false,error:e.message||String(e)});};
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
function validate(profile){
 for(const key of ['power','essence','character'])if(!TIERS.includes(profile[key+'Tier'])||!integer(profile[key+'Rank'],key==='power'&&profile[key+'Tier']==='Iron'?1:0,9))throw Error('Invalid '+key+' tier or rank.');
 for(const a of abilities)if(!integer(profile[a],1,40))throw Error('Invalid '+a+' ability score.');
 for(const k of ['mana','stamina','surges'])if(!integer(profile[k],0,999))throw Error('Invalid '+k+' pool.');
 for(const [start,max] of [['startMana','mana'],['startStamina','stamina'],['startSurges','surges']])if(profile[start]!=null&&!integer(profile[start],0,profile[max]))throw Error('Invalid starting resource pool.');
 for(const k of ['weaponBonus','attackBonus'])if(!integer(profile[k],-100,100))throw Error('Invalid equipment bonus.');
 if(!/^[1-9]\d{0,2}d[1-9]\d{0,2}$/i.test(profile.weaponDice))throw Error('Weapon dice must use NdN notation, e.g. 1d8.');
 if(!abilityKeyFromName(profile.sourceAbility))throw Error('Choose a source ability.');
}
function model(definition,name){return {...clone(definition),id,name:definition.name||'Untitled Power',eligible_essences:[name]};}
function pickAbility(){
 const options=v04110AbilityOptions(id),chosen=scenario.profile.chosenAbility;
 state.essenceChoices[v04110AbilityChoiceKey(id)]=options.includes(chosen)?chosen:options[0];
 return options;
}
function configure(message){
 validate(message.profile);if(!message.draft||typeof message.draft!=='object')throw Error('No Power definition received.');
 scenario=clone(message);const p=scenario.profile,source=scenario.essence,name=source?.name||'Test Essence';
 maxima={hp:100,mana:p.mana,stamina:p.stamina,surges:p.surges};manualOutcomes=[];
 render=()=>{};state=clone(DEFAULTS);state.profile.name='Sandbox test character';
 state.attributes=Object.fromEntries(abilities.map(a=>[a,p[a]]));Object.assign(state.resources,maxima,{mana:p.startMana??p.mana,stamina:p.startStamina??p.stamina,surges:p.startSurges??p.surges});
 MASTER_POWER_MODELS=[model(scenario.draft,name)];
 MASTER_ESSENCE_MODELS=[{...(source||{}),id:source?.id||'sandbox-essence',name,associated_ability:p.sourceAbility,selected_ability:p.sourceAbility}];
 state.essences=[name];state.powers[id]={tier:p.powerTier,rank:p.powerRank,definitionId:id,sourceEssence:name};state.loadout={sandbox:id};state.combat.active=true;
 characterProgress=()=>({tier:p.characterTier,rank:p.characterRank});
 essenceInfo=n=>({name:n,tier:p.essenceTier,rank:p.essenceRank,slots:[],total:p.essenceRank*5,ability:sourceEssenceAbility(n)});
 resourceMaxes=()=>({...maxima});
 pickAbility();
 window.confluenceEquipmentDerived.replace([{id:'sandbox-weapon',equipped_slot:'main_hand',equipment:{name:'Test weapon',slot:'weapon',definition:{kind:'weapon',mode:'melee',damage:p.weaponDice,modifiers:[{target:'weapon.damage',type:'untyped',value:p.weaponBonus},{target:'power.attack',type:'untyped',value:p.attackBonus}]}}}]);
 COMBAT_EXPANDED_POWER=id;render=draw;draw();
 $('sandboxResults').hidden=false;report('Testing '+MASTER_POWER_MODELS[0].name+' · '+p.powerTier+' '+p.powerRank+' · '+name);
 send({type:'confluence-sandbox-result',ok:true});
}
function snapshotFields(){
 const p=resolvedPowerModel(id);
 return {'Attack bonus':powerAttackDefense(id)?signed(powerAttackBonus(id).total)+' vs '+powerAttackDefense(id):'No attack roll',
 'Base attack bonus':signed(powerProgression.baseAttackBonus(p)),
 'Range':powerProgression.range(p),'Target':powerProgression.target(p),'Frequency':powerFrequency(id),
 'Action':p.activation?.action_type||p.action_type||'',
 'Resource cost':powerResourceCost(id).map(c=>c.label).join(' + ')||'None',
 ...Object.fromEntries(powerProgression.SECTIONS.map(s=>[powerRankSectionLabels[s],v0496ResolveSectionText(s,powerProgression.section(p,s,asText),id)])),
 'Conditional effects':powerConditionalPreviews(id).map(x=>x.requirement+' · '+x.label+': '+x.text+(x.replaces?' (Replaces only: '+x.replaces+')':'')).join('\n')};
}
function compare(){
 if(!scenario.saved)return 'No saved baseline — this is a new or unsaved Power.';
 const draft=snapshotFields(),original=MASTER_POWER_MODELS[0],choice=state.essenceChoices[v04110AbilityChoiceKey(id)];let saved;
 try{MASTER_POWER_MODELS[0]=model(scenario.saved,original.eligible_essences[0]);pickAbility();saved=snapshotFields();}
 finally{MASTER_POWER_MODELS[0]=original;state.essenceChoices[v04110AbilityChoiceKey(id)]=choice;}
 const changed=Object.keys(draft).filter(k=>String(draft[k]??'')!==String(saved[k]??''));
 if(!changed.length)return 'No differences in resolved fields at this test rank.';
 return '<table><thead><tr><th>Field</th><th>Saved</th><th>Draft</th></tr></thead><tbody>'+changed.map(k=>'<tr><th>'+esc(k)+'</th><td>'+esc(saved[k]||'—')+'</td><td class="sandbox-changed">'+esc(draft[k]||'—')+'</td></tr>').join('')+'</tbody></table>';
}
function milestones(){
 const source=MASTER_POWER_MODELS[0],out=[];
 for(const tier of powerProgression.TIERS)for(const rank of tier==='Iron'?[1,3,6,9]:[0,3,6,9]){
  try{const r=powerProgression.resolve(source,tier,rank,{format:asText});const issues=r.diagnostics||[];
   out.push('<tr><th>'+tier+' '+rank+'</th><td>'+esc(powerProgression.costLabel(r.model)||'None')+'</td><td>'+esc(issues.length?issues.map(d=>d.message||JSON.stringify(d)).join('; '):'Resolved · '+r.list.length+' expressions')+'</td></tr>');
  }catch(e){out.push('<tr><th>'+tier+' '+rank+'</th><td colspan="2">'+esc(e.message)+'</td></tr>');}
 }
 return '<p>Checks resolver output and diagnostics, not game balance or table-adjudicated effects.</p><table><thead><tr><th>Milestone</th><th>Cost</th><th>Resolution</th></tr></thead><tbody>'+out.join('')+'</tbody></table>';
}
function draw(){
 if(!scenario)return;
 const r=state.resources,st=powerUseStatus(id),options=v04110AbilityOptions(id);
 $('sandboxBalances').innerHTML=['mana','stamina','surges'].map(k=>'<span>'+esc(k==='surges'?'Healing Surges':k[0].toUpperCase()+k.slice(1))+': <b>'+r[k]+' / '+maxima[k]+'</b></span>').join('')+'<span>'+esc(st.ok?'Ready':st.reason)+'</span>';
 const mode=$('sandboxView').value;
 $('sandboxCards').innerHTML=(mode!=='full'?combatPowerCardV0492(id):'')+(mode!=='combat'?resolvedPowerCard(id,false):'');
 $('sandboxActivate').disabled=!st.ok;
 $('sandboxLog').innerHTML=state.combat.powerLog.length?state.combat.powerLog.map((x,i)=>'<div class="sandbox-log"><b>'+esc(x.name)+'</b> · '+esc(x.roll===null?'No attack roll':'d20 '+x.roll+' → '+x.total+' vs '+x.defense+' · '+(x.outcome||manualOutcomes[i]||'Table adjudicated'))+' · '+esc(x.cost.join(' + ')||'No resource cost')+'</div>').join(''):'No activations yet.';
 const alternatives=powerConditionalPreviews(id);
 $('sandboxConditions').innerHTML='<p>Conditional requirements are displayed using the actual runtime. Apply them at the table; the activation engine does not automatically apply conditional attack bonuses or costs.</p>'+(alternatives.length?alternatives.map(x=>'<div class="sandbox-log"><b>'+esc(x.requirement)+' · '+esc(x.label)+'</b> '+esc(x.text)+(x.replaces?'<div class="small">Replaces only: '+esc(x.replaces)+'</div>':'')+'</div>').join(''):'No conditional alternatives at this rank.');
 const chosen=v04110ChosenAbilityLong(id);if(scenario.profile.chosenAbility!=='Automatic'&&chosen!==scenario.profile.chosenAbility)$('sandboxConditions').innerHTML+='<p>Requested ability unavailable; using '+esc(chosen||'source ability')+'. Allowed: '+esc(options.join(', '))+'.</p>';
 $('sandboxComparison').innerHTML=compare();$('sandboxMilestones').innerHTML=milestones();
}
function activate(){
 if(!scenario)return;
 const st=powerUseStatus(id);if(!st.ok)return report(st.reason);
 const outcome=$('sandboxOutcome').value,choice=$('sandboxResource').value;
 const roll=Number($('sandboxRoll').value);manualOutcomes.unshift(outcome);
 const prior=state.combat.lastPowerUse;
 usePower(id,{confirm:m=>m.startsWith('Attack ')?outcome==='hit':true,prompt:()=>choice,rollD20:()=>roll||Math.floor(Math.random()*20)+1});
 if(state.combat.lastPowerUse===prior){manualOutcomes.shift();draw();}
 manualOutcomes=manualOutcomes.slice(0,30);
}
for(let n=1;n<=20;n++)$('sandboxRoll').add(new Option('Fixed '+n,String(n)));
$('sandboxView').addEventListener('change',draw);
$('sandboxActivate').onclick=()=>{try{activate();}catch(e){error(e);}};
$('sandboxShortRest').onclick=()=>{try{takeShortRest();report('Short Rest — '+($('toast').textContent||'complete'));}catch(e){error(e);}};
$('sandboxRest').onclick=()=>takeLongRest().then(()=>report('Long Rest complete — simulated resources and Dailies restored.')).catch(error);
$('sandboxReset').onclick=()=>{if(scenario)try{configure(scenario);}catch(e){error(e);}};
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-use-power],[data-open-full-power],[data-combat-toggle]');
 if(!btn||!$('sandboxCards').contains(btn))return;
 e.preventDefault();e.stopImmediatePropagation();
 if(btn.hasAttribute('data-use-power'))activate();
 else if(btn.hasAttribute('data-open-full-power')){$('sandboxView').value='full';draw();}
 else{COMBAT_EXPANDED_POWER=COMBAT_EXPANDED_POWER===id?null:id;draw();}
},true);
window.addEventListener('message',e=>{if(e.source!==parent||e.origin!==parentOrigin||e.data?.type!=='confluence-sandbox-run')return;try{configure(e.data);}catch(err){$('sandboxResults').hidden=true;error(err);}});
if(typeof ResizeObserver==='function')new ResizeObserver(()=>send({type:'confluence-sandbox-size',height:$('sandboxRuntime').scrollHeight})).observe($('sandboxRuntime'));
send({type:'confluence-sandbox-ready'});
})();
