const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const engine=require('../power-progression');
const source=fs.readFileSync('content-studio.js','utf8'),html=fs.readFileSync('content-studio.html','utf8');
const ctx=vm.createContext({});
vm.runInContext(source.slice(0,source.indexOf('function esc(')),ctx);
test('Studio frequency selector includes Encounter without removing Resource',()=>{
 const options=html.match(/<select id="powerFrequency">([\s\S]*?)<\/select>/)[1];
 for(const label of ['At-Will','Passive','Resource','Encounter','Daily','Special'])assert.match(options,new RegExp('<option>'+label+'</option>'));
});
test('imported Encounter frequency loads and preserves traits and resource logic on save',()=>{
 const d={slot:{index:2,frequency:'Resource'},classification:{frequency:'encounter',traits:['divine']}};
 assert.equal(ctx.editorPowerFrequency(d,2),'Encounter');
 const saved={...d,...ctx.powerFrequencyFields(d,2,'Encounter')};
 assert.equal(saved.slot.frequency,'Encounter');assert.equal(saved.classification.frequency,'encounter');
 assert.deepEqual(saved.classification.traits,['divine']);assert.equal(engine.costLabel(saved),'1 Mana');
 assert.equal(ctx.editorPowerFrequency({classification:{frequency:'at_will'}},1),'At-Will');
 assert.equal(ctx.editorPowerFrequency({slot:{frequency:'Encounter'}},2),'Encounter');
});
test('frequency edits update classification as well as slot, avoiding stale runtime frequency',()=>{
 const d={slot:{index:2,frequency:'Resource'},classification:{frequency:'daily',traits:['martial']}};
 const saved={...d,...ctx.powerFrequencyFields(d,2,'Encounter')};
 assert.equal(saved.slot.frequency,'Encounter');assert.equal(saved.classification.frequency,'encounter');assert.equal(engine.costLabel(saved),'1 Stamina');
 const free={...saved,...ctx.powerFrequencyFields(saved,2,'At-Will')};
 assert.equal(engine.costLabel(free),'No resource cost');
 assert.throws(()=>ctx.powerFrequencyFields(saved,2,''));
});
