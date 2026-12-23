/* Defense configuration; ability configuration is managed by v04110. */
const powerDefense=document.getElementById('powerDefense');
function v04100ReadAttackConfig(){
 const d=v0499Json(),atk=d.profile?.resolution?.attack||d.resolution?.attack||d.resolution?.attacks?.[0]||{};
 powerDefense.value=atk.defense||'';
}
function v04100SyncAttackConfig(){
 const d=parseJsonField(powerDefinitionJson,'Power Definition JSON','object');
 d.profile??={};d.profile.resolution??={};d.profile.resolution.attack??={};
 if(powerDefense.value)d.profile.resolution.attack.defense=powerDefense.value;
 else delete d.profile.resolution.attack.defense;
 powerDefinitionJson.value=pretty(d);
}
powerDefense.addEventListener('change',v04100SyncAttackConfig);
const v04100LoadPower=loadPower;
loadPower=function(id){v04100LoadPower(id);v04100ReadAttackConfig();renderPowerRankProgression()};
const v04100NewPower=newPowerEditor;
newPowerEditor=function(){v04100NewPower();powerDefense.value='';renderPowerRankProgression()};
const v04100SavePower=savePowerRecord;
savePowerRecord=async function(){v04100SyncAttackConfig();return v04100SavePower()};
POWER_EFFECT_TYPES.splice(8,0,
 ['modify_existing_effect','Modify Existing Effect Value'],
 ['enhance_existing_effect','Enhance Existing Effect']
);
const v04100PlaceholderBase=v0499Placeholder;
v0499Placeholder=function(t){
 if(t==='modify_existing_effect')return 'Effect name | old value | new value   e.g. Expose | +2 | +3';
 if(t==='enhance_existing_effect')return 'Effect name | additional rule text';
 return v04100PlaceholderBase(t);
};
const v04100BuildOperationBase=v0499BuildOperation;
v0499BuildOperation=function(type,value,base){
 if(type==='modify_existing_effect'){
   const [effectName,find,replace]=String(value).split('|').map(x=>x.trim());
   return {ui_type:type,ui_value:value,operation:'modify_named_effect',effect_name:effectName,find,replace};
 }
 if(type==='enhance_existing_effect'){
   const [effectName,...rest]=String(value).split('|');
   return {ui_type:type,ui_value:value,operation:'enhance_named_effect',effect_name:String(effectName||'').trim(),value:rest.join('|').trim()};
 }
 return v04100BuildOperationBase(type,value,base);
};
