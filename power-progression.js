/* Shared, deterministic Power Designer / character sheet progression resolver. */
(function(root){
'use strict';
const TIERS=['Iron','Bronze','Silver','Gold'];
const SECTIONS=['attack','hit','miss','effect','special','sustain'];
const clone=x=>structuredClone(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x||{},k);
const scalar=x=>typeof x==='string'||typeof x==='number'?String(x):'';
const DICE=/(?:\b\d+d\d+\b|\b\d+\[W\]|(?<!\w)\[W\])/i;
const TERM='(?:\\d+d\\d+|\\d*\\[W\\]|\\d+|(?:your\\s+)?(?:Essence ability|chosen ability|Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\\s+modifier|(?:your\\s+)?Power Rank)';
const FORMULA=new RegExp(DICE.source+'(?:\\s*[+−-]\\s*'+TERM+')*','i');
const TYPES='acid|bleed|bludgeoning|cold|electricity|fire|force|holy|lightning|mental|necrotic|physical|piercing|poison|psychic|radiant|slashing|sonic|spirit|thunder|unholy|void|vitality';
const DAMAGE=new RegExp('('+FORMULA.source+')(\\s+)(?:('+TYPES+')\\s+)?damage\\b','gi');
function expressions(p,tier,rank){
 const index=TIERS.indexOf(tier),seen=new Set(),out=[];
 for(const [i,t] of TIERS.entries()){
  if(i>index)break;
  const legacy=p.rank_expressions?.[t], structured=p.tier_progression?.find?.(x=>x.tier===t)?.rank_expressions;
  for(const ex of [...(Array.isArray(structured)?structured:[]),...(Array.isArray(legacy)?legacy:[])].filter(x=>Number.isFinite(Number(x.rank))&&Number(x.rank)<=(i===index?Number(rank):9)).sort((a,b)=>Number(a.rank)-Number(b.rank))){
   const key=JSON.stringify([t,Number(ex.rank),ex.name||'',ex.effect||ex.description||'',ex.operations||[]]);
   if(!seen.has(key)){seen.add(key);out.push({...ex,tier:t});}
  }
 }
 return out;
}
function sectionRaw(p,s){
 if(own(p.text,s))return p.text[s];
 const r=p.profile?.resolution||p.resolution||{};
 return p[s+'_text']??({attack:r.attack?.defense?'Power Attack vs. '+r.attack.defense:r.attacks?.[0]?.defense?'Power Attack vs. '+r.attacks[0].defense:'',hit:r.hit,miss:r.miss,effect:p.profile?.effects??p.effects,special:p.special_rules})[s]??'';
}
function defaultText(v){
 if(v==null)return '';
 if(Array.isArray(v))return v.map(defaultText).filter(Boolean).join('; ');
 if(typeof v==='object')return v.text??[v.amount,v.damage_type,v.type?.replaceAll('_',' ')].filter(x=>x!=null).join(' ');
 return String(v);
}
function section(p,s,format=defaultText){return format(sectionRaw(p,s))||'';}
// Inherent Power-specific accuracy, independent of tier and rank expressions.
function baseAttackBonus(p){return Number.isSafeInteger(p?.base_attack_bonus)?p.base_attack_bonus:0;}
function parseBaseAttackBonus(value){
 const text=String(value??'').trim();
 if(!text)return 0;
 if(!/^[+-]?\d+$/.test(text)||!Number.isSafeInteger(Number(text)))throw new Error('Base Attack Bonus must be a whole number.');
 return Number(text);
}
function range(p){return p.attack_type_range??p.targeting?.range?.origin??p.range??'';}
function target(p){return p.target??p.targeting?.target?.selector??'';}
function normalizedResource(r){r=String(r||'').trim().toLowerCase().replaceAll(' ','_');return ({mana_or_stamina:'either_mana_stamina',stamina_or_mana:'either_mana_stamina',healing_surge:'surges',healing_surges:'surges'})[r]||r;}
function costs(p){
 if(Array.isArray(p.costs))return clone(p.costs);
 const freq=String(p.classification?.frequency??p.slot?.frequency??p.cooldown??'').toLowerCase(),raw=p.classification?.traits??p.classification?.keywords??p.traits??[];
 const traits=(Array.isArray(raw)?raw:String(raw).split(',')).map(t=>String(t).trim().toLowerCase());
 const martial=traits.includes('martial'),magic=traits.some(t=>['arcane','divine','implement','primal','psionic'].includes(t));
 return ['encounter','resource'].includes(freq)?[{resource:martial?(magic?'either_mana_stamina':'stamina'):'mana',amount:1}]:[];
}
function costLabel(p){
 const totals=new Map();
 for(const c of costs(p).filter(c=>c?.consumed!==false)){
  const r=normalizedResource(c?.resource),a=Number(c?.amount);
  if(!['mana','stamina','surges','either_mana_stamina'].includes(r)||c?.amount==null||c.amount===''||typeof c.amount==='boolean'||!Number.isSafeInteger(a)||a<0)return 'Invalid resource cost';
  totals.set(r,(totals.get(r)||0)+a);
 }
 return [...totals].filter(([,a])=>a>0).map(([r,a])=>a+' '+({mana:'Mana',stamina:'Stamina',surges:'Healing Surge',either_mana_stamina:'Mana or Stamina'})[r]).join(' + ')||'No resource cost';
}
function parseCost(s){
 s=String(s??'').trim();
 if(/^(none|free|0)$/i.test(s))return {clear:true};
 const m=s.match(/^(mana|stamina|surges|healing surges?|mana or stamina|stamina or mana)\s+([+-]?\d+)$/i);
 if(!m||!Number.isSafeInteger(Number(m[2])))return null;
 return {resource:normalizedResource(m[1]),amount:Number(m[2]),relative:/^[+-]/.test(m[2])};
}
function requirement(op){return [op.requirement,op.condition,op.trigger].filter(Boolean).map((x,i)=>typeof x==='string'?x:JSON.stringify(x)).join(' · ');}
function conditional(op){return Boolean(op.requirement||op.condition||op.trigger);}
function put(p,s,value){p.text??={};p.text[s]=value;}
function namedSpans(text){
 // Explicit Markdown or plain line-leading named headings only; stop at the next heading.
 const hits=[];const re=/\*\*([^*\n]+?)\*\*:?|(?:^|\n)[ \t]*(?:[-•][ \t]+)?([\p{L}][\p{L}\p{N} '\-]{0,60}):(?=\s|$)/gu;
 for(const m of text.matchAll(re)){const name=(m[1]||m[2]).replace(/:$/,'').trim();hits.push({name,start:m.index,body:m.index+m[0].length});}
 return hits.map((x,i)=>({...x,end:hits[i+1]?.start??text.length}));
}
function apply(p,op,ctx={}){
 const fmt=ctx.format||defaultText, s=String(op.section||op.target_section||'').toLowerCase();
 const val=String(op.value??op.replace??''),fail=message=>({ok:false,message}),ok=()=>({ok:true});
 const current=()=>section(p,s,fmt);
 function mutate(fn){if(!SECTIONS.includes(s))return fail('Choose a valid text section.');const before=current(),after=fn(before);if(after==null)return fail('Replacement text was not found in '+s+'.');put(p,s,after);return ok();}
 function findReplace(before,find,replacement,all=false){if(!find||!before.includes(find))return null;return all?before.split(find).join(replacement):before.replace(find,()=>replacement);}
 if(op.operation==='modify'&&op.target==='power_attack'){
  const amount=Number(op.amount);if(!Number.isSafeInteger(amount))return fail('Attack bonus must be a whole number.');
  p.rank_attack_bonus=(p.rank_attack_bonus||0)+amount;return ok();
 }
 if(op.operation==='replace'&&op.target==='resource_cost'){
  const c=parseCost(val);if(!c)return fail('Invalid resource cost.');
  if(c.clear){p.costs=costs(p).filter(x=>x?.consumed===false);return ok();}
  const existing=costs(p),match=x=>x?.consumed!==false&&normalizedResource(x?.resource)===c.resource;
  const prior=existing.filter(match).reduce((n,x)=>n+Number(x.amount),0),amount=Math.max(0,c.relative?prior+c.amount:c.amount);
  if(!Number.isSafeInteger(amount))return fail('Invalid resource amount.');
  p.costs=[...existing.filter(x=>!match(x)),...(amount?[{resource:c.resource,amount}]:[])];return ok();
 }
 if(op.operation==='replace'&&op.target==='target'){if(!val.trim())return fail('Target is required.');p.target=val;if(p.targeting?.target&&typeof p.targeting.target==='object')p.targeting.target.selector=val;return ok();}
 if((op.operation==='replace'&&op.target==='range')||op.find==='__CURRENT_RANGE__'){
  if(!val.trim())return fail('Range is required.');
  const old=range(p);p.attack_type_range=val;
  if(p.targeting?.range&&typeof p.targeting.range==='object')p.targeting.range.origin=val;
  const a=section(p,'attack',fmt);if(old&&typeof old==='string'&&a.includes(old))put(p,'attack',a.replace(old,()=>val));
  return ok();
 }
 if(op.operation==='replace'&&op.target==='damage_type'){
  if(!val.trim())return fail('Damage type is required.');
  let found=false;
  for(const k of ['hit','miss','effect']){
   const before=section(p,k,fmt),after=before.replace(DAMAGE,(_,f,space)=>{found=true;return f+space+val+' damage';});
   if(after!==before)put(p,k,after);
  }
  if(!found)return fail('No supported damage formula was found in Hit, Miss or Effect.');
  p.rank_damage_type=val;return ok();
 }
 if(op.operation==='add_damage_modifier'){
  if(!val.trim())return fail('Damage modifier is required.');
  return mutate(before=>{const m=before.match(FORMULA);if(!m)return null;return before.slice(0,m.index)+m[0]+' + '+val+before.slice(m.index+m[0].length);});
 }
 if(op.operation==='replace_text_once')return mutate(before=>findReplace(before,String(op.find??''),String(op.replace??'')));
 if(op.operation==='replace_text'){
  if(op.find==='__CURRENT_DAMAGE_DICE__'&&val.includes('|')){
   const [name,find,...rest]=val.split('|').map(x=>x.trim());
   return apply(p,{operation:'replace_text_once',section:name.toLowerCase(),find,replace:rest.join('|').trim()},ctx);
  }
  if(op.find==='__CURRENT_DAMAGE_DICE__'||op.find==='__CURRENT_DAMAGE_FORMULA__')return mutate(before=>{
   const m=before.match(op.find==='__CURRENT_DAMAGE_DICE__'?DICE:FORMULA);return m?before.slice(0,m.index)+val+before.slice(m.index+m[0].length):null;
  });
  if(op.find!=null)return mutate(before=>findReplace(before,String(op.find),String(op.replace??''),true));
  return mutate(()=>val);
 }
 if(op.operation==='append_text'||op.operation==='prepend_text'){
  const addition=String(op.value??op.text??'').trim();if(!addition)return fail('Effect text is required.');
  const label=ctx.label&&op.operation==='append_text'&&!addition.startsWith('**')?'**'+ctx.label+':** ':'';
  return mutate(before=>(op.operation==='append_text'?[before,label+addition]:[addition,before]).filter(Boolean).join('\n\n'));
 }
 if(op.operation==='modify_named_effect'||op.operation==='enhance_named_effect'){
  const name=String(op.effect_name||'').trim().toLowerCase(),matches=[];
  for(const k of SECTIONS){const text=section(p,k,fmt);for(const span of namedSpans(text))if(span.name.toLowerCase()===name)matches.push({k,text,...span});}
  if(matches.length!==1)return fail(matches.length?'Named effect is ambiguous.':'Named effect was not found: '+op.effect_name);
  const m=matches[0],body=m.text.slice(m.body,m.end);let revised;
  if(op.operation==='modify_named_effect')revised=findReplace(body,String(op.find??''),String(op.replace??''));
  else revised=body.trimEnd()+' '+val+body.slice(body.trimEnd().length);
  if(revised==null)return fail('Value was not found within named effect '+op.effect_name+'.');
  put(p,m.k,m.text.slice(0,m.body)+revised+m.text.slice(m.end));return ok();
 }
 if(ctx.legacy){ctx.legacy(p,op);return {ok:true,legacy:true};}
 if(op.path&&['modify','add'].includes(op.operation)){
  const walk=(node,path)=>path.split('.').filter(Boolean).reduce((v,k)=>v?.[k],node);
  const set=(node,path,value)=>{const keys=path.split('.');const host=walk(node,keys.slice(0,-1).join('.'));if(host&&typeof host==='object')host[keys.at(-1)]=clone(value);};
  const find=(node,id)=>{if(!node||typeof node!=='object')return null;if(node.id===id)return node;for(const v of Object.values(node)){const f=find(v,id);if(f)return f;}return null;};
  if(op.operation==='modify'){const m=op.path.match(/^(.*?)\[(.*?)\](?:\.(.*))?$/);if(m){const node=find(walk(p,m[1].replace(/\.\*$/,'')),m[2]);if(node&&m[3])set(node,m[3],op.value);}else set(p,op.path,op.value);}
  else{const node=walk(p,op.path);if(Array.isArray(node)&&op.effect)node.push(clone(op.effect));}
  return {ok:true,legacy:true};
 }
 return fail('Unsupported legacy operation: '+op.operation);
}
// A conditional append is a rider, not a second copy of the whole section.
 // Compare the final, cumulative texts so later unconditional rank effects are
 // still reflected in both branches. Paragraphs preserve multi-line rules.
function paragraphs(text){return String(text||'').split(/\n[ \t]*\n+/).filter(x=>x.trim());}
function conditionalTextChange(section,before,after,ops){
 const fullReplacement=ops.some(op=>op.operation==='replace_text'&&op.find==null);
 if(fullReplacement)return {section,kind:'replacement',text:after||'No rule applies.'};
 const original=paragraphs(before),resolved=paragraphs(after);
 if(ops.length&&ops.every(op=>['append_text','prepend_text'].includes(op.operation))){
  let i=0;const extra=[];
  for(const part of resolved){if(i<original.length&&part===original[i])i++;else extra.push(part);}
  if(i===original.length&&extra.length)return {section,kind:'addition',text:extra.join('\n\n')};
 }
 // Narrow named changes to their named spans when the rest is unchanged,
 // including named headings authored on adjacent lines rather than paragraphs.
 if(ops.length&&ops.every(op=>['modify_named_effect','enhance_named_effect'].includes(op.operation))){
  const names=new Set(ops.map(op=>String(op.effect_name||'').trim().toLowerCase()));
  function parts(text){
   const matches=namedSpans(text).filter(x=>names.has(x.name.toLowerCase()));
   const selected=matches.map(x=>text.slice(x.start,x.end).trim());
   let rest=text;for(const x of [...matches].reverse())rest=rest.slice(0,x.start)+rest.slice(x.end);
   return {selected,rest};
  }
  const a=parts(before),b=parts(after);
  if(a.selected.length&&a.selected.length===b.selected.length&&a.rest===b.rest){
   const changed=a.selected.map((value,i)=>({value,next:b.selected[i]})).filter(x=>x.value!==x.next);
   if(changed.length)return {section,kind:'modification',replaces:changed.map(x=>x.value).join('\n\n'),text:changed.map(x=>x.next).join('\n\n')};
  }
 }
 // Preserve complete changed rules, not ambiguous word-level diffs. Remove
 // only unchanged leading/trailing paragraphs; never discard a changed rule.
 let first=0,last=0;
 while(first<original.length&&first<resolved.length&&original[first]===resolved[first])first++;
 while(last<original.length-first&&last<resolved.length-first&&original[original.length-1-last]===resolved[resolved.length-1-last])last++;
 // Pure additive damage modifiers already show the resolved conditional formula.
 // Do not repeat the base damage as a replaced rule. Mixed changes still need
 // their replacement context, especially if a text or named effect is altered.
 const damageModifierOnly=ops.length>0&&ops.every(op=>op.operation==='add_damage_modifier');
 return {section,kind:'modification',...(damageModifierOnly?{}:{replaces:original.slice(first,original.length-last).join('\n\n')}),text:resolved.slice(first,resolved.length-last).join('\n\n')||'Remove this rule.'};
}
function conditionalLabel(change,label){
 return label+({addition:' — additional effect',replacement:' — replacement',modification:' — conditional modification',adjustment:' — conditional adjustment'}[change.kind]||'');
}
function resolve(source,tier,rank,ctx={}){
 const list=expressions(source,tier,rank), conditions=new Map();
 for(const ex of list)for(const op of ex.operations||[])if(conditional(op))conditions.set(requirement(op),true);
 function run(active){
  const model=clone(source),diagnostics=[],conditionalOps={};model.resolved_rank_effects=[];model.rank_attack_bonus=0;
  for(const ex of list){
   const ops=ex.operations||[];
   if(!ops.length){
    if(ctx.legacyExpression)ctx.legacyExpression(model,ex);
    else {const rule=String(ex.effect||ex.description||'');const match=rule.match(/damage\s+(?:increases|changes|becomes)\s+(?:to\s+)?/i);if(match){const dice=rule.slice(match.index+match[0].length).match(FORMULA);if(dice?.index===0)apply(model,{operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_FORMULA__',replace:dice[0]},ctx);}}
   }
   for(const [index,op] of ops.entries()){
    if(conditional(op)&&requirement(op)!==active)continue;
    const tracked=conditional(op),before=tracked?SECTIONS.map(s=>section(model,s,ctx.format)):null;
    const result=apply(model,op,{...ctx,label:ex.name||'Rank '+ex.rank});
    if(tracked&&result.ok)for(const [i,s] of SECTIONS.entries())if(before[i]!==section(model,s,ctx.format))(conditionalOps[s]??=[]).push(op);
    if(!result.ok)diagnostics.push({tier:ex.tier,rank:ex.rank,index,requirement:requirement(op),message:result.message});
   }
   model.resolved_rank_effects.push({type:'rank_expression',tier:ex.tier,rank:ex.rank,name:ex.name||'Rank '+ex.rank,text:ex.effect||ex.description||''});
  }
  return {model,diagnostics,conditionalOps};
 }
 const base=run(null),alternatives=[];
 for(const req of conditions.keys()){
  const alt=run(req),changes=[];
  for(const s of SECTIONS){const before=section(base.model,s,ctx.format),after=section(alt.model,s,ctx.format);if(before!==after)changes.push(conditionalTextChange(s,before,after,alt.conditionalOps[s]||[]));}
  for(const [s,get] of [['range',range],['target',target],['cost',costLabel],['attack_bonus',p=>p.rank_attack_bonus]]){
   const before=get(base.model),after=get(alt.model);if(JSON.stringify(before)!==JSON.stringify(after))changes.push({section:s,kind:s==='attack_bonus'?'adjustment':'replacement',text:s==='attack_bonus'?((after-before>=0?'+':'')+(after-before)+' additional attack bonus'):scalar(after)||defaultText(after)});
  }
  if(changes.length)alternatives.push({requirement:req,changes});
  base.diagnostics.push(...alt.diagnostics.filter(d=>d.requirement===req));
 }
 return {model:base.model,diagnostics:base.diagnostics,alternatives,list};
}
function validate(type,value){
 const v=String(value??'').trim();
 if(!v)return 'Enter a value.';
 const parts=v.split('|').map(x=>x.trim());
 if(type==='add_attack_bonus'&&(!/^[+-]?\d+$/.test(v)||!Number.isSafeInteger(Number(v))))return 'Enter a whole-number attack bonus.';
 if(type==='replace_damage_dice'&&!/^(?:\d+d\d+|\d*\[W\])$/i.test(v))return 'Enter dice, e.g. 2d8 or 3[W].';
 if(type==='replace_damage_formula'&&!new RegExp('^'+FORMULA.source+'$','i').test(v))return 'Enter a dice formula, without the damage type or word damage.';
 if(type==='change_damage_type'&&!new RegExp('^(?:'+TYPES+')$','i').test(v))return 'Enter a supported damage type, e.g. psychic.';
 if(type==='change_cost'&&!parseCost(v))return 'Enter Mana 2, Stamina -1, Healing Surge 1, or Free.';
 if(type==='modify_text_value'&&(parts.length!==3||!SECTIONS.includes(parts[0].toLowerCase())||!parts[1]))return 'Select a section and enter exact text to find and its replacement.';
 if(type==='modify_existing_effect'&&(parts.length!==3||!parts[0]||!parts[1]))return 'Enter a named effect and exact text to find.';
 if(type==='enhance_existing_effect'&&(parts.length<2||!parts[0]||!parts.slice(1).join('|').trim()))return 'Enter a named effect and the additional rule.';
 return '';
}
const api={TIERS,SECTIONS,expressions,section,range,target,costs,costLabel,apply,resolve,validate,conditional,conditionalLabel,defaultText,parseCost,baseAttackBonus,parseBaseAttackBonus};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.ConfluencePowerProgression=api;
})(globalThis);
