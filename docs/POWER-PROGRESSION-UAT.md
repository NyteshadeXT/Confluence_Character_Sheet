# Power progression reliability and authoring — UAT

**Environment:** feature branch preview only (the non-production host uses the existing Neon UAT backend). No database migrations or production content changes are needed. Use a disposable inactive Power in the GM Studio; activate and assign it only to a UAT character if character-sheet testing requires it.

## Setup

Create a slot 3 Resource Power named “UAT Progression”, eligible for a UAT character’s Essence. Set the following base definition:

- Attack type/range: Ranged 10; Target: One creature; Defense: Will.
- Attack: Power Attack vs. Will.
- Hit: `2d6 + your Essence ability modifier fire damage. Slide the target 3 squares.`
- Miss: The target is slowed.
- Effect: `**Expose:** The next attack gains +2.\n\n**Guard:** Gain +2 AC.` (use actual blank lines between named effects).
- Cost: Mana 1.

Create the following Iron 3 effects in order (give the rank a name if desired). Preview with Tier Iron, Rank 3, test Essence / chosen modifier +3 and weapon dice 1d8.

| ID | Action | Expected |
| --- | --- | --- |
| PP.01 | Replace Damage Dice: 3d8 | Hit shows 3d8 + 3 fire damage; movement stays 3 squares. |
| PP.02 | Replace Damage Formula: 2[W] + your Essence ability modifier | Preview shows 2d8 + 3 fire damage; other Hit text is retained. |
| PP.03 | Add Damage Modifier: Constitution modifier; test Constitution +2 | Preview shows 2d8 + 3 + 2 fire damage. Change the test weapon profile to 2d6; preview shows 4d6, not doubled modifiers. |
| PP.04 | Change Damage Type: psychic | Hit displays psychic damage, not fire. |
| PP.05 | Change Range: Ranged 15; Change Target: Two creatures | Both range and target update in the preview, full character card and Combat Dashboard. |
| PP.06 | Modify Existing Text Value: Hit / 3 squares / 5 squares | Only the intended wording changes. |
| PP.07 | Modify Existing Effect Value: Expose / +2 / +3; Enhance Existing Effect: Expose / The target cannot shift. | Expose shows +3 and the additional rule exactly once; Guard still shows +2. |
| PP.08 | Add Hit Effect, Add Miss Effect and Add Effect / Rider, each with distinct text | Correct sections contain each rider once. |
| PP.09 | Add Special Effect and Add Sustain Effect | Correct sections appear in preview and both character views. |
| PP.10 | Add Attack Bonus: 2 | Attack total on owned character increases by exactly 2 beyond normal rank/ability math; no other power attack changes. |
| PP.11 | Add Attack Bonus: 4 with requirement Target is bloodied; another conditional Miss effect with same requirement | Normal math and Miss remain unchanged; conditional +4 and alternate Miss appear separately under the requirement. |
| PP.12 | Add Triggered Effect: Sustain / Target moves / Shift 1 square. | Triggered alternative appears separately, not unconditionally; adjudicate at table. |
| PP.13 | Change Resource Cost: Mana +1 | Preview and character show 2 Mana. Using the power spends 2 Mana. Conditional cost changes are informational and not automatically spent. |
| PP.14 | Replace Hit Text at Iron 6; Custom Player-Facing Rank Effect at Iron 9 | Entire Hit section updates at Iron 6, rank 9 custom text appears in Effect. Earlier metadata changes persist. |
| PP.15 | At Bronze 0 use Change Range: Ranged 20 | Bronze 0 retains earlier changes and applies Ranged 20. Iron 9 still shows Ranged 15. Check Iron 1 also shows unmodified base. |
| PP.16 | Add new targeted replacement that searches for absent text and attempt save | Save blocked with precise tier, rank and operation diagnostic near Save. Remove/fix invalid operation and save again. |
| PP.17 | Add invalid attack bonus (e.g. "two"), invalid cost (e.g. Mana x), or incomplete effect row; attempt save | Save blocked with a clear diagnostic. Existing saved legacy operations remain readable and preserved when untouched. |
| PP.18 | Save valid configuration, leave it, reload and reopen | Base definition, structured editing controls, conditions, all operations, and preview survive. Reopen in character sheet and check same results. |
| PP.19 | Create an effect-only Power, leave Attack/Defense blank and add Effect or Sustain | No Attack section or attack roll is invented in normal character display. |
| PP.20 | Regression: Brute Strike (Iron 1/3/6/9 and Bronze 0), a Reliable daily, and a Power with optional alternate ability | Weapon dice/bonuses, conditional Constitution bonus, daily resource consumption, alternate ability and XP progression remain consistent. |

## Notes

- The preview is a sample, not an actual character. It uses the test weapon and ability modifiers; the character's actual training, condition, equipment, source Essence damage-type mapping, and other modifiers resolve on the character itself.
- Conditional alternatives are player-facing rules; the tool does not detect whether another creature is bloodied, whether an event occurred, or automatically apply target conditions. Conditional attack and resource adjustments are shown separately and adjudicated at the table.
- Exact text matching is case-sensitive. Named effects require an explicit bold heading (e.g. **Expose:**) or a plain line-leading heading (e.g. Expose:). Named mutations cannot search into an adjacent effect.
- Damage formula replacement supports dice or [W] plus numeric or named ability modifiers; use targeted text for unusual formulas, secondary damage clauses or custom damage-type combinations.
- Existing data is not migrated. Advanced JSON remains available, but the GM preview cannot simulate every arbitrary custom/structured operation.
- Automated tests: `node --test tests/*.test.js`. Optional isolated browser regression: `node tests/power-designer-browser.js` with Playwright and a Chromium executable installed (set CHROMIUM_PATH if not Playwright-managed). The browser test uses an in-memory mock API, not Neon.
