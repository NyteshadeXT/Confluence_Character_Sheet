(()=>{'use strict';
let items=[],runtime={usage:[],effects:[]},busy=false,ready=false,error='';
const owner=()=>CONNECTED_BACKEND.connected&&(CONNECTED_BACKEND.isOwner||CONNECTED_BACKEND.isGm);
const rpc=async(n,p)=>{const r=await confluenceApi.rpc(n,p);if(r.error)throw r.error;return r.data};
const active=()=>!ready?[]:runtime.effects.filter(e=>!e.state?.expired&&items.some(i=>i.id===e.item_id&&i.equipped_slot&&canUseEquipmentAbilities(i)));
const ward=()=>Math.max(0,...active().filter(e=>e.state?.kind==='ward'&&e.state.target==='ac').map(e=>Number(e.state.remaining)||0));
const node=(tag,t,parent)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;parent.append(n);return n};
async function refresh(next){if(next)items=next;try{runtime=await rpc('get_character_item_runtime',{p_character_id:CONNECTED_BACKEND.characterId});ready=true;error=''}catch(e){ready=false;error=e.message||String(e)}render()}
async function run(fn){if(busy||!owner()||!ready)return false;busy=true;render();try{await fn();await refresh();if(!ready)toast('Item change saved; reload to refresh item state');return true}catch(e){error=e.message||String(e);return false}finally{busy=false;render()}}
const event=(name,id=null)=>rpc('character_item_event',{p_character_id:CONNECTED_BACKEND.characterId,p_event:name,p_item_id:id});
const isProne=c=>String(conditionDef(c.conditionId)?.name||c.conditionId).toLowerCase()==='prone';
function panel(root){root.replaceChildren();node('h3','Item Powers',root);if(error)node('p',error,root);if(!ready){node('p','Item runtime unavailable.',root);return}
const button=(parent,label,fn,disabled=false)=>{const b=node('button',label,parent);b.type='button';b.disabled=disabled||busy||!owner();b.onclick=fn;return b};
for(const i of items.filter(x=>x.equipped_slot))for(const d of [i.equipment,i.enchantment])for(const p of d?.definition?.powers||[]){const card=node('div',null,root);card.className='panel';node('strong',p.name,card);const proficient=canUseEquipmentAbilities(i);const spent=p.frequency!=='at-will'&&runtime.usage.some(s=>s.item_id===i.id&&s.power_key===p.key&&s.uses_spent>0);node('p',i.equipment.name+' · '+p.frequency+' · '+(p.actions===0?'Free Action':p.actions+' action(s)')+' · '+(!proficient?'Requires proficiency':spent?'Expended':p.requirement_condition==='prone'&&!(state.combat.conditions||[]).some(isProne)?'Requires Prone':'Available'),card);node('p',p.effect,card);if(p.trigger)node('p','Trigger: '+p.trigger,card);if(p.requirement)node('p','Requirement: '+p.requirement,card);button(card,'Activate',()=>run(async()=>{if((p.requirement_condition||['armor','shield'].includes(i.equipment.definition?.kind))&&!CONNECTED_BACKEND.readOnly){clearTimeout(CONNECTED_BACKEND.timer);for(let n=0;CONNECTED_BACKEND.syncing&&n<200;n++)await new Promise(r=>setTimeout(r,25));if(CONNECTED_BACKEND.syncing)throw Error('Character save still pending');await syncStateToBackend();if(backendSavedRevision<backendEditRevision)throw Error('Save character before activating this power');}await rpc('activate_character_item_power',{p_item_id:i.id,p_power_key:p.key});if(p.runtime_effect?.kind==='remove_condition'&&p.runtime_effect.condition==='prone'){await refreshFromBackend()}}),!proficient||spent||p.requirement_condition==='prone'&&!(state.combat.conditions||[]).some(isProne))}
if(root.id!=='itemPowersCombat')effectsPanel(root,false);
}
function effectsPanel(root,standalone){if(standalone){root.replaceChildren();root.hidden=!ready||!active().some(e=>e.state?.kind==='weapon_advantage'||e.state?.kind==='resistance_penetration'||e.state?.kind==='ward'&&e.state.remaining>0);if(root.hidden)return;}
const button=(parent,label,fn)=>{const b=node('button',label,parent);b.type='button';b.disabled=busy||!owner();b.onclick=fn;return b};
node('h3','Active item effects',root);for(const e of active()){if(e.state?.kind==='ward'&&e.state.target==='ac'&&e.state.remaining>0)node('p',e.effect_key+': +'+e.state.remaining+' power AC',root);if(e.state?.kind==='resistance_penetration'){
  const item=items.find(i=>i.id===e.item_id);
  node('p',"Wyrm's Hunger · "+item.equipment.name+': Resistance Penetration '+e.state.amount+' against creatures of the item’s rank or lower until the encounter ends.',root);
}if(e.state?.kind==='weapon_advantage'){node('p',e.effect_key+': combat advantage on next attack with '+items.find(i=>i.id===e.item_id)?.equipment.name,root);button(root,'Resolve empowered attack',()=>run(()=>event('weapon_attack',e.item_id)))}}
if(ward())button(root,'Resolve hit against AC',()=>run(()=>event('hit_ac')));
}
const oldRender=render;
render=function(){
 oldRender();
 if(state.ui?.gmMode)return;
 const root=document.getElementById(state.combat.active?'itemPowersCombat':'itemPowersNormal');
 if(root)panel(root);
 if(state.combat.active){
   const effects=document.getElementById('itemEffectsCombat');
   if(effects)effectsPanel(effects,true);
 }
};
window.confluenceItemRuntime={refresh,get ready(){return ready},wardModifiers:()=>active().filter(e=>e.state?.kind==='ward'&&e.state.target==='ac'&&e.state.remaining>0).map(e=>({id:'ward:'+e.id,type:'power',target:'ac',source:'Barkskin Ward',value:Number(e.state.remaining),equipmentId:e.item_id})),event:async(name)=>{if(!owner())return false;if(!ready){toast('Item runtime unavailable; retry after reload');return false}return run(()=>event(name))}};
})();