const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../power-progression');
const expr=(rank,operations,name='Milestone')=>({rank,name,operations});
const replace=(section,find,replacement)=>({operation:'replace_text_once',section,find,replace:replacement});
const append=(section,value,requirement)=>({operation:'append_text',section,value,...(requirement?{requirement}:{})});
const field=(target,value)=>({operation:'replace',target,value});
const fixture=()=>({name:'Test Power',slot:{frequency:'Resource'},classification:{traits:['Divine','Implement']},attack_type_range:'Ranged 10',target:'One creature',text:{attack:'Power Attack vs. Will',hit:'2d6 + your Essence ability modifier fire damage. Slide 3 squares.\n\n**Expose:** +2 AC.\n\n**Guard:** +2 Will.',miss:'Slowed.',effect:'Move 1 square.'}});
function at(ops,p=fixture()){p.rank_expressions={Iron:[expr(3,ops)]};return engine.resolve(p,'Iron',3);}
test('dice replaces only dice, formula preserves type and rider',()=>{
 let r=at([{operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_DICE__',replace:'4d8'}]);
 assert.match(r.model.text.hit,/4d8 \+ your Essence ability modifier fire damage/);
 r=at([{operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_FORMULA__',replace:'3[W] + 2'}]);
 assert.match(r.model.text.hit,/3\[W\] \+ 2 fire damage\. Slide 3 squares/);
 assert.equal(r.diagnostics.length,0);
});
test('weapon formula and additional dice term are fully replaced',()=>{
 const p=fixture();p.text.hit='[W] + 1d6 + your Strength modifier physical damage.';
 assert.equal(at([{operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_FORMULA__',replace:'2[W]'}],p).model.text.hit,'2[W] physical damage.');
});
test('damage modifier inserted before type, not after',()=>{
 const r=at([{operation:'add_damage_modifier',section:'hit',value:'Constitution modifier'}]);
 assert.match(r.model.text.hit,/2d6 \+ your Essence ability modifier \+ Constitution modifier fire damage/);
});
test('type change updates typed and untyped formula clauses without changing movement',()=>{
 const p=fixture();p.text.miss='1d4 damage.';p.text.effect='2[W] cold damage. Move 1 square.';
 const r=at([field('damage_type','psychic')],p);
 assert.match(r.model.text.hit,/psychic damage/);assert.equal(r.model.text.miss,'1d4 psychic damage.');
 assert.equal(r.model.text.effect,'2[W] psychic damage. Move 1 square.');
});
test('metadata range and target update both display paths',()=>{
 const p=fixture();p.targeting={range:{origin:'Ranged 10'},target:{selector:'One creature',count:1}};
 const r=at([{operation:'replace_text',section:'attack',find:'__CURRENT_RANGE__',replace:'Ranged 20'},field('target','Two creatures')],p);
 assert.equal(engine.range(r.model),'Ranged 20');assert.equal(r.model.targeting.range.origin,'Ranged 20');
 assert.equal(engine.target(r.model),'Two creatures');assert.equal(r.model.targeting.target.selector,'Two creatures');
 assert.equal(r.model.text.attack,p.text.attack);assert.equal(p.attack_type_range,'Ranged 10');
});
test('conditional operations only change alternative; grouped and ordered, all sections',()=>{
 const req='Target bloodied',r=at([{operation:'modify',target:'power_attack',amount:2},{operation:'modify',target:'power_attack',amount:5,requirement:req},append('hit','Weakened.',req),append('miss','Dazed.',req),append('effect','Shift.',req),append('special','Once per round.',req),append('sustain','Minor action.',req),{...field('resource_cost','Mana 3'),requirement:req},{...field('target','Two creatures'),requirement:req}]);
 assert.equal(r.model.rank_attack_bonus,2);assert.equal(engine.costLabel(r.model),'1 Mana');
 assert.doesNotMatch(r.model.text.hit,/Weakened/);
 assert.equal(r.alternatives.length,1);assert.deepEqual(new Set(r.alternatives[0].changes.map(x=>x.section)),new Set(['hit','miss','effect','special','sustain','target','cost','attack_bonus']));
 assert.equal(r.alternatives[0].changes.find(x=>x.section==='attack_bonus').text,'+5 additional attack bonus');
});
test('named effects apply once and are scoped; absent or ambiguous name is reported',()=>{
 const ops=[{operation:'modify_named_effect',effect_name:'Expose',find:'+2',replace:'+3'},{operation:'enhance_named_effect',effect_name:'Expose',value:'Extra rule.'}];
 const r=at(ops);assert.match(r.model.text.hit,/\*\*Expose:\*\* \+3 AC\. Extra rule\./);assert.equal(r.model.text.hit.match(/Extra rule/g).length,1);assert.match(r.model.text.hit,/\*\*Guard:\*\* \+2 Will/);
 assert.equal(at([{...ops[0],effect_name:'Unknown'}]).diagnostics.length,1);
 assert.equal(at([{...ops[0],find:'Will'}]).diagnostics.length,1);
 assert.equal(at([{...ops[1],requirement:'Bloodied'}]).model.text.hit,fixture().text.hit);
});
test('targeted replacement works literally, once, in any section and can remove wording',()=>{
 const p=fixture();p.text.sustain='Shift 1 square. Shift 1 square.';
 const r=at([replace('sustain','Shift 1 square.','Shift 2 squares.'),replace('hit','Slide 3 squares.','')],p);
 assert.equal(r.model.text.sustain,'Shift 2 squares. Shift 1 square.');assert.doesNotMatch(r.model.text.hit,/Slide 3 squares/);
 assert.equal(at([replace('hit','absent','not added')]).diagnostics.length,1);
});
test('existing legacy pipe-style dice operation still targets named section',()=>{
 const r=at([{operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_DICE__',replace:'Hit | 3 squares | 5 squares'}]);
 assert.match(r.model.text.hit,/Slide 5 squares/);
});
test('cumulative expressions cross tier boundary, exact duplicates resolve once',()=>{
 const p=fixture(),iron=expr(3,[replace('hit','3 squares','5 squares')]),iron6=expr(6,[append('special','A')]),bronze=expr(0,[replace('hit','5 squares','6 squares')]);
 p.rank_expressions={Iron:[iron,iron6],Bronze:[bronze]};p.tier_progression=[{tier:'Iron',rank_expressions:[iron]}];
 assert.match(engine.resolve(p,'Iron',1).model.text.hit,/3 squares/);
 assert.match(engine.resolve(p,'Iron',3).model.text.hit,/5 squares/);
 const r=engine.resolve(p,'Bronze',0);assert.match(r.model.text.hit,/6 squares/);assert.match(r.model.text.special,/A/);assert.equal(r.list.length,3);
});
test('resource costs set, adjust, remove component, clear, and preserve nonconsumed rules',()=>{
 const p=fixture();p.costs=[{resource:'mana',amount:2},{resource:'stamina',amount:1},{resource:'surges',amount:1,consumed:false}];
 let r=at([field('resource_cost','Mana +1'),field('resource_cost','Stamina -1'),field('resource_cost','Healing Surge 1')],p);
 assert.equal(engine.costLabel(r.model),'3 Mana + 1 Healing Surge');
 r=at([field('resource_cost','Free')],p);assert.equal(engine.costLabel(r.model),'No resource cost');assert.equal(r.model.costs.length,1);assert.equal(r.model.costs[0].consumed,false);
 assert.equal(engine.costLabel(at([field('resource_cost','Mana +1')]).model),'2 Mana');
 assert.equal(engine.costLabel(at([field('resource_cost','Mana 0'),field('resource_cost','Mana or Stamina 2')]).model),'2 Mana or Stamina');
});
test('triggered effect remains separate and does not invent an attack on effect-only power',()=>{
 const p={name:'Ward',slot:{frequency:'Passive'},text:{effect:'A ward appears.'}};
 const r=at([{...append('effect','Take psychic damage.'),trigger:'Creature enters zone'}],p);
 assert.equal(engine.section(r.model,'attack'),'');assert.equal(r.model.text.effect,'A ward appears.');assert.equal(r.alternatives[0].requirement,'Creature enters zone');
});
test('legacy structured paths survive; textual operations render structured fallback',()=>{
 const p={profile:{resolution:{hit:[{id:'damage',text:'2d6 cold damage'}]}}};
 const r=at([{operation:'modify',path:'profile.resolution.hit[damage].text',value:'3d6 cold damage'},{operation:'replace_text',section:'hit',find:'__CURRENT_DAMAGE_DICE__',replace:'4d6'}],p);
 assert.equal(r.model.text.hit,'4d6 cold damage');
});
test('authoring validation rejects invalid values and allows deletion',()=>{
 assert.ok(engine.validate('add_attack_bonus','bad'));assert.ok(engine.validate('replace_damage_dice','words'));
 assert.ok(engine.validate('replace_damage_formula','2d6 fire damage'));assert.ok(engine.validate('change_cost','Mana apples'));
 assert.ok(engine.validate('modify_text_value','Foo | old | new'));assert.equal(engine.validate('modify_text_value','Hit | old | '),'');
 assert.equal(engine.validate('modify_existing_effect','Expose | +2 | +3'),'');
 assert.equal(engine.validate('replace_damage_formula','3[W] + your Essence ability modifier'),'');
});
