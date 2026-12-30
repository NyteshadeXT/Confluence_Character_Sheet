const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('character/power-sandbox.html','utf8');
const fixture=require('./fixtures/brute-strike.json');
function runtime(){
 const nodes=new Map(),messages=[],listeners={},parent={postMessage:m=>messages.push(m)};
 function node(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',hidden:false,value:({sandboxView:'both',sandboxRoll:'10',sandboxOutcome:'miss',sandboxResource:'stamina'})[id]||'',classList:{add(){},remove(){}},addEventListener(){},add(){},contains(){return true;}});return nodes.get(id);}
 const ctx=vm.createContext({console,URL,URLSearchParams,structuredClone,document:{referrer:'https://confluence.test/',getElementById:node,addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]},parent,location:{search:''},localStorage:{getItem(){throw Error('Storage access forbidden')},setItem(){throw Error('Storage write forbidden')}},fetch(){throw Error('Network access forbidden')},setTimeout(){},clearTimeout(){},Option:function(){},confirm(){throw Error('Unexpected prompt')},prompt(){throw Error('Unexpected prompt')},addEventListener:(type,fn)=>listeners[type]=fn});
 vm.runInContext('window=globalThis',ctx);
 for(const [,src] of html.matchAll(/<script src="([^"]+)"/g))vm.runInContext(fs.readFileSync(src.slice(1).split('?')[0],'utf8'),ctx,{filename:src});
 function run(draft=fixture,profile={},saved=fixture){
  listeners.message({source:parent,origin:'https://confluence.test',data:{type:'confluence-sandbox-run',draft,saved,profile:{powerTier:'Iron',powerRank:6,essenceTier:'Iron',essenceRank:6,characterTier:'Iron',characterRank:6,sourceAbility:'Strength',chosenAbility:'Automatic',Str:16,Dex:12,Con:14,Int:10,Wis:10,Cha:10,weaponDice:'1d10',weaponBonus:2,attackBonus:1,mana:5,stamina:5,surges:2,...profile}}});
  assert.equal(messages.filter(m=>m.type==='confluence-sandbox-result').at(-1)?.ok,true,node('sandboxStatus').textContent);
 }
 return {ctx,node,run,messages,eval:s=>vm.runInContext(s,ctx)};
}
test('sandbox loads full real runtime and renders both cards, structured math and all milestones',()=>{
 const r=runtime();r.run();assert.match(r.node('sandboxCards').innerHTML,/Brute Strike/);assert.match(r.node('sandboxCards').innerHTML,/d10/);assert.match(r.node('sandboxMilestones').innerHTML,/Iron 9/);
 assert.equal(r.eval('powerAttackBonus("sandbox-power").modifierResolution.total'),1);
 assert.match(r.node('sandboxComparison').innerHTML,/No differences/);
});
test('Reliable miss spends resources, hit expends daily, blocked repeat, rest restores and reset is disposable',async()=>{
 const r=runtime();r.run();r.node('sandboxActivate').onclick();assert.equal(r.eval('state.resources.stamina'),3);assert.equal(r.eval('state.combat.dailyExpended["sandbox-power"]'),undefined);assert.equal(r.eval('state.combat.lastPowerUse.roll'),10);
 r.node('sandboxOutcome').value='hit';r.node('sandboxActivate').onclick();assert.equal(r.eval('state.resources.stamina'),1);assert.equal(r.eval('state.combat.dailyExpended["sandbox-power"]'),true);assert.equal(r.node('sandboxActivate').disabled,true);r.node('sandboxActivate').onclick();assert.equal(r.eval('state.resources.stamina'),1);
 await r.node('sandboxRest').onclick();assert.equal(r.eval('state.resources.stamina'),5);assert.equal(r.eval('state.combat.dailyExpended["sandbox-power"]'),undefined);
 r.node('sandboxReset').onclick();assert.equal(r.eval('state.combat.powerLog.length'),0);
});
test('draft comparison, depleted resources and new unsaved Power',()=>{
 const r=runtime();const d=structuredClone(fixture);d.text.hit='2d6 fire damage.';d.rank_expressions={};d.tier_progression=[];r.run(d,{stamina:0});assert.match(r.node('sandboxComparison').innerHTML,/2d6 fire damage/);assert.equal(r.node('sandboxActivate').disabled,true);r.run(d,{},null);assert.match(r.node('sandboxComparison').innerHTML,/No saved baseline/);
});
test('isolated runtime excludes auth and backend bootstrap; Studio frame grants scripts only',()=>{
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/neon-config|confluence-auth|confluence-api|item-runtime/);
 assert.match(fs.readFileSync('content-studio-power-sandbox.js','utf8'),/setAttribute\('sandbox','allow-scripts'\)/);
});

test('sandbox Full and Combat cards and conditional inspector show only Command rider',()=>{
 const r=runtime(),p=require('./fixtures/command-iron6.json');r.run(p,{},p);
 const cards=r.node('sandboxCards').innerHTML,conditions=r.node('sandboxConditions').innerHTML;
 assert.equal(cards.split('The target is dazed').length-1,2);
 assert.match(cards,/Hit — additional effect/);
 assert.match(conditions,/Crushing Authority/);assert.doesNotMatch(conditions,/The target is dazed|The target falls prone|slide the target/);
 assert.equal(r.node('sandboxActivate').disabled,false);
});

test('sandbox shows conditional Brute Strike damage without repeating the base formula',()=>{
 const r=runtime();r.run(fixture,{powerRank:3});
 assert.match(r.node('sandboxCards').innerHTML,/Hit — conditional modification/);
 assert.match(r.node('sandboxConditions').innerHTML,/Hit — conditional modification/);
 assert.doesNotMatch(r.node('sandboxCards').innerHTML,/Replaces only/);
 assert.doesNotMatch(r.node('sandboxConditions').innerHTML,/Replaces only/);
});

test('Encounter utility Power is labeled Encounter and uses the existing resource-funded activation',()=>{
 const r=runtime(),p={...structuredClone(fixture),classification:{frequency:'encounter',traits:['divine']},slot:{index:2,frequency:'Encounter'},costs:[{resource:'mana',amount:1}],text:{effect:'Empower your next attack.'},rank_expressions:{}};
 r.run(p);
 assert.match(r.node('sandboxCards').innerHTML,/ENCOUNTER/);
 assert.doesNotMatch(r.node('sandboxCards').innerHTML,/RESOURCE POWER/);
 r.node('sandboxActivate').onclick();assert.equal(r.eval('state.resources.mana'),4);
 r.node('sandboxActivate').onclick();assert.equal(r.eval('state.resources.mana'),3);
 assert.equal(r.node('sandboxActivate').disabled,false);
});

test('Exacting Strike base accuracy applies once at every rank, and stacks with unconditional rank and equipment bonuses',()=>{
 const r=runtime(),p={...structuredClone(fixture),name:'Exacting Strike',base_attack_bonus:0,classification:{frequency:'at_will',traits:['martial']},slot:{index:1,frequency:'At-Will'},costs:[],text:{attack:'Power Rank vs. AC',hit:'1[W] + your Essence ability modifier damage.'},rank_expressions:{Iron:[{rank:3,operations:[{operation:'modify',target:'power_attack',amount:1},{operation:'modify',target:'power_attack',amount:5,requirement:'Bloodied'}]}]}};
 for(const [powerTier,powerRank] of [['Iron',1],['Iron',3],['Iron',9],['Bronze',0]]){
  const profile={powerTier,powerRank},id='"sandbox-power"';r.run(p,profile,p);
  const baseline=r.eval('powerAttackBonus('+id+').total');
  for(const bonus of [2,-2]){
   const draft={...p,base_attack_bonus:bonus};r.run(draft,profile,p);
   const actual=r.eval('powerAttackBonus('+id+')');
   assert.equal(actual.total,baseline+bonus);assert.equal(actual.baseAttackBonus,bonus);
   assert.equal(actual.rankExpressionBonus,powerRank===1?0:1);assert.equal(actual.modifierResolution.total,1);
   assert.match(r.node('sandboxCards').innerHTML,/Base Attack Bonus/);
   assert.match(r.node('sandboxComparison').innerHTML,/Base attack bonus/);
   r.node('sandboxActivate').onclick();assert.equal(r.eval('state.combat.lastPowerUse.total'),10+actual.total);
  }
 }
});
