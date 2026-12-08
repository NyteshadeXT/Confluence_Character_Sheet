(() => {
  'use strict';
  const url = new URL(location.href);
  url.searchParams.set('character', 'layout-sample');
  history.replaceState(null, '', url);

  const powerNames = ['Cleave', 'Iron Guard', 'Driving Strike', 'Tactical Advance', 'Seismic Blow'];
  const powers = powerNames.map((name, index) => {
    const id = 'sample-power-' + index;
    return {
      power_id: id, source_essence_id: 'sample-might', owned_id: id, tier: 'Iron', rank: 3,
      definition: {
        id, name, slot: { index: index + 1 },
        activation: { action_type: index === 1 ? 'Reaction' : '2 Actions' },
        classification: { frequency: index === 4 ? 'daily' : 'at-will' },
        targeting: { range: { type: 'melee' } },
        resolution: { attacks: index === 1 ? [] : [{ defense: 'AC' }], hit: [] },
        effects: [{ text: 'Sample effect for previewing the expanded card.' }]
      }
    };
  });
  const profile = {
    id: 'layout-sample', name: 'Maren Ashford', ancestry: 'Human', viewer_is_owner: true,
    ancestry_definition: { resources: { hp: 16, mana: 7, stamina: 8, surges: 2 } },
    attributes: { Str: 16, Dex: 14, Con: 14, Int: 12, Wis: 12, Cha: 10 },
    available_xp: 25, powers,
    essences: [{ id: 'sample-might', name: 'Might', definition: { id: 'sample-might', name: 'Might', associated_ability: 'Str' } }],
    loadout: Object.fromEntries(powers.map((power, i) => [i, power.power_id + '::Might'])),
    training: { 'Leather Armor': { status: 'Trained', rating: 2 }, 'Light Blade': { status: 'Trained', rating: 3 } },
    runtime: { hp: 18, mana: 5, stamina: 8, surges: 2, tempHp: 2, barrier: 0, combat_active: !url.searchParams.has('sheet'), round: 2,
      conditions: [{ instanceId: 'sample-frightened', conditionId: 'frightened', value: 1, source: 'Sample encounter' }], modifiers: [], daily_expended: {} }
  };
  const dagger = { id: 'weapon-dagger', name: 'Dagger', kind: 'base', slot: 'weapon', hands_required: 1,
    definition: { legacy_id: 'weapon:dagger', groups: ['Light Blade'] } };
  const boots = { id: 'acrobat-boots', name: 'Acrobat Boots', slot: 'feet', kind: 'magic', rank: 'iron 2',
    definition: { powers: [{ key: 'kip-up', name: 'Kip-Up', frequency: 'encounter', actions: 0, effect: 'Stand up from prone.' }] } };
  let inventory = [{ id: 'sample-dagger', equipment: dagger, equipped_slot: 'main_hand', focus_group: 'Light Blade' },
    { id: 'sample-boots', equipment: boots, equipped_slot: 'feet' }];
  const runtimeFields = { current_hp: 'hp', current_mana: 'mana', current_stamina: 'stamina', current_healing_surges: 'surges',
    temporary_hp: 'tempHp', barrier: 'barrier', combat_active: 'combat_active', round_number: 'round',
    conditions_json: 'conditions', modifiers_json: 'modifiers', daily_expended_json: 'daily_expended',
    short_rest_recovery_available: 'short_rest_recovery_available', loadout_unlocked: 'loadout_unlocked' };
  const usage = [];
  window.confluenceAuth = { requireSession: async () => {}, withProvider: path => path };
  window.confluenceApi = {
    async rpc(name, args = {}) {
      let data = [];
      switch (name) {
        case 'get_character_snapshot': data = profile; break;
        case 'get_character_equipment': data = inventory; break;
        case 'get_equipment_catalog': data = { equipment: [dagger, boots], enchantments: [] }; break;
        case 'get_character_item_runtime': data = { usage, effects: [] }; break;
        case 'activate_character_item_power':
          usage.push({ item_id: args.p_item_id, power_key: args.p_power_key, uses_spent: 1 }); break;
        case 'add_character_equipment':
          inventory.push({ id: crypto.randomUUID(), equipment: [dagger, boots].find(item => item.id === args.p_equipment_id) }); break;
        case 'remove_character_equipment': inventory = inventory.filter(item => item.id !== args.p_item_id); break;
        case 'set_character_equipment_slot':
          inventory.find(item => item.id === args.p_item_id).equipped_slot = args.p_slot; break;
        case 'player_update_profile_state':
          for (const key of ['training', 'equipment', 'loadout', 'essence_choices']) {
            if (args['p_' + key] != null) profile[key] = args['p_' + key];
          }
          break;
        case 'player_update_runtime':
          for (const [field, value] of Object.entries(args.p_state)) {
            if (runtimeFields[field]) profile.runtime[runtimeFields[field]] = value;
          }
          data = { conditions_json: profile.runtime.conditions, modifiers_json: profile.runtime.modifiers };
          break;
        case 'character_combat_lifecycle':
          if (args.p_event === 'end_encounter') Object.assign(profile.runtime, { combat_active: false, round: 1 });
          else {
            Object.assign(profile.runtime, { mana: args.p_mana, stamina: args.p_stamina, surges: args.p_surges,
              short_rest_recovery_available: true, loadout_unlocked: true, daily_expended: {} });
            usage.length = 0;
          }
          data = { conditions_json: profile.runtime.conditions, modifiers_json: profile.runtime.modifiers };
          break;
      }
      return { data: structuredClone(data) };
    }
  };
})();
