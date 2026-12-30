const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const engine=require('../power-progression');
const source=fs.readFileSync('content-studio-v04100.js','utf8');
function studio(definition){
 const fields={powerDefense:{value:''},powerBaseAttackBonus:{value:'0',validity:{badInput:false}}},powerDefinitionJson={value:JSON.stringify(definition)};
 const ctx=vm.createContext({document:{getElementById:id=>fields[id]},window:{ConfluencePowerProgression:engine},powerDefinitionJson,parseJsonField:el=>JSON.parse(el.value),pretty:JSON.stringify,v0499Json:()=>JSON.parse(powerDefinitionJson.value)});
 vm.runInContext(source.slice(0,source.indexOf('powerDefense.addEventListener')),ctx);
 return {fields,ctx,d:()=>JSON.parse(powerDefinitionJson.value)};
}
test('base attack accepts signed whole numbers, zero and legacy absence, rejects invalid input',()=>{
 for(const [input,expected] of [['2',2],['+2',2],['-3',-3],['',0],['0',0]])assert.equal(engine.parseBaseAttackBonus(input),expected);
 for(const input of ['1.5','abc','1e2','9007199254740992'])assert.throws(()=>engine.parseBaseAttackBonus(input),/whole number/);
 assert.equal(engine.baseAttackBonus({}),0);
 assert.equal(engine.baseAttackBonus({base_attack_bonus:1.5}),0);
});
test('Studio sync saves and reloads signed base bonus independently of existing rank expressions',()=>{
 const existing={name:'Exacting Strike',base_attack_bonus:2,profile:{resolution:{attack:{defense:'AC'}}},rank_expressions:{Iron:[{rank:3,operations:[{operation:'modify',target:'power_attack',amount:1}]}]}};
 const s=studio(existing);s.ctx.v04100ReadAttackConfig();assert.equal(s.fields.powerBaseAttackBonus.value,'2');assert.equal(s.fields.powerDefense.value,'AC');
 s.fields.powerBaseAttackBonus.value='-2';s.ctx.v04100SyncAttackConfig();assert.deepEqual(s.d(),{...existing,base_attack_bonus:-2});
 s.ctx.v04100ReadAttackConfig();assert.equal(s.fields.powerBaseAttackBonus.value,'-2');
 s.fields.powerBaseAttackBonus.value='0';s.ctx.v04100SyncAttackConfig();assert.equal(s.d().base_attack_bonus,0);
});
test('invalid Studio base attack values block sync and leave draft unmodified',()=>{
 const p={name:'Test',base_attack_bonus:2},s=studio(p);s.fields.powerBaseAttackBonus.value='2.5';assert.throws(()=>s.ctx.v04100SyncAttackConfig(),/whole number/);assert.deepEqual(s.d(),p);
 s.fields.powerBaseAttackBonus.value='';s.fields.powerBaseAttackBonus.validity.badInput=true;assert.throws(()=>s.ctx.v04100SyncAttackConfig(),/whole number/);
});
test('resolved milestones preserve base modifier and separate unconditional/conditional rank effects',()=>{
 const p={base_attack_bonus:2,text:{attack:'Power Rank vs. AC'},rank_expressions:{Iron:[{rank:3,operations:[{operation:'modify',target:'power_attack',amount:1},{operation:'modify',target:'power_attack',amount:4,requirement:'Bloodied'}]}]}};
 for(const [tier,rank] of [['Iron',1],['Iron',3],['Iron',9],['Bronze',0]]){
  const r=engine.resolve(p,tier,rank);assert.equal(engine.baseAttackBonus(r.model),2);
  assert.equal(r.model.rank_attack_bonus,rank===1?0:1);
  if(rank!==1)assert.equal(r.alternatives[0].changes[0].text,'+4 additional attack bonus');
 }
});
test('Studio contains field and preview math observes the base attack modifier',()=>{
 const html=fs.readFileSync('content-studio.html','utf8'),preview=fs.readFileSync('content-studio-power-progression.js','utf8');
 assert.match(html,/id="powerBaseAttackBonus" type="number" step="1" value="0"/);
 assert.match(preview,/\+engine.baseAttackBonus\(p\)/);assert.match(preview,/powerBaseAttackBonus/);
});
