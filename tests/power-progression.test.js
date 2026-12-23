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

test('shared weapon bonus applied once at Bronze and in conditional preview',()=>{
 const c=setup('Bronze',0),d=c.window.confluenceEquipmentDerived;
 d.weaponProfiles=()=>[{name:'Axe',dice:'1d10',inventoryId:'axe'}];
 d.powerWeaponDamageBonus=id=>{assert.equal(id,'axe');return 3};
 d.resolve=()=>{throw Error('must not resolve equipment twice')};
 assert.match(c.v0496ResolveSectionText('hit',c.resolvedPowerModel('brute').text.hit,'brute'),/^5d10 \+ 2 \+ 3 damage/);
 assert.match(c.powerConditionalPreviews('brute')[0].text,/^5d10 \+ 2 \+ 1 \+ 3 damage/);
});

test('unarmed and natural attacks resolve as fallback weapon profiles',()=>{
 const c=setup('Iron',1);c.window.confluenceEquipmentDerived.weaponProfiles=()=>[];
 c.def=id=>id==='weapon:unarmed'?{name:'Unarmed',damage:'1d4'}:null;
 c.naturalAttacks=()=>[{weaponDefinition:{name:'Claw',damage:'1d6'}}];
 const hit=c.v0496ResolveSectionText('hit',fixture.text.hit,'brute');
 assert.match(hit,/Claw: 3d6 \+ 2 damage/);assert.match(hit,/Unarmed: 3d4 \+ 2 damage/);
});
test('off-hand weapon does not affect main-hand power damage or repeat effects',()=>{
 const c=setup('Iron',9);c.window.confluenceEquipmentDerived.weaponProfiles=()=>[{name:'Sword',dice:'1d6',equippedSlot:'off_hand'},{name:'Axe',dice:'1d10',equippedSlot:'main_hand'}];
 const hit=c.v0496ResolveSectionText('hit','4[W] + your Essence ability modifier damage. Unstoppable Force: push and prone.','brute');
 assert.match(hit,/4d10 \+ 2 damage/);assert.doesNotMatch(hit,/4d6/);assert.equal(hit.split('Unstoppable Force').length,2);
});

test('empty attack configuration is not a displayable attack',()=>{
 const c=setup('Iron',1);
 assert.equal(c.powerDisplayAttack({profile:{resolution:{attack:{}}},text:{effect:'Gain AC'}}),null);
 assert.equal(c.powerDisplayAttack({resolution:{attack:{defense:'  '}}}),null);
 assert.equal(c.powerDisplayAttack({resolution:{attack:{defense:'AC'}}}).defense,'AC');
 assert.equal(c.powerDisplayAttack({resolution:{attack:{},attacks:[{defense:'Will'}]}}).defense,'Will');
});
