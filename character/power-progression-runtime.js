/* Shared rank resolver. Keep condition/trigger rules player-adjudicated. */
const powerProgression=window.ConfluencePowerProgression;
function resolvedProgression(id){
 const source=pdef(id),owned=state.powers[id];if(!source)return null;
 return powerProgression.resolve(source,owned?.tier||'Iron',owned?.rank??0,{
  format:asText
 });
}
v0496PowerExpressionList=function(id){const p=pdef(id),cp=state.powers[id];return p&&cp?powerProgression.expressions(p,cp.tier||'Iron',cp.rank):[];};
resolvedPowerModel=function(id){return resolvedProgression(id)?.model||null;};
rankExpressionAttackBonus=function(id){
 return v0496PowerExpressionList(id).flatMap(ex=>ex.operations||[])
  .filter(op=>op.operation==='modify'&&op.target==='power_attack'&&!powerProgression.conditional(op)&&Number.isSafeInteger(Number(op.amount)))
  .reduce((sum,op)=>sum+Number(op.amount),0);
};
const powerRankSectionLabels={attack:'Attack',hit:'Hit',miss:'Miss',effect:'Effect',special:'Special',sustain:'Sustain',range:'Range',target:'Target',cost:'Resource Cost',attack_bonus:'Attack Bonus'};
powerConditionalPreviews=function(id){
 return (resolvedProgression(id)?.alternatives||[]).flatMap(a=>a.changes.map(c=>({
  requirement:a.requirement,section:c.section,text:powerProgression.SECTIONS.includes(c.section)?v0496ResolveSectionText(c.section,c.text,id):c.text
 })));
};
powerSections=function(p,id){
 const normal=powerProgression.SECTIONS.map(s=>[s,powerProgression.section(p,s,asText)]).filter(([,v])=>v.trim()).map(([s,v])=>
  `<div class="power-text-section ${s==='sustain'?'special':s}"><b>${powerRankSectionLabels[s]}</b>${formatPowerRichText(v0496ResolveSectionText(s,v,id),id)}</div>`).join('');
 const conditional=powerConditionalPreviews(id).map(x=>
  `<div class="power-text-section"><b>Requirement / Trigger — ${v0496Esc(x.requirement)} · ${powerRankSectionLabels[x.section]}</b>${formatPowerRichText(x.text,id)}${x.section==='cost'||x.section==='attack_bonus'?'<div class="small">Conditional adjustment — resolve at the table.</div>':''}</div>`).join('');
 return normal+conditional;
};
// Suppress source damage-type mapping if an explicit reached rank operation superseded it.
const resolveDamageBeforeRankType=v0496ResolveDamageText;
v0496ResolveDamageText=function(text,id){
 const model=resolvedPowerModel(id);
 if(model?.rank_damage_type)return String(text||'').replace(/\s*The damage type is determined by the Essence that unlocked this power:[\s\S]*$/i,'').trim();
 return resolveDamageBeforeRankType(text,id);
};
