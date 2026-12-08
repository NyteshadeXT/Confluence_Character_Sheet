/* Pure modifier resolution. Inputs remain immutable; lifecycle is owned by the caller. */
(function(root){
const types=new Set(['item','enhancement','power','condition','circumstance','untyped']);
const norm=x=>String(x??'').trim().toLowerCase();
function resolve(entries,context){
 const targets=new Set([context.target,...(context.aliases||[])].map(norm));
 const groups=new Map(),applied=[],suppressed=[],excluded=[],seen=new Set();
 for(const m of entries||[]){
  const type=norm(m.type),value=m.value,target=norm(m.target);
  if(!types.has(type)||typeof value!=='number'||!Number.isFinite(value)||!targets.has(target)||m.expired||m.active===false||(m.weaponId&&m.weaponId!==context.weaponId)||(m.equipmentId&&!(context.equipmentIds||[]).includes(m.equipmentId))){excluded.push(m);continue}
  if(type==='condition'&&!m.conditionId){excluded.push(m);continue}
  if(type==='enhancement'&&!m.equipmentId){excluded.push(m);continue}
  const identity=m.id==null?null:JSON.stringify([m.id,type,m.equipmentId||'',m.conditionId||'']);
  if(identity!==null&&seen.has(identity)){excluded.push(m);continue}
  if(identity!==null)seen.add(identity);
  if(type==='untyped'){applied.push(m);continue}
  const scope=type==='enhancement'?m.equipmentId:type==='condition'?norm(m.conditionId):'character';
  const key=JSON.stringify([type,scope,value<0?'penalty':'bonus']);
  const old=groups.get(key);
  if(!old||(value<0?value<old.value:value>old.value)){if(old)suppressed.push(old);groups.set(key,m)}else suppressed.push(m);
 }
 applied.push(...groups.values());
 return {total:applied.reduce((sum,m)=>sum+m.value,0),applied,suppressed,excluded};
}
root.ConfluenceModifierResolver={resolve};
})(globalThis);
