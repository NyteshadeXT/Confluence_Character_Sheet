/* Confluence provider-neutral RPC facade (v0.4.12.6).
 * The browser application is intentionally RPC-only: application table access is not
 * exposed here. Neon JWT forwarding is handled by the official neon-js SDK rather than
 * by application code.
 */
(function () {
  'use strict';

  function supabaseClient() {
    if (!window.confluenceSupabase) throw new Error('Supabase provider is not loaded.');
    return window.confluenceSupabase;
  }

  async function neonClient() {
    if (window.CONFLUENCE_NEON_CLIENT) return window.CONFLUENCE_NEON_CLIENT;
    if (typeof window.bootstrapConfluenceNeon === 'function') return window.bootstrapConfluenceNeon();
    throw new Error('Neon client has not been bootstrapped.');
  }

  function providerName() { return (window.CONFLUENCE_BACKEND_PROVIDER || 'supabase').toLowerCase(); }

  const api = {
    get provider() { return providerName(); },
    async client() { return providerName() === 'neon' ? neonClient() : supabaseClient(); },
    async rpc(name, params) {
      if (!rpcNames.includes(name)) throw new Error('Unsupported Confluence RPC: ' + name);
      const client = await this.client();
      const args = params || {};
      let result = await client.rpc(name, args);
      if (providerName() === 'neon' && name === 'get_my_home') {
        // Neon can accept the browser session before the first portal read sees its identity.
        for (const delay of [250, 750, 1500]) {
          if (result.error?.message !== 'Authentication required') break;
          await new Promise(resolve => setTimeout(resolve, delay));
          result = await client.rpc(name, args);
        }
      }
      return result;
    }
  };

  const rpcNames = [
    'get_my_home','gm_get_catalog','gm_get_system_catalog','get_active_condition_definitions','get_character_snapshot','gm_add_player_by_email','gm_assign_essence','gm_assign_power',
    'gm_create_character','gm_assign_character_owner','gm_unassign_character_owner','gm_delete_character','gm_delete_power_definition','gm_get_campaign_roster',
    'gm_grant_xp','gm_remove_essence','gm_remove_power','gm_upsert_ancestry_definition',
    'gm_upsert_condition_definition','gm_upsert_essence_definition','gm_upsert_power_definition',
    'is_system_gm','player_create_character','player_rank_power','player_rank_skill',
    'player_update_profile_state','player_update_runtime',
    'get_equipment_catalog','get_character_equipment','add_character_equipment','set_character_equipment_slot','remove_character_equipment','set_character_enchantment','set_character_weapon_focus','get_character_item_runtime','activate_character_item_power','character_item_event','character_combat_lifecycle','gm_edit_combat_modifier','gm_manage_character_condition','gm_manage_condition_instance','gm_advance_conditions','gm_get_equipment_catalog','gm_save_equipment_definition'
  ];
  rpcNames.forEach(function (name) {
    api[name] = function (params) { return api.rpc(name, params); };
  });

  window.confluenceApi = api;
})();
