(()=>{'use strict';
let items=[],runtime={usage:[],effects:[]},busy=false,ready=false,error='';
const owner=()=>CONNECTED_BACKEND.connected&&CONNECTED_BACKEND.isOwner&&!CONNECTED_BACKEND.readOnly;
const rpc=async(n,p)=>{const r=await confluenceApi.rpc(n,p);if(r.error)throw r.error;return r.data};
const active=()=>runtime.effects.filter(e=>!e.state?.expired&&items.some(i=>i.id===e.item_id&&i.equipped_slot));
const ward=()=>Math.max(0,...active().filter(e=>e.state?.kind==='ward'&&e.state.target==='ac').map(e=>Number(e.state.remaining)||0));
const node=(tag,t,parent)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;parent.append(n);return n};
async function refresh(next){if(next)items=next;try{runtime=await rpc('get_character_item_runtime',{p_character_id:CONNECTED_BACKEND.characterId});ready=true;error=''}catch(e){ready=false;error=e.message||String(e)}render()}
async function run(fn){if(busy||!owner()||!ready)return false;busy=true;render();try{await fn();await refresh();return ready}catch(e){error=e.message||String(e);return false}finally{busy=false;render()}}
const event=(name,id=null)=>rpc('character_item_event',{p_character_id:CONNECTED_BACKEND.characterId,p_event:name,p_item_id:id});
const isProne=c=>String(conditionDef(c.conditionId)?.name||c.conditionId).toLowerCase()==='prone';
function panel(root){root.replaceChildren();node('h3','Item Powers',root);if(error)node('p',error,root);if(!ready){node('p','Item runtime unavailable.',root);return}
const button=(parent,label,fn,disabled=false)=>{const b=node('button',label,parent);b.type='button';b.disabled=disabled||busy||!owner();b.onclick=fn;return b};
for(const i of items.filter(x=>x.equipped_slot))for(const d of [i.equipment,i.enchantment])for(const p of d?.definition?.powers||[]){const card=node('div',null,root);card.className='panel';node('strong',p.name,card);const spent=runtime.usage.some(s=>s.item_id===i.id&&s.power_key===p.key&&s.uses_spent>0);node('p',i.equipment.name+' · '+p.frequency+' · '+(p.actions===0?'Free Action':p.actions+' action(s)')+' · '+(spent?'Expended':'Available'),card);node('p',p.effect,card);if(p.requirement)node('p','Requirement: '+p.requirement,card);button(card,'Activate',()=>run(async()=>{await rpc('activate_character_item_power',{p_item_id:i.id,p_power_key:p.key});if(p.runtime_effect?.kind==='remove_condition'&&p.runtime_effect.condition==='prone'){state.combat.conditions=state.combat.conditions.filter(c=>!isProne(c));save()}}),spent||p.runtime_effect?.kind==='remove_condition'&&p.runtime_effect.condition==='prone'&&!(state.combat.conditions||[]).some(isProne))}
node('h3','Active item effects',root);for(const e of active()){if(e.state?.kind==='ward'&&e.state.target==='ac'&&e.state.remaining>0)node('p',e.effect_key+': +'+e.state.remaining+' power AC',root);if(e.state?.kind==='weapon_advantage'){node('p',e.effect_key+': combat advantage on next attack with '+items.find(i=>i.id===e.item_id)?.equipment.name,root);button(root,'Resolve empowered attack',()=>run(()=>event('weapon_attack',e.item_id)))}}
if(ward())button(root,'Resolve hit against AC',()=>run(()=>event('hit_ac')));
}
const oldDefense=defenses;defenses=function(){const d=oldDefense(),n=ward();if(n){const existing=window.confluenceEquipmentDerived?.resolve('ac').applied.find(x=>x.type==='power')?.value||0;const extra=Math.max(0,n-existing);d.ac+=extra;d.breakdown.ac.push(['Barkskin Ward (power)',extra])}return d};
const oldRender=render;render=function(){oldRender();for(const id of ['itemPowersNormal','itemPowersCombat']){const root=document.getElementById(id);if(root)panel(root)}};
window.confluenceItemRuntime={refresh,event:async(name)=>{if(!owner())return false;if(!ready){toast('Item runtime unavailable; retry after reload');return false}return run(()=>event(name))}};
})();