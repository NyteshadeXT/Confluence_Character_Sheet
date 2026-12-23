const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../character/app.js'),'utf8');
const fixture=require('./fixtures/brute-strike.json');
function setup({stamina=5,mana=5,answers=[true,true],costs=fixture.costs,frequency='daily',choice='stamina'}={}){
 const p={...fixture,costs},state={powers:{brute:{}},loadout:{5:'brute'},resources:{stamina,mana,surges:2},combat:{dailyExpended:{},powerLog:[],round:1}};
 let saves=0;
 const ctx=vm.createContext({state,pdef:()=>p,resolvedPowerModel:()=>p,powerMeta:()=>({...p.classification,frequency}),powerFrequency:()=>frequency,powerAttackDefense:()=> 'AC',powerAttackBonus:()=>({total:5}),confirm:()=>answers.shift(),prompt:()=>choice,toast:()=>{},save:()=>saves++,render:()=>{}});
 for(const name of ['powerResourceCost','powerUseStatus','spendPowerCost','usePower','restoreDailyPowers']){
  const start=source.indexOf('function '+name+'('),end=source.indexOf('\nfunction ',start+10);
  assert.ok(start>=0,name);
  vm.runInContext(source.slice(start,end),ctx);
 }
 return {ctx,state,saves:()=>saves};
}
test('Reliable hit spends stamina and expends daily',()=>{const {ctx,state,saves}=setup();ctx.usePower('brute');assert.equal(state.resources.stamina,3);assert.equal(state.combat.dailyExpended.brute,true);assert.equal(state.combat.lastPowerUse.outcome,'hit');assert.equal(saves(),1);});
test('Reliable miss spends stamina without expending daily',()=>{const {ctx,state}=setup({answers:[true,false]});ctx.usePower('brute');assert.equal(state.resources.stamina,3);assert.equal(state.combat.dailyExpended.brute,undefined);assert.equal(state.combat.lastPowerUse.outcome,'miss');});
test('Cancel and insufficient resources do not spend or save',()=>{for(const options of [{answers:[false]},{stamina:1}]){const {ctx,state,saves}=setup(options);const before=state.resources.stamina;ctx.usePower('brute');assert.equal(state.resources.stamina,before);assert.equal(saves(),0);assert.equal(state.combat.powerLog.length,0);}});
test('Mandatory and flexible costs cannot double count available resources',()=>{const {ctx,state}=setup({stamina:2,mana:3,costs:[{resource:'stamina',amount:2},{resource:'either_mana_stamina',amount:2}]});assert.deepEqual(Array.from(ctx.powerUseStatus('brute').choices),['mana']);ctx.usePower('brute');assert.equal(state.resources.stamina,0);assert.equal(state.resources.mana,1);});
test('Daily restoration clears expended flag',()=>{const {ctx,state}=setup();ctx.usePower('brute');assert.equal(ctx.powerUseStatus('brute').ok,false);ctx.restoreDailyPowers();assert.equal(ctx.powerUseStatus('brute').ok,true);});
test('Explicit free costs override legacy resource defaults',()=>{const {ctx}=setup({frequency:'encounter',costs:[]});assert.equal(ctx.powerResourceCost('brute').length,0);});

test('compact combat cards use resource-aware activation',()=>{
 const start=source.indexOf('function compactCombatPowerCard('),end=source.indexOf('\nfunction ',start+10);
 const card=source.slice(start,end);
 assert.ok(card.includes('powerUseButton(id)'));
 assert.ok(!card.includes('data-mark-daily'));
 assert.ok(source.includes('b.dataset.usePower)usePower(b.dataset.usePower)'));
});
test('Reliable misses can repeat until resources are insufficient',()=>{
 const {ctx,state}=setup({stamina:4,answers:[true,false,true,false]});
 ctx.usePower('brute');ctx.usePower('brute');ctx.usePower('brute');
 assert.equal(state.resources.stamina,0);
 assert.equal(state.combat.dailyExpended.brute,undefined);
 assert.equal(state.combat.powerLog.length,2);
 assert.equal(ctx.powerUseStatus('brute').ok,false);
});

test('malformed costs render a diagnostic and prevent activation without spending',()=>{
 for(const costs of [[null],[{resource:'hp',amount:1}],[{resource:'stamina',amount:-1}],[{resource:'mana',amount:1.5}],[{resource:'mana',amount:null}],[{resource:'mana',amount:true}],[{resource:'mana',amount:Number.MAX_SAFE_INTEGER},{resource:'mana',amount:1}]]){
  const {ctx,state,saves}=setup({costs});assert.equal(ctx.powerResourceCost('brute')[0].resource,'invalid');assert.equal(ctx.powerUseStatus('brute').ok,false);ctx.usePower('brute');assert.equal(state.resources.stamina,5);assert.equal(state.resources.mana,5);assert.equal(saves(),0);
 }
});

test('attack defense resolves structured and legacy definitions',()=>{
 const start=source.indexOf('function powerAttackDefense('),end=source.indexOf('\nfunction ',start+10);
 for(const [p,expected] of [[{resolution:{attack:{defense:'Will'}},text:{attack:'Power Rank vs. AC'}},'Will'],[{resolution:{attack:{defense:'Defense'}},text:{attack:'Power Rank vs. AC'}},'AC'],[{text:{attack:'Power Rank vs. Reflex'}},'Reflex'],[{text:{attack:'Power Rank vs. Fortitude'}},'Fortitude'],[{},null]]){
  const ctx=vm.createContext({resolvedPowerModel:()=>p,pdef:()=>p});vm.runInContext(source.slice(start,end),ctx);assert.equal(ctx.powerAttackDefense('brute'),expected);
 }
});

test('connected characters without a power log still save and render after activation',()=>{
 for(const hit of [true,false]){const {ctx,state,saves}=setup({answers:[true,hit]});delete state.combat.powerLog;let renders=0;ctx.render=()=>renders++;ctx.usePower('brute');assert.equal(state.resources.stamina,3);assert.equal(!!state.combat.dailyExpended.brute,hit);assert.equal(state.combat.powerLog.length,1);assert.equal(saves(),1);assert.equal(renders,1);}
});
