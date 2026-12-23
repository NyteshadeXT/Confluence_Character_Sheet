/* Base power authoring: patch only explicitly edited fields. */
const BASE_POWER_FIELDS=[
 ['concept','Power Type / Concept',['power_type']],['keywords','Keywords',['classification','keywords']],['resonance','Dungeon Resonance',['classification','dungeon_resonance']],['description','Description / Flavor',['description']],
 ['action','Action Type',['activation','action_type']],['range','Attack Type / Range',['attack_type_range']],['target','Target',['target']],
 ['trigger','Trigger',['activation','trigger']],['requirements','Requirements',['activation','requirements']],
 ...['attack','hit','miss','effect','special','sustain'].map(k=>[k,k[0].toUpperCase()+k.slice(1),['text',k]])
];
function basePowerGet(d,path){return path.reduce((v,k)=>v?.[k],d)}
function basePowerDisplay(v){return Array.isArray(v)?v.map(x=>typeof x==='string'?x:JSON.stringify(x)).join('\n'):typeof v==='string'?v:v==null?'':JSON.stringify(v)}
function basePowerPatch(d,edits){
 const next=structuredClone(d);
 for(const [key,,path] of BASE_POWER_FIELDS){
  if(!Object.prototype.hasOwnProperty.call(edits,key))continue;
  let obj=next;
  for(const k of path.slice(0,-1)){
   if(obj[k]!=null&&(typeof obj[k]!=='object'||Array.isArray(obj[k])))throw new Error('Unsupported structured field: '+k);
   obj[k]??={};obj=obj[k];
  }
  const value=edits[key],last=path.at(-1);
  if(key==='keywords'){obj[last]=value.split(',').map(x=>x.trim()).filter(Boolean);}
  else if(key==='requirements'){
   const old=basePowerGet(d,path);
   if(Array.isArray(old)&&old.some(x=>typeof x!=='string'))throw new Error('Edit structured requirements in Advanced Power JSON.');
   obj[last]=value.split('\n').map(x=>x.trim()).filter(Boolean);
  }else obj[last]=value;
 }
 return next;
}
const basePowerHost=document.createElement('section');
basePowerHost.className='subpanel';
basePowerHost.innerHTML='<div class="eyebrow">BASE POWER</div><h3>Base Power Definition</h3><p class="muted">Define the initial power before rank and tier enhancements. Formulas such as 3[W] + your Essence ability modifier are resolved on the character sheet.</p>';
const basePowerInputs={};let basePowerInitial={};
for(const [key,label] of BASE_POWER_FIELDS){
 const wrap=document.createElement('label');wrap.textContent=label;
 const field=document.createElement(['action','range','target','trigger','attack'].includes(key)?'input':'textarea');
 field.id='basePower_'+key;if(field.tagName==='TEXTAREA')field.rows=2;
 if(key==='requirements')field.placeholder='One requirement per line';
 wrap.append(field);basePowerHost.append(wrap);basePowerInputs[key]=field;
}
costHost.closest('.power-rank-builder').before(basePowerHost);
const powerSaveNotice=document.createElement('div');
powerSaveNotice.setAttribute('role','status');
powerSaveNotice.setAttribute('aria-live','polite');
savePower.closest('.editor-actions').after(powerSaveNotice);
savePower.onclick=async()=>{
 savePower.disabled=true;powerSaveNotice.className='status';powerSaveNotice.textContent='Saving Power…';
 try{await savePowerRecord();powerSaveNotice.className='status good';powerSaveNotice.textContent='Saved Power: '+powerName.value;}
 catch(e){const msg=e.message||String(e);powerSaveNotice.className='status bad';powerSaveNotice.textContent='Save could not be confirmed: '+msg;show(msg,true);}
 finally{savePower.disabled=false;}
};
function readBasePower(){
 const d=parseJsonField(powerDefinitionJson,'Power Definition JSON','object');basePowerInitial={};
 for(const [key,,path] of BASE_POWER_FIELDS){
  const raw=basePowerGet(d,path)??({concept:d.concept,keywords:d.classification?.traits??d.keywords,resonance:d.dungeon_resonance,description:d.flavor??d.flavor_text,action:d.action_type,range:d.targeting?.range?.origin??d.range,target:d.targeting?.target?.selector,trigger:d.trigger,requirements:d.requirements,attack:d.attack_text,hit:d.hit_text,miss:d.miss_text,effect:d.effect_text,special:d.special_text,sustain:d.sustain_text})[key],field=basePowerInputs[key];
  field.value=key==='keywords'&&Array.isArray(raw)?raw.join(', '):basePowerDisplay(raw);basePowerInitial[key]=field.value;
  field.readOnly=raw!=null&&typeof raw!=='string'&&!(['requirements','keywords'].includes(key)&&Array.isArray(raw)&&raw.every(x=>typeof x==='string'));
 }
}
function basePowerDefense(text){const m=String(text).match(/\bvs\.?\s*(AC|Fortitude|Fort|Reflex|Ref|Will)\b/i);return m?({ac:'AC',fort:'Fortitude',fortitude:'Fortitude',ref:'Reflex',reflex:'Reflex',will:'Will'})[m[1].toLowerCase()]:''}
function syncBasePower(){
 const d=parseJsonField(powerDefinitionJson,'Power Definition JSON','object'),edits={};
 for(const [key,field] of Object.entries(basePowerInputs))if(!field.readOnly&&field.value!==basePowerInitial[key])edits[key]=field.value;
 const defense=basePowerDefense(edits.attack??basePowerGet(d,['text','attack']));
 if(defense&&powerDefense.value&&defense!==powerDefense.value)throw new Error('Attack text and Defense Targeted must agree.');
 if(defense&&!powerDefense.value)powerDefense.value=defense;
 powerDefinitionJson.value=pretty(basePowerPatch(d,edits));
}
basePowerInputs.attack.addEventListener('change',()=>{const defense=basePowerDefense(basePowerInputs.attack.value);if(defense)powerDefense.value=defense});
powerDefense.addEventListener('change',()=>{const field=basePowerInputs.attack,old=basePowerDefense(field.value);if(old&&powerDefense.value)field.value=field.value.replace(/(\bvs\.?\s*)(AC|Fortitude|Fort|Reflex|Ref|Will)\b/i,'$1'+powerDefense.value);});
const basePowerLoad=loadPower;loadPower=function(id){basePowerLoad(id);readBasePower();const defense=basePowerDefense(basePowerInputs.attack.value);if(!powerDefense.value&&defense)powerDefense.value=defense};
const basePowerNew=newPowerEditor;newPowerEditor=function(){basePowerNew();readBasePower()};
newPower.onclick=()=>newPowerEditor();
const basePowerSave=savePowerRecord;savePowerRecord=async function(){syncBasePower();return basePowerSave()};
readBasePower();
