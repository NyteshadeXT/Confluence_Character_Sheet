Confluence Character Sheet v0.4.12.7 — MVP readiness smoke test

# Confluence Character Sheet

## Current release — v0.4.12.6

Adds an automated RPC contract drift guard. `neon/rpc-contract.json` is the machine-readable browser RPC inventory and `node tools/validate-rpc-contract.mjs` verifies that the frontend facade, canonical SQL functions, authenticated permissions, and deployment contract check remain synchronized. No production database or Auth configuration is changed by this release.


**Current hosted migration candidate: v0.4.12.5 — RPC-Centric Application Contract**

Hosted character-management application for the **Confluence System**.

This repository is intentionally separate from the `Confluence_System` Obsidian vault.

## Current milestone

**Hosted Neon Integration Candidate v0.4.12.5 — RPC-Centric Application Contract**

The frontend remains production-safe on Supabase by default while the validation path supports Neon Auth, Neon Data API, PostgreSQL Row Level Security, and protected RPC functions. v0.4.12.5 removes the remaining application-level direct table reads so browser data access now goes through the protected RPC contract. The existing Neon Auth/Data API JWK support case remains unchanged.

## Repository structure

```text
/
├── index.html                  Authenticated character portal
├── login.html                  Supabase magic-link login
├── auth-callback.html          Auth callback
├── gm.html                     Authenticated campaign GM dashboard
├── content-studio.html         GM Essence & Power authoring
├── styles.css
├── supabase-config.js          Client-safe Supabase URL/publishable key
├── supabase-auth.js            Auth helpers
├── character/
│   ├── index.html              Full character sheet
│   ├── app.js
│   └── styles.css
├── docs/
├── supabase/
└── vercel.json
```

## Deploy to Vercel

Import this GitHub repository into the existing Vercel project **Confluence Character**.

The repository root is the Vercel Root Directory. No build command is required; this is
a static site.

After Vercel provides the stable HTTPS production URL, configure Supabase Authentication:

1. Set **Site URL** to the Vercel production URL.
2. Add `<production-url>/auth-callback.html` to allowed Redirect URLs.

## Authentication

The current prototype uses Supabase email magic-link authentication.

The publishable key in `supabase-config.js` is client-safe. No service-role key belongs
in this repository.

## Current onboarding limitation

A player's Auth user must exist before their Character can be linked to that account.
Character creation/invitation administration is the next hosted workflow to finish.


## v0.4.1 GM Content Studio

Authenticated GMs can open `content-studio.html` to manage the hidden shared system
library. The Studio creates/edits Essences, creates/edits Powers, manages multi-Essence
Power eligibility, and controls active/inactive status. Campaign assignment remains in
`gm.html`.


## v0.4.2 Campaign Roster

The GM Dashboard now supports player onboarding after first authentication, unclaimed
Character creation, Character ownership assignment, and read-only access to every
Character Sheet in the campaign.


## v0.4.4.2 Player Character Creation
Campaign Players can now create their own Characters from the authenticated portal after GM campaign membership is established. The GM-created/unclaimed Character path remains available.


## v0.4.4.2
Adds Ancestry master data, validated ancestry selection, reliable blank character loading, explicit character selection, and GM character deletion.


## v0.4.4.2
Fixes literal `\\n` text appearing in the GM System Data Studio. No database migration is required.


## v0.4.4.2
Removes the last static Skarr pre-load label and makes stale/deleted character URLs fail cleanly without rendering a character sheet.


## v0.4.11.3 Authentication & Test Player Support
Adds persistent password sign-in alongside magic links and an authenticated Account Security page for setting/changing a password. No database schema migration is required.


## v0.4.11.3 Player UI Stabilization
Repairs hosted character hydration, restores deterministic full-sheet loading, adds ancestry-aware creation previews, responsive attribute creation, and consistent navigation buttons.


## v0.4.11.3 Character Load Hotfix
Removes duplicate browser session checks and adds hard timeouts so character loading cannot hang indefinitely.


## v0.4.11.3 Character Asset Routing Fix
Fixes Vercel clean-URL asset resolution so the Character page loads `/character/styles.css` and `/character/app.js` instead of root portal assets.


## v0.4.11.3 Character Usability & GM Assignment Controls
Adds Saving Throws training organization, wider proficiency controls, ancestry-power definition support, stronger equipped-item highlighting, clearer durability repair wording, GM removal of assigned Essences/Powers, and sticky GM Power Essence selection.


## v0.4.11.3 System Rules Expansion
Promotes Conditions to master system data with structured modifier integration, expands
Power authoring/rendering to the full Confluence Power presentation, adds owned-equipment
removal, and hides redundant weapon focus controls for single-group weapons.


## v0.4.11.3 Essence Progression
Expands Essence authoring into tiered resource progression, training interactions, mastery milestones, and derived Power relationships. Character calculations consume these definitions directly.


## v0.4.11.3 Essence Milestone Choices
Adds first-class permanent milestone choices, Power Attack Ability milestone effects,
and retires standalone Essence Training Interaction. Training is now authored only as
a Rank Effect.


## v0.4.11.3 Combat Cards & Power Formatting
Adds collapsed/expanded/full Combat Power cards, formatted multiline Power text,
Implement-keyword and Round-based attack milestone effects, and per-slot Essence Power
coverage in System Data Studio.


## v0.4.11.3 Rich Text Render Hotfix
Fixes `esc is not defined` in player Power rendering introduced by v0.4.9.2.


## v0.4.11.3 Game Night Progression Corrections
Corrects Skill, Essence, and Power starting ranks; surfaces final Skill modifiers in
Training; and activates structured ancestry passive resource progression.


## v0.4.11.3 Skill XP Advancement & Scaled Power Costs
Adds atomic player Skill Rank purchasing with tier caps and the agreed Rank 2–10 Skill
cost curve. Replaces flat Power Rank cost with the escalating Rank 2–10 curve.


## v0.4.11.3 Weapon Skill Advancement & Compact Player UI
Weapon Skills now spend XP on the same curve and tier caps as character Skills.
The player sheet receives a compact desktop layout with two-column Training, denser
resources/attributes/defenses, collapsible Rest, and collapsed Power groups.


## v0.4.11.3 Resolved Power Display
Power cards now show calculated Power Attack modifiers, source-Essence damage types, and
Rank Expression changes directly in the displayed Power. Also removes the `R` prefix
from Training Rank badges.


## v0.4.11.3 Character Rank Mathematics
Replaces automatic Power-Rank attack scaling with the universal Character Rank Bonus.
Rank Bonus now applies exactly once to attacks, AC, Fortitude, Reflex, and Will, with
explicit Math breakdowns. Power Rank remains Power-development progression only.


## v0.4.11.3 Unified Training & Mastery Mathematics
Adds half-rate `ceil(Rank/2)` combat mastery for Power attacks, Weapon Skills,
Armor/Shields, and Saving Throws; keeps full Skill Rank on Skill checks; gives
Armor/Shield/Save training numeric rank advancement; and formalizes 10 base HP.


## v0.4.11.3 Cumulative Rank Expression Fix
Fixes Power resolution so every reached Rank Expression is applied in order, allowing
later Rank abilities to build on earlier ones.


## v0.4.11.3
Adds the form-based Rank 3/6/9 Power progression builder and structured Power mutations.


## v0.4.11.3
Adds power-specific attack ability choices, structured defense targeting, and richer Rank rider mutations.


## v0.4.11.3 Rank Mutation Resolver Fix
Executes Modify Existing Effect and Enhance Existing Effect operations in the
resolved Power. Existing owned Powers and definitions require no re-entry.


## v0.4.11.3 Incremental Training Milestones
Adds Essence milestone effects that increase a Training proficiency by one step with a
configurable maximum, including use inside permanent milestone choices.


## v0.4.11.3 Hierarchical Rank Progression
Five Power slots determine each Essence and four Essences determine Character Rank.
Empty Power slots count as Iron 1, and a tier transition requires every contributor to
cross the threshold. Legacy Iron 10 Power records normalize to Bronze 0.


## v0.4.11.3 Training Maximum Persistence Fix
Preserves `max_status` for Increase Training One Step milestone effects across Save and reload.


## v0.4.11.3 Essence Training Choice UI Fix
Shows unresolved Essence training choices directly in the Training tab and applies the
selected proficiency increase immediately.


## v0.4.11.3 GM Power Deletion
Adds a GM-only Delete Power action in System Data Studio backed by a protected Supabase
RPC. Deletion cleans eligibility, character ownership, loadout, and Daily state references.


## v0.4.11.3 Targeted Power Text Mutation
Adds a Power Rank-Up effect that replaces one specific text expression inside a chosen
Power section, allowing precise progression changes such as Cleave's secondary damage.


## v0.4.11.3 Power Ability & Bronze Breakthrough Progression
Powers now default to their source Essence ability and may optionally permit one permanent alternate ability. Iron ends at Rank 9; Bronze 0 is a 150 XP per-Power breakthrough unlocked only when all five Powers in an Essence are Iron 9. Bronze 1+ remains locked until the whole Essence reaches Bronze 0.

### v0.4.12.1 deployment-readiness addition

The Neon package now includes explicit authenticated-only RPC execution grants and a read-only canonical RPC signature check. No database change is performed merely by deploying these static files; database SQL remains an explicit migration step.

## Obsidian equipment import

Run the importer with Python 3 and PyYAML installed:

```sh
python tools/import-obsidian-equipment.py /path/to/Confluence_System
python tools/import-obsidian-equipment.py /path/to/Confluence_System --format sql
```

The default JSON output lists normalized definitions and notes that need review.
The SQL output inserts new magic items and enchantments by ID. For existing base
equipment, it links the Obsidian source only where the checked combat and
compatibility fields agree. It reports unmatched profiles and preserves existing
gameplay fields. Review the JSON before applying the SQL to a development database.

The importer reads Fortified, Barkskin, Augmented, and Opportunist variants plus
Acrobat Boots and Burglar's Gloves. Fortified and Barkskin are armor-only.
Existing weapons, armor, and shields retain their catalog IDs. Unsupported base
profiles and enchantments appear in the review list. Consumables, crafting resources,
and training manuals (including defense doctrines) are carried inventory entries
with rules visible before adding the item and after it is owned. Resolve their
effects and consumption at the table.

Composite Shortbow and Shuriken produce new inventory weapon definitions. The
character sheet uses their imported combat profiles, including Mighty 2 on the
bow and Light Thrown on shuriken. Deploy the corresponding character-sheet code
before loading these definitions into a hosted catalog.

Wyrmtooth (Faint) imports as a melee enchantment. The sheet applies its attack
and damage enhancement and shows its critical die. Activate Wyrm's Hunger in
Item Powers after a qualifying hit. The encounter effect expires when combat
ends and Long Rest restores the Daily use. Resolve target resistance at the
table using the rules shown in inventory and Combat Mode.

Unarmed Attack uses the sheet's built-in profile and Unarmed training. It is
available in Combat Mode alongside equipped weapons without occupying an
inventory slot.

For weapons, the importer reads every comma-separated entry on the Obsidian
Properties line and links it to its rule note. Matching existing weapon
definitions receive the property list without replacing their core combat stats.
Inventory and Combat Mode display the rules. Heavy Thrown uses Strength for
ranged attack and damage, Light Thrown uses Dexterity, and Mighty uses the
positive cap in the note. Grip, action cost, positioning, size restrictions,
and critical-hit instructions remain visible for resolution at the table.
