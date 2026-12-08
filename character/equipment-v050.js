(()=>{'use strict';
const root=document.getElementById('inventoryV050');
const slots=[['head','Head'],['neck','Neck'],['arms','Arms'],['hands','Hands'],['feet','Feet'],['waist','Waist'],['ring1','Ring 1'],['ring2','Ring 2'],['armor','Armor'],['main_hand','Main hand'],['off_hand','Off hand']];
let items=[],catalog=null,busy=false,loaded=false,loadingItems,loadingCatalog;
let catalogPickerOpen=false;
const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n};
const canEdit=()=>CONNECTED_BACKEND.connected&&(CONNECTED_BACKEND.isOwner||CONNECTED_BACKEND.isGm);
const rpc=async(n,p)=>{const {data,error}=await confluenceApi.rpc(n,p);if(error)throw error;return data};
const msg=(s)=>{root.querySelector('[role=status]').textContent=s};
const name=i=>i.enchantment?i.enchantment.name.replace(/\s*\([^)]*\)$/,'')+' '+i.equipment.name+(i.enchantment.name.match(/\([^)]*\)$/)?.[0]?' '+i.enchantment.name.match(/\([^)]*\)$/)[0]:''):i.equipment.name;
const compatible=(d,e)=>d.slot===e.applies_to&&(e.applies_to!=='arms'||d.definition?.kind==='shield')&&(e.allowed_groups.includes('any')||e.allowed_groups.includes(d.equipment_group))&&(d.slot!=='weapon'||e.weapon_mode==='any'||e.weapon_mode===d.weapon_mode);
function choices(i){const d=i.equipment;return slots.filter(([s])=>{if(d.slot==='weapon'){if(!['main_hand','off_hand'].includes(s)||d.hands_required===2&&s!=='main_hand')return false}else if(d.slot==='ring'){if(!['ring1','ring2'].includes(s))return false}else if(s!==d.slot)return false;const other=items.filter(x=>x.id!==i.id&&x.equipped_slot);if(other.some(x=>x.equipped_slot===s))return false;if(other.reduce((a,x)=>a+x.equipment.hands_required,0)+d.hands_required>2)return false;if(s==='off_hand'&&other.some(x=>x.equipped_slot==='arms'&&x.equipment.hands_required===1))return false;if(s==='arms'&&d.hands_required===1&&other.some(x=>x.equipped_slot==='off_hand'))return false;return true})}
function select(parent,options){const s=el('select',null,parent);for(const [v,t] of options){const o=el('option',t,s);o.value=v}return s}
function button(parent,t,fn){const b=el('button',t,parent);b.type='button';b.disabled=busy||!canEdit();b.onclick=fn;return b}
function refreshItems(){
 if(!loadingItems){
   loadingItems=(async()=>{
     items=await rpc('get_character_equipment',{p_character_id:CONNECTED_BACKEND.characterId});
     window.confluenceEquipmentDerived?.replace(items);
     await window.confluenceItemRuntime?.refresh(items);
     loaded=true;
   })().finally(()=>{loadingItems=null});
 }
 return loadingItems;
}
async function loadInventory(){
 try{await refreshItems();msg('Inventory loaded.')}
 catch(e){msg('Equipment load failed: '+(e.message||e))}
 finally{render()}
}
async function loadCatalog(force=false){
 if(loadingCatalog)return loadingCatalog;
 if(catalog&&!force)return;
 loadingCatalog=(async()=>{
   try{catalog=await rpc('get_equipment_catalog')}
   catch(e){msg('Catalog load failed: '+(e.message||e))}
 })().finally(()=>{loadingCatalog=null;render()});
 render();
 return loadingCatalog;
}
async function run(fn){
 if(busy||!canEdit())return;
 busy=true;render();msg('Working…');
 let saved=false;
 try{await fn();saved=true;await refreshItems();msg('Saved.')}
 catch(e){msg((saved?'Change saved; refresh failed: ':'')+(e.message||String(e)))}
 finally{busy=false;render()}
}
function renderInventoryReference(parent,definition){
 const reference=definition?.inventory_reference;
 if(!reference)return;
 const details=el('details',null,parent);
 el('summary',reference.category+' rules',details);
 const rules=el('p',reference.rules,details);
 rules.style.whiteSpace='pre-line';
}
function render(){const body=root.querySelector('.inv-body');body.replaceChildren();if(!loaded)return;
const layout=el('div',null,body);layout.className='inv-grid';const worn=el('section',null,layout);el('h3','Equipped slots',worn);
for(const [s,label] of slots){const row=el('div',null,worn);row.className='inv-slot';el('strong',label,row);const i=items.find(x=>x.equipped_slot===s);const blocked=s==='off_hand'&&items.find(x=>x.equipped_slot==='main_hand'&&x.equipment.hands_required===2||x.equipped_slot==='arms'&&x.equipment.hands_required===1);el('span',i?name(i):blocked?'Occupied by '+name(blocked):'Empty',row)}
const list=el('section',null,layout);el('h3','Owned inventory ('+items.length+')',list);if(!items.length)el('p','No items yet.',list);
if(canEdit()){
 const refresh=button(body,loadingCatalog?'Loading catalog…':catalog?'Refresh catalog':'Load catalog',()=>loadCatalog(true));
 refresh.disabled||=!!loadingCatalog;
}
for(const i of items){const card=el('div',null,list);card.className='inv-item';el('strong',name(i),card);el('p',[i.equipment.rank,i.equipment.rarity,i.equipped_slot?slots.find(x=>x[0]===i.equipped_slot)?.[1]:i.equipment.slot==='inventory'?'Carried':'Unequipped'].filter(Boolean).join(' · '),card);
renderInventoryReference(card,i.equipment.definition);
if(i.equipment.slot==='weapon')renderWeaponProperties(card,i.equipment.definition);
renderInventoryReference(card,i.enchantment?.definition);
const controls=el('div',null,card);controls.className='inv-controls';if(i.equipment.slot!=='inventory'){const s=select(controls,[['','Unequipped'],...choices(i)]);s.value=i.equipped_slot||'';s.disabled=busy||!canEdit();button(controls,'Set slot',()=>{const v=s.value;run(()=>rpc('set_character_equipment_slot',{p_item_id:i.id,p_slot:v||null}))});}
if(['armor','weapon'].includes(i.equipment.slot)||i.equipment.definition?.kind==='shield'){const opts=(catalog?.enchantments||[]).filter(e=>compatible(i.equipment,e));if(i.enchantment&&!opts.some(e=>e.id===i.enchantment.id))opts.push(i.enchantment);const e=select(controls,[['','No enchantment'],...opts.map(x=>[x.id,x.name])]);e.value=i.enchantment_id||'';e.disabled=busy||!canEdit()||!catalog;button(controls,'Apply enchantment',()=>{const v=e.value;run(()=>rpc('set_character_enchantment',{p_item_id:i.id,p_enchantment_id:v||null}))}).disabled||=!catalog}
if(i.equipment.slot==='weapon'){const groups=i.equipment.definition?.groups||[];if(i.focus_group)el('span','Permanent focus: '+i.focus_group,controls);else if(groups.length){const focus=select(controls,[['','Choose weapon focus'],...groups.map(g=>[g,g])]);focus.disabled=busy||!canEdit();button(controls,'Lock focus',()=>{const v=focus.value;if(v&&confirm('Permanently select '+v+' for '+name(i)+'?'))run(()=>rpc('set_character_weapon_focus',{p_item_id:i.id,p_group:v}))})}}
button(controls,'Remove',()=>{if(confirm('Remove '+name(i)+' from inventory?'))run(()=>rpc('remove_character_equipment',{p_item_id:i.id}))})}
if(!canEdit()||!catalog)return;
const add=el('details',null,body);add.className='equipment-catalog-picker';add.open=catalogPickerOpen;add.ontoggle=()=>{catalogPickerOpen=add.open};el('summary','Add from catalog',add);const reference=el('div',null,add);const controls=el('div',null,add);controls.className='inv-controls';const d=select(controls,[['','Choose equipment'],...catalog.equipment.map(x=>[x.id,x.name+' · '+(x.rank||'Base')])]);const e=select(controls,[['','No enchantment']]);d.disabled=busy||!canEdit();e.disabled=true;d.onchange=()=>{e.replaceChildren();const def=catalog.equipment.find(x=>x.id===d.value);reference.replaceChildren();renderInventoryReference(reference,def?.definition);for(const [v,t] of [['','No enchantment'],...catalog.enchantments.filter(x=>def&&compatible(def,x)).map(x=>[x.id,x.name])]){const o=el('option',t,e);o.value=v}e.disabled=!def||busy||!canEdit()};button(controls,'Add equipment',()=>{if(!d.value){msg('Choose equipment first.');return}const id=d.value,enc=e.value;run(()=>rpc('add_character_equipment',{p_character_id:CONNECTED_BACKEND.characterId,p_equipment_id:id,p_enchantment_id:enc||null}))});
}
root.innerHTML='<style>#inventoryV050 .inv-grid{display:grid;grid-template-columns: minmax(0,1fr) minmax(0,2fr);gap:16px}#inventoryV050 .inv-slot,#inventoryV050 .inv-item{border:1px solid var(--border,#394553);border-radius:8px;padding:10px;margin:6px 0}#inventoryV050 .inv-slot{display:flex;justify-content:space-between;gap:8px}#inventoryV050 .inv-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#inventoryV050 select{max-width:100%;min-width:0} @media(max-width:700px){#inventoryV050 .inv-grid{grid-template-columns:1fr}}</style><h2>Character Equipment</h2><p>Manage owned items and worn slots. Equipped passive modifiers apply to derived statistics. Legacy base armor and weapon calculations remain separate.</p><div role="status" aria-live="polite"></div><div class="inv-body"></div>';
document.querySelector('[data-tab="equipment"]').addEventListener('click',()=>{
 if(!CONNECTED_BACKEND.connected)return;
 if(!loadingItems&&(!loaded||window.confluenceItemRuntime?.ready===false))loadInventory();
 if(canEdit())loadCatalog();
});
window.confluenceInventory={load:loadInventory};
})();
