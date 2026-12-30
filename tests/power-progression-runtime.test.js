const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
function runtime(power,rank=6,tier='Iron'){
 const ctx=vm.createContext({structuredClone,state:{powers:{p:{rank,tier}},equipment:[]},pdef:()=>power,clone:structuredClone,activeExpressions:()=>[],applyExpressionOperation:()=>{},resolvedPowerModel:()=>{},resolvedPowerCard:()=>'',powerSections:()=>'',rankExpressionAttackBonus:()=>0,sourceEssenceForPower:()=>null,asText:v=>String(v??''),replaceModifierReferences:t=>String(t).replace(/your Essence ability modifier/g,'2').replace(/Constitution modifier/g,'1'),powerAttackBonus:()=>({total:8}),signed:n=>'+'+n,formatPowerRichText:s=>s});
 vm.runInContext('window=globalThis;window.confluenceEquipmentDerived={weaponProfiles:()=>[{name:"Axe",dice:"1d10",inventoryId:"axe"}],powerWeaponDamageBonus:()=>2}',ctx);
 for(const file of ['power-progression.js','character/v0496.js','character/power-progression-runtime.js'])vm.runInContext(read(file),ctx);
 return ctx;
}
test('actual runtime integration resolves cumulative Brute Strike, weapon bonus once, conditional hit only as alternative',()=>{
 const c=runtime(require('./fixtures/brute-strike.json'),0,'Bronze'),m=c.resolvedPowerModel('p');
 assert.match(m.text.hit,/^5\[W\]/);assert.doesNotMatch(m.text.hit,/Constitution/);
 assert.match(c.v0496ResolveSectionText('hit',m.text.hit,'p'),/^5d10 \+ 2 \+ 2 damage/);
 const alt=c.powerConditionalPreviews('p');assert.equal(alt.length,1);assert.match(alt[0].text,/^5d10 \+ 2 \+ 1 \+ 2 damage/);
 assert.equal(m.text.hit.match(/Unstoppable Force/g).length,1);
});
test('runtime excludes conditional and triggered bonuses from actual attack math',()=>{
 const p={text:{hit:'1d6 fire damage.'},rank_expressions:{Iron:[{rank:3,operations:[
 {operation:'modify',target:'power_attack',amount:2},
 {operation:'modify',target:'power_attack',amount:10,requirement:'Bloodied'},
 {operation:'modify',target:'power_attack',amount:7,trigger:'Moved'},
 {operation:'append_text',section:'miss',value:'Slowed.',requirement:'Bloodied'}]}]}};
 const c=runtime(p);assert.equal(c.rankExpressionAttackBonus('p'),2);
 assert.match(c.powerSections(c.resolvedPowerModel('p'),'p'),/Requirement \/ Trigger — Bloodied · Attack Bonus/);
 assert.match(c.powerSections(c.resolvedPowerModel('p'),'p'),/Requirement \/ Trigger — Bloodied · Miss/);
 assert.doesNotMatch(c.resolvedPowerModel('p').text.miss||'',/Slowed/);
});
test('runtime preserves type suffix when adding equipped weapon damage bonus',()=>{
 const c=runtime({text:{hit:'[W] + your Essence ability modifier fire damage.'}});
 assert.equal(c.v0496ResolveSectionText('hit',c.resolvedPowerModel('p').text.hit,'p'),'1d10 + 2 + 2 fire damage.');
});
test('runtime script loaded after all legacy overrides, duplicate named pass removed',()=>{
 const html=read('character/index.html');assert.ok(html.indexOf('/power-progression.js')<html.indexOf('/character/v0496.js'));
 assert.ok(html.indexOf('/character/power-progression-runtime.js')>html.indexOf('/character/equipment-v050.js'));
 assert.doesNotMatch(html,/src="\/character\/v04101\.js/);
});

test('Command conditional rider appears inside Hit, before Miss, without duplicating the base rule',()=>{
 const p=require('./fixtures/command-iron6.json'),c=runtime(p,6);
 const html=c.powerSections(c.resolvedPowerModel('p'),'p');
 assert.equal(html.split('The target is dazed').length-1,1);
 assert.equal(html.split('The target falls prone').length-1,1);
 assert.equal(html.split('slide the target up to 5 squares').length-1,1);
 assert.match(html,/Requirement \/ Trigger — Target is bloodied · Hit — additional effect/);
 assert.match(html,/Crushing Authority/);
 assert.ok(html.indexOf('Crushing Authority')<html.indexOf('The target is slowed'));
 assert.equal(c.powerConditionalPreviews('p')[0].kind,'addition');
});

test('Brute Strike Iron 3 conditional damage shows the resolved formula without Replaces only',()=>{
 const c=runtime(require('./fixtures/brute-strike.json'),3),html=c.powerSections(c.resolvedPowerModel('p'),'p');
 assert.match(html,/Requirement \/ Trigger — Bloodied · Hit — conditional modification/);
 assert.match(html,/3d10 \+ 2 \+ 1 \+ 2 damage/);assert.doesNotMatch(html,/Replaces only/);
 assert.match(c.powerConditionalPreviews('p')[0].text,/3d10 \+ 2 \+ 1 \+ 2 damage/);
});
