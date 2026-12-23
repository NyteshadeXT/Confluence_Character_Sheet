const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const read = file => readFileSync(require('node:path').join(__dirname, '..', file), 'utf8');
const app = read('character/app.js');
const studio = read('content-studio-v0491.js');
const section = (code, start, end) => code.slice(code.indexOf(start), code.indexOf(end));

test('surge effects round-trip alongside other milestone effects', () => {
  const input = { value: '20' };
  const editor = runInNewContext(`
    const ESSENCE_TIERS = ['Iron', 'Bronze'];
    const esc = String;
    ${section(studio, 'function v0491DirectEffects', 'function v0491FormatDirectEffect')}
    ${section(studio, 'function healingSurgeModifierEditor', 'renderEssenceMilestoneEditor=function')}
    ${section(studio, 'function v0491MergeProgression', 'saveEssenceRecord=async function')}
    ({ readHealingSurgeModifiers, healingSurgeModifierEditor, v0491MergeProgression, v0491MilestonesFromDefinition });
  `);
  const [modifier] = editor.readHealingSurgeModifiers({ querySelectorAll: () => [input] });
  const defense = { type: 'modify_defense', target: 'Will', amount: 1 };
  const milestone = { tier: 'Iron', rank: 9, name: 'Refusal of Finality', effects: [defense, modifier] };
  const definition = {
    tier_progression: editor.v0491MergeProgression([{ tier: 'Iron' }, { tier: 'Bronze' }], [milestone])
  };
  const [reloaded] = editor.v0491MilestonesFromDefinition(JSON.parse(JSON.stringify(definition)));
  assert.equal(reloaded.effects[0].target, 'Will');
  assert.equal(reloaded.effects[1].type, 'modify_healing_surge');
  assert.equal(reloaded.effects[1].target, 'base_healing_surge');
  assert.match(editor.healingSurgeModifierEditor(reloaded.effects[1]), /value="20"/);
  input.value = '';
  assert.throws(() => editor.readHealingSurgeModifiers({ querySelectorAll: () => [input] }), /positive percentage/);
});

test('live ranks, additive rounding and a single resource save govern surge spending', () => {
  const state = { resources: { hp: 40, surges: 2 }, essences: ['Life'] };
  const ranks = { Life: 8, Flesh: 7, Renewal: 7 };
  const makeDefinition = (rank, amount) => ({
    tier_progression: [{
      tier: 'Iron',
      milestones: [{ rank, effects: [{ type: 'modify_healing_surge', target: 'base_healing_surge', amount }] }]
    }]
  });
  const definitions = { Life: makeDefinition(9, 20), Flesh: makeDefinition(7, 20), Renewal: makeDefinition(7, 30) };
  definitions.Life.tier_progression[0].milestones[0].name = 'Refusal of Finality';
  const saves = [];
  const resourceGrid = {}, actions = {};
  const connected = { readOnly: false };
  const api = runInNewContext(`
    ${section(app, 'function reachedEssenceEffects', 'function essenceAttributeBonus')}
    ${section(app, 'function healingSurgeRecovery', 'function renderAttributes')}
    ({ healingSurgeRecovery, spendHealingSurge, renderResources });
  `, {
    state, CONNECTED_BACKEND: connected,
    document: { getElementById: id => id.endsWith('Actions') ? actions : resourceGrid },
    conditionSourceText: String,
    tierIndex: () => 0,
    essenceInfo: name => ({ tier: 'Iron', rank: ranks[name] }),
    essenceDef: name => definitions[name],
    resourceMaxes: () => ({ hp: 100 }),
    save: () => saves.push({ ...state.resources }),
    render() {},
    toast() {}
  });
  assert.equal(api.healingSurgeRecovery(100).total, 33);
  ranks.Life = 9;
  assert.equal(api.healingSurgeRecovery(100).total, 39);
  api.renderResources('resourceGrid', { hp: 100, surges: 5 }, false);
  assert.ok(actions.innerHTML.includes('Spend Healing Surge (+39 HP)'));
  assert.ok(actions.innerHTML.includes('Character Actions'));
  assert.ok(!resourceGrid.innerHTML.includes('data-spend-healing-surge'));
  assert.ok(resourceGrid.innerHTML.includes('Life — Refusal of Finality · +20%'));
  connected.readOnly = true;
  api.renderResources('combatResources', { hp: 100, surges: 5 }, true);
  assert.ok(actions.innerHTML.includes('data-spend-healing-surge disabled'));
  assert.ok(actions.innerHTML.includes('Combat Actions'));
  assert.ok(!resourceGrid.innerHTML.includes('data-spend-healing-surge'));
  assert.ok(resourceGrid.innerHTML.includes('39 HP per surge'));
  api.spendHealingSurge();
  assert.equal(saves.length, 0);
  connected.readOnly = false;
  api.spendHealingSurge();
  assert.deepEqual(saves, [{ hp: 79, surges: 1 }]);
  state.essences.push('Flesh');
  assert.equal(api.healingSurgeRecovery(100).total, 46);
  state.essences.push('Renewal');
  assert.equal(api.healingSurgeRecovery(100).total, 56);
  assert.equal(api.healingSurgeRecovery(120).total, 68);
  api.spendHealingSurge();
  assert.deepEqual(saves[1], { hp: 100, surges: 0 });
  api.spendHealingSurge();
  assert.equal(saves.length, 2);
  state.resources.surges = 1;
  api.renderResources('combatResources', { hp: 100, surges: 5 }, true);
  assert.ok(actions.innerHTML.includes('data-spend-healing-surge disabled'));
  api.spendHealingSurge();
  assert.equal(saves.length, 2);
  assert.equal(state.resources.surges, 1);
  state.resources.hp = 50;
  state.resources.surges = 0;
  api.renderResources('resourceGrid', { hp: 100, surges: 5 }, false);
  assert.ok(actions.innerHTML.includes('data-spend-healing-surge disabled'));
  state.essences.pop();
  ranks.Life = 8;
  assert.equal(api.healingSurgeRecovery(100).total, 39);
});
