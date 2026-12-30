# Power Testing Sandbox — UAT

Open Content Studio → Powers, select an existing Power or create a new one, and expand **Power Testing Sandbox** immediately after Resolved Power Preview. Test **current draft** to start a disposable simulation. Test again to apply changes; this intentionally resets simulated resources. No save is required.

| ID | Test | Expected result |
|---|---|---|
| PS.01 | Select a Power, change its Hit or Effect text without saving, then Test current draft. | The actual player card reflects the draft, not the saved version. |
| PS.02 | Choose Iron 3, 6, 9, then Bronze 0 and other milestones. | Correct cumulative progression; no real Essence or XP is required. |
| PS.03 | Select an eligible source Essence and change source/alternate ability, ability scores and character rank. | Resolved attack math and modifier references reflect the profile; unsupported ability choices fall back to a valid option. |
| PS.04 | Enter 1d10 weapon dice, +2 weapon damage, +1 attack; test a weapon Power. | Actual Power card and attack math reflect these inputs. |
| PS.05 | Switch between full, combat and both card views. | Same player card renderers and resolved rules. |
| PS.06 | Simulate a resource Power with a fixed d20 roll. | Activation history shows roll, attack total and resources spent; further activations consume resources. |
| PS.07 | Test a Reliable Daily, choose Miss, activate, then Hit and activate. | Both attempts spend resources; only the hit expends the Daily. |
| PS.08 | Set starting resources below the cost, then test. | Activation is blocked; Long Rest replenishes maximum resources and clears Daily expenditure. |
| PS.09 | Test a conditional rank rule. | Requirement and resolved conditional text appear separately; no automatic application of conditional costs or attack bonuses. |
| PS.10 | Expand saved versus current draft. | Changed resolved fields shown; a new Power shows no saved baseline. |
| PS.11 | Expand progression milestones. | Each supported milestone resolves or displays diagnostics. |
| PS.12 | Save a named custom test profile, reload Studio, select it, and test again. | Profile settings restored in the same browser. |
| PS.13 | Activate, reset, and switch Powers. | Scenario resets; no simulated resource or progress change appears on any real character; no draft is published. |
| PS.14 | Test a flexible resource cost with both pools available. | Selected Mana or Stamina is spent; if only one pool is available the shared runtime chooses it. |
| PS.15 | Use Short Rest twice then Long Rest. | Shared runtime restores eligible resources once per Long Rest; Long Rest resets the recovery opportunity. |

The sandbox shares the production Power cards, progression resolver, equipment modifier engine, and local activation/rest implementation. Source/character ranks, equipment, and resource maxima are controlled test inputs, not a complete character build. Hit/miss is selected manually; the sandbox does not simulate enemies, target damage, or table-adjudicated conditions. Profile persistence is local to the browser; no character or Power records are saved by the sandbox.

## Conditional effect regression

| ID | Test | Expected result |
|---|---|---|
| PS.09a | Test Command at Iron 3 and Iron 6. | At Iron 6, daze and choice of prone or slide remain unconditional Hit rules; Crushing Authority alone is an additional Hit effect under "Target is bloodied". Base Hit text appears once in each card. |
| PS.09b | Test a conditional Replace Hit Effect. | The conditional block is labeled replacement rather than an additional effect. |
| PS.09c | Test Brute Strike conditional damage or a conditional named-effect modification. | Add Damage Modifier shows the conditional damage formula without a Replaces only line. Named-effect modifications still identify the original rule; unchanged rules remain applicable. |
| PS.09d | Test conditional attack bonus, resource cost or target. | Conditional alternatives are labeled, and ordinary activation still uses the unconditional values. |
