const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const fixture=require('./fixtures/brute-strike.json');
const source=fs.readFileSync(path.join(__dirname,'../character/v0496.js'),'utf8');
function setup(tier,rank){
 const ctx=vm.createContext({state:{powers:{brute:{tier,rank}},equipment:[]},pdef:()=>fixture,clone:x=>JSON.parse(JSON.stringify(x)),activeExpressions:()=>[],applyExpressionOperation:()=>{},resolvedPowerModel:()=>{},resolvedPowerCard:()=>'',powerSections:()=>'',window:{confluenceEquipmentDerived:{weaponProfiles:()=>[{name:'Battle Axe',dice:'1d10'}]}},sourceEssenceForPower:()=>null,asText:String,replaceModifierReferences:t=>t.replace(/your Essence ability modifier/g,'2').replace(/Constitution modifier/g,'1')});
 vm.runInContext(source,ctx);
 return ctx;
}
for(const [tier,rank,dice] of [['Iron',1,3],['Iron',3,3],['Iron',6,4],['Iron',9,4],['Bronze',0,5]]){
 test(tier+' '+rank+' base and conditional damage',()=>{
  const c=setup(tier,rank),m=c.resolvedPowerModel('brute');
  assert.match(m.text.hit,new RegExp('^'+dice+'\\[W\\]'));
  assert.doesNotMatch(m.text.hit,/Constitution/);
  assert.match(c.v0496ResolveSectionText('hit',m.text.hit,'brute'),new RegExp('^'+dice+'d10 \\+ 2'));
  const previews=c.powerConditionalPreviews('brute');
  assert.equal(previews.length,rank>=3||tier==='Bronze'?1:0);
  if(previews.length){assert.equal(previews[0].requirement,'Bloodied');assert.match(previews[0].text,new RegExp('^'+dice+'d10 \\+ 2 \\+ 1'));}
  assert.equal(m.costs[0].amount,2);
 });
}
test('weapon dice multiplication excludes fixed modifiers',()=>{
 const c=setup('Iron',1);
 assert.equal(c.resolveWeaponDiceText('3[W] + 2 damage','2d6'),'6d6 + 2 damage');
});
test('Brute Strike fixture has editor slot and runtime attack metadata',()=>{
 assert.equal(fixture.slot.index,5);
 assert.equal(fixture.resolution.attack.defense,'AC');
 assert.equal(fixture.activation.action_type,'Standard Action');
 assert.equal(fixture.classification.dungeon_resonance,'Escalating');
});
test('weapon swap and fixed equipment bonus resolve without multiplication',()=>{
 const c=setup('Iron',1);
 c.window.confluenceEquipmentDerived.weaponProfiles=()=>[{name:'Short Sword',dice:'1d6',inventoryId:'sword'}];
 c.window.confluenceEquipmentDerived.resolve=(target,id)=>({total:target==='weapon.damage'&&id==='sword'?2:0});
 assert.equal(c.v0496ResolveSectionText('hit',fixture.text.hit,'brute'),'3d6 + 2 + 2 damage.');
});
