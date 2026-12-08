#!/usr/bin/env python3
"""Preview Obsidian equipment imports or emit a Neon transaction."""
import argparse
import json
import re
from pathlib import Path

import yaml


FAMILIES = {"fortified": "armor", "barkskin": "armor", "augmented": "weapon", "opportunist": "weapon", "wyrmtooth": "weapon"}
FOLDERS = ("Enchantments - Armor", "Enchantments - Weapon", "Feet Slot Items", "Hand Slot Items")
BASE_FOLDERS = ("Armor & Shields", "Weapons")
INVENTORY_FOLDERS = {
    "Consumables": "Consumable",
    "Crafting Resources": "Crafting resource",
    "Training Manuals": "Training manual",
    "Defenses": "Training manual",
}
TIERS = ("faint", "glimmering", "vibrant", "radiant", "brilliant", "ascendant")


def read_note(path):
    content = path.read_text(encoding="utf-8-sig")
    parts = re.split(r"^[ \t]*---[ \t]*$", content, maxsplit=2, flags=re.MULTILINE)
    if len(parts) != 3 or parts[0].strip():
        raise ValueError("missing YAML frontmatter")
    metadata = yaml.safe_load(parts[1])
    if not isinstance(metadata, dict):
        raise ValueError("frontmatter must be a mapping")
    return metadata, parts[2]


def match(pattern, body, field):
    result = re.search(pattern, body, re.IGNORECASE | re.MULTILINE)
    if not result:
        raise ValueError(f"missing or unrecognized {field}")
    return result


def modifier(target, kind, value):
    return {"target": target, "type": kind, "value": int(value)}


def power(key, name, frequency, actions, effect, **details):
    return dict(key=key, name=name, frequency=frequency, actions=actions, effect=effect, **details)


def effect_body(body, heading):
    section = match(r"^>\s*## " + re.escape(heading) + r"\s*-.*\n((?:^>[^\n]*\n?)*)",
                    body, heading)[1]
    return match(r"\*\*Effect:\*\*\s*(.+)", section, f"{heading} effect")[1].strip()


def common(meta, body, source, *, tier_only=False):
    rank = str(meta.get("rank", "")).strip().lower()
    rarity = str(meta.get("rarity", "")).strip().lower()
    if not re.fullmatch(r"(iron|bronze|silver|gold)( (10|[1-9]))?" if tier_only else r"(iron|bronze|silver|gold) (10|[1-9])", rank):
        raise ValueError("invalid rank")
    if rarity not in {"common", "uncommon", "rare", "epic", "legendary", "mythic", "transcendent", "unique"}:
        raise ValueError("invalid rarity")
    heading = re.search(r"^# (.+)$", body, re.MULTILINE)
    name = heading[1].strip() if heading else str(meta.get("alias") or "").strip()
    if not name:
        raise ValueError("missing name")
    definition = {"source": {"format": "obsidian", "path": source}}
    if meta.get("art"):
        definition["art"] = str(meta["art"])
    return {"name": name, "rank": rank, "rarity": rarity, "is_active": False, "definition": definition}


def enchantment(path, meta, body, source):
    family, _, tier = path.stem.lower().partition("-")
    slot = FAMILIES.get(family)
    if not slot or tier not in TIERS:
        raise ValueError("enchantment family or tier needs runtime mapping")
    if meta.get("type") != "enchantment" or meta.get("applies_to") != slot:
        raise ValueError(f"{family} must explicitly apply to {slot}")
    if path.parent.name != f"Enchantments - {slot.title()}":
        raise ValueError("enchantment folder and applies_to disagree")
    groups = meta.get(f"{slot}_group", "any")
    groups = groups if isinstance(groups, list) else [groups]
    if not groups or any(not isinstance(g, str) or not g.strip() for g in groups):
        raise ValueError("invalid compatibility groups")
    groups = [g.strip().lower() for g in groups]
    mode = str(meta.get("weapon_mode", "any")).strip().lower()
    if mode not in ("any", "melee", "ranged") or (slot == "armor" and mode != "any"):
        raise ValueError("invalid weapon mode")
    row = common(meta, body, source)
    row.update(id=path.stem.lower(), applies_to=slot, allowed_groups=groups, weapon_mode=mode)
    definition = row["definition"]
    if family in ("fortified", "augmented", "wyrmtooth"):
        tier_line = match(r"\*\*" + tier + r"\*\*\s*\+(\d+)([^\n]*)", body, "tier bonus")
        value = tier_line[1]
        if family in ("augmented", "wyrmtooth"):
            definition["critical"] = match(r"(\d+d\d+)\s+on critical", tier_line[2], "critical damage")[1]
    else:
        value = match(r"\*\*Enhancement Bonus:\*\*\s*\+(\d+)", body, "enhancement bonus")[1]
    if int(value) != TIERS.index(tier) + 1:
        raise ValueError("tier and enhancement bonus disagree")
    definition["modifiers"] = [modifier(target, "enhancement", value) for target in
                               (("ac",) if slot == "armor" else ("weapon.attack", "weapon.damage"))]
    if family == "barkskin":
        effect = effect_body(body, "Barkskin Ward")
        ward = int(match(r"\+(\d+) power bonus to AC", effect, "ward bonus")[1])
        definition["powers"] = [power("barkskin-ward", "Barkskin Ward", "daily", 1, effect,
                                      runtime_effect=dict(kind="ward", target="ac", type="power",
                                                          duration="encounter", remaining=ward))]
    if family == "opportunist":
        crit = match(r"\*\*Critical:\*\*\s*\+(\d+d\d+) damage, or \+(\d+d\d+) damage instead", body, "critical damage")
        definition.update(critical=crit[1], conditional_critical={"condition": "combat advantage", "replacement": crit[2]},
                          powers=[power("exploit-opening", "Exploit Opening", "daily", 1, effect_body(body, "Exploit Opening"),
                                        runtime_effect=dict(kind="weapon_advantage", duration="turn"))])
    if family == "wyrmtooth":
        if mode != "melee":
            raise ValueError("Wyrmtooth requires melee")
        match(r"Resistance Penetration and Resistance reduction are distinct", body, "separate resistance rules")
        critical = match(r"damage resistances are reduced by (\d+) \(save ends\)", tier_line[2], "critical resistance reduction")[1]
        effect = effect_body(body, "Wyrm's Hunger")
        amounts = match(r"Resistance Penetration (\d+)\*\* instead of Resistance Penetration (\d+)", effect, "penetration values")
        trigger = "You hit a creature of this item's rank or lower with an attack using this weapon."
        definition["powers"] = [power("wyrms-hunger", "Wyrm's Hunger", "daily", 0, effect.replace("**", ""),
                                      trigger=trigger, runtime_effect=dict(kind="resistance_penetration",
                                                                          duration="encounter", amount=int(amounts[1])))]
        definition["inventory_reference"] = {
            "category": "Wyrmtooth",
            "rules": (
                f"Attacks with this weapon gain Resistance Penetration {amounts[2]} against creatures of the item's rank or lower. "
                "Penetration only reduces the resistance applied to the attack, to a minimum of 0.\n\n"
                f"Critical hit: reduce the target's Damage Resistances by {critical} (save ends)."
            ),
        }
    return row


def equipment(path, meta, body, source):
    items = {"Acrobat Boots": ("acrobat-boots", "feet", "Acrobatics"),
             "Burglars Gloves": ("burglars-gloves", "hands", "Thievery")}
    if path.stem not in items:
        raise ValueError("equipment note needs runtime mapping")
    item_id, slot, skill = items[path.stem]
    if meta.get("type") != "equipment" or meta.get("slot") != slot:
        raise ValueError("equipment slot or type disagrees with runtime mapping")
    row = common(meta, body, source)
    row.update(id=item_id, kind="magic", slot=slot, hands_required=0)
    bonus = match(r"\+(\d+) item bonus to " + skill + r" checks", body, "skill bonus")
    row["definition"]["modifiers"] = [modifier("skill." + skill.lower(), "item", bonus[1])]
    if slot == "feet":
        row["definition"]["powers"] = [power("kip-up", "Kip-Up", "encounter", 0, effect_body(body, "Kip-Up"),
                                           requirement="You are Prone.", requirement_condition="prone",
                                           runtime_effect=dict(kind="remove_condition", condition="prone"))]
    return row


WEAPON_PROPERTIES = {
    "heavy-thrown", "high-crit", "light-thrown", "load", "mighty",
    "off-hand", "reach", "small", "versatile",
}


def slugify(label):
    return re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")


def property_rules(root):
    rules = {}
    for path in sorted((root / "Weapon Properties").glob("Weapon Property - *.md")):
        property_id = slugify(path.stem.removeprefix("Weapon Property - "))
        if property_id in WEAPON_PROPERTIES:
            rules[property_id] = re.sub(r"^\*\*[^*]+\*\*\s*", "", path.read_text(encoding="utf-8-sig").strip())
    return rules


def weapon_properties(body, rules):
    line = re.search(r"^>[ \t]*\*\*Properties\*\*:?[ \t]*([^\n]*)", body, re.MULTILINE | re.IGNORECASE)
    if not line or line[1].strip() in ("", "-", "—"):
        return []
    properties = []
    seen = set()
    for token in re.split(r",\s*(?![^\[\]]*\]\])", line[1].strip()):
        link = re.fullmatch(r"\[\[(Weapon Property - [^|\]]+)(?:\|([^\]]+))?\]\]", token.strip())
        label = (link[2] or link[1].removeprefix("Weapon Property - ")).strip() if link else token.strip()
        param = re.fullmatch(r"(Mighty) (\d+)|(Load) (free|minor|standard|single)", label, re.IGNORECASE)
        property_id = slugify(link[1].removeprefix("Weapon Property - ")) if link else slugify(label)
        entry = {"name": label}
        if param:
            parsed = "mighty" if param[1] else "load"
            if link and property_id != parsed:
                raise ValueError(f"property label disagrees with its link: {label}")
            property_id = parsed
            if parsed == "mighty":
                value = int(param[2])
                if not 1 <= value <= 2**53 - 1:
                    raise ValueError("Mighty must be a positive safe integer")
                entry["value"] = value
            else:
                variant = param[4].lower()
                entry["actions"] = {"free": 0, "minor": 1, "single": 1, "standard": 2}[variant]
        elif property_id in {"load", "mighty"}:
            raise ValueError(f"missing parameter for {label}")
        elif link and slugify(label) != property_id:
            raise ValueError(f"property label disagrees with its link: {label}")
        if property_id in seen or not rules.get(property_id):
            raise ValueError(f"duplicate or unknown weapon property: {label}")
        seen.add(property_id)
        entry.update(id=property_id, rules=rules[property_id])
        properties.append(entry)
    return properties


def base_equipment(path, meta, body, source, rules):
    label = path.stem.removesuffix(" (Dungeon-Born)")
    heading = re.sub(r" \(Dungeon[- ]Born\)$", "", match(r"^# (.+)$", body, "base item heading")[1].strip())
    if heading != label:
        raise ValueError(f"heading {heading!r} disagrees with filename {label!r}")
    if meta.get("type") not in ("permanent", "permenant"):
        raise ValueError("base item must be permanent")
    slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")
    if path.parent.name == "Weapons":
        if slug == "unarmed-attack":
            raise ValueError("uses the existing built-in Unarmed Attack profile")
        slug = {"light-crossbow": "crossbow", "shortbow": "short-bow", "shortsword": "short-sword"}.get(slug, slug)
        mode = match(r"\*\*(Melee|Ranged)\*\*\s*•", body, "weapon mode")[1].lower()
        damage = match(r"^>\s*\*\*Damage\*\*:?\s*(\d+d\d+)", body, "damage dice")[1]
        range_text = match(r"^>\s*\*\*Range\*\*:?\s*([^\n]+)", body, "weapon range")[1].strip()
        if range_text not in ("-", "—") and not re.fullmatch(r"\d+/\d+", range_text):
            raise ValueError("weapon range needs review")
        weapon_range = None if range_text in ("-", "—") else range_text
        hands = int(match(r"^>\s*\*\*Hands\*\*:?\s*([12])\s*$", body, "hands required")[1])
        groups = match(r"^>\s*\*\*Weapon Group:\*\*\s*([^\n]+)", body, "weapon group")[1]
        # Primary group is the catalog's existing enchantment compatibility key.
        group = re.split(r"[,/&]", groups)[0].strip().lower()
        properties = weapon_properties(body, rules)
        if slug in {"composite-shortbow", "shuriken"}:
            if mode != "ranged" or weapon_range is None:
                raise ValueError("new ranged weapon requires its expected mode and range")
            definition = dict(kind="weapon", mode=mode, damage=damage, range=weapon_range,
                              groups=[g.strip() for g in groups.split(",")], weapon_properties=properties,
                              source=dict(format="obsidian", path=source))
            return dict(id="weapon-"+slug, name=label, slot="weapon", equipment_group=group,
                        weapon_mode=mode, hands_required=hands, kind="base", rank=str(meta["rank"]).lower(),
                        rarity=str(meta["rarity"]).lower(), is_active=True, definition=definition)
        return dict(id="weapon-"+slug, source=source, slot="weapon", equipment_group=group,
                    weapon_mode=mode, hands_required=hands, stats={"damage": damage, "range": weapon_range},
                    weapon_properties=properties)
    shield = slug in ("light-shield", "heavy-shield")
    group = match(r"^>\s*\*\*Armor Group:\*\*\s*([^\n]+)", body, "armor group")[1].strip().lower()
    if shield and group != "shields":
        raise ValueError("shield note has an unexpected armor group")
    stats = {}
    for key, field in (("ac", "AC Bonus"), ("checkPenalty", "Check Penalty"), ("speedPenalty", "Speed Penalty")):
        value = match(r"^>\s*\*\*" + field + r"\*\*:?\s*([+-]?\d+|[-—])", body, field)[1]
        stats[key] = 0 if value in ("-", "—") else int(value)
    return dict(id=("shield-"+slug.removesuffix("-shield") if shield else "armor-"+group),
                source=source, slot="arms" if shield else "armor", equipment_group="shield" if shield else group,
                weapon_mode=None, hands_required=1 if shield else 0, stats=stats)


def inventory_reference(path, meta, body, source):
    category = INVENTORY_FOLDERS[path.parent.name]
    expected_types = {"crafting resource", "ingredient"} if category == "Crafting resource" else {"consumable"}
    if str(meta.get("type", "")).strip().lower() not in expected_types:
        raise ValueError("inventory category and note type disagree")
    row = common(meta, body, source, tier_only=True)
    callout = match(r"^> ?\[!power\|(?:passive|consumable)\][-+]?[^\n]*\n"
                    r"((?:^>[^\n]*\n?)*)", body, "item rules")[1]
    rules = re.sub(r"^>+ ?", "", callout, flags=re.MULTILINE).strip()
    if not rules:
        raise ValueError("empty item rules")
    rules = re.sub(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]",
                   lambda link: link[2] or link[1], rules).replace("**", "")
    item_id = re.sub(r"[^a-z0-9]+", "-", row["name"].lower()).strip("-")
    if not item_id:
        raise ValueError("item name does not yield a stable catalog ID")
    row.update(id="inventory-"+item_id, kind="magic", slot="inventory", hands_required=0)
    row["definition"].update(inventory_reference={"category": category, "rules": rules})
    return row


def build(vault):
    root = vault / "Equipment"
    if not root.is_dir():
        raise ValueError(f"Equipment directory not found in {vault}")
    result = {"equipment": [], "enchantments": [], "base_equipment": [], "review": []}
    seen = set()
    rules = property_rules(root)
    for path in sorted(root.rglob("*.md")):
        source = path.relative_to(vault).as_posix()
        folder = path.parent.name
        if folder not in (*FOLDERS, *BASE_FOLDERS, *INVENTORY_FOLDERS):
            result["review"].append({"path": source, "reason": "category outside automated import"})
            continue
        try:
            meta, body = read_note(path)
            if folder in BASE_FOLDERS:
                row = base_equipment(path, meta, body, source, rules)
                collection = "equipment" if "definition" in row else "base_equipment"
                identity = (collection, row["id"])
                if identity in seen:
                    raise ValueError(f"duplicate base equipment ID {row['id']}")
                seen.add(identity)
                result[collection].append(row)
                continue
            is_enchantment = folder.startswith("Enchantments")
            parser = enchantment if is_enchantment else inventory_reference if folder in INVENTORY_FOLDERS else equipment
            row = parser(path, meta, body, source)
            collection = "enchantments" if is_enchantment else "equipment"
            identity = (collection, row["id"])
            if identity in seen:
                raise ValueError(f"duplicate import ID {row['id']}")
            seen.add(identity)
            result[collection].append(row)
        except (ValueError, yaml.YAMLError) as error:
            result["review"].append({"path": source, "reason": str(error)})
    return result


def sql(result):
    statements = ["begin;"]
    weapon_updates = [{"id": row["id"], "source": row["definition"]["source"]["path"],
                       "properties": row["definition"]["weapon_properties"]}
                      for row in result["equipment"] if row["slot"] == "weapon"]
    for collection, table, fields in (
        ("equipment", "equipment_definitions", ("id", "name", "kind", "slot", "equipment_group", "weapon_mode", "hands_required", "rank", "rarity", "definition", "is_active")),
        ("enchantments", "enchantment_definitions", ("id", "name", "applies_to", "allowed_groups", "weapon_mode", "rank", "rarity", "definition", "is_active")),
    ):
        rows = result[collection]
        if not rows:
            continue
        payload = json.dumps(rows).replace("'", "''")
        columns = ", ".join(fields)
        statements.append(
            f"insert into public.{table} ({columns})\n"
            f"select {columns} from jsonb_populate_recordset(null::public.{table}, '{payload}'::jsonb)\n"
            "on conflict (id) do nothing returning id;"
        )
    if result["base_equipment"]:
        payload = json.dumps(result["base_equipment"]).replace("'", "''")
        statements.append(f"""with source as (
    select * from jsonb_to_recordset('{payload}'::jsonb)
    as row(id text, source text, slot text, equipment_group text, weapon_mode text, hands_required integer, stats jsonb, weapon_properties jsonb)
), matches as (
    select s.*,
      case when e.id is null then 'missing catalog record'
           when (e.slot,e.equipment_group,e.weapon_mode,e.hands_required)
                is distinct from (s.slot,s.equipment_group,s.weapon_mode,s.hands_required)
                or not e.definition @> s.stats then 'catalog rules differ'
           when e.definition ? 'source' and e.definition->'source' <>
                jsonb_build_object('format','obsidian','path',s.source) then 'existing source differs'
           else 'matched' end as status
    from source s left join public.equipment_definitions e on e.id=s.id
), linked as (
    update public.equipment_definitions e
    set definition=e.definition||jsonb_build_object('source',jsonb_build_object('format','obsidian','path',m.source))
      ||case when m.weapon_properties is null then '{{}}'::jsonb else jsonb_build_object('weapon_properties',m.weapon_properties) end
    from matches m where e.id=m.id and m.status='matched'
      and (not e.definition ? 'source' or (m.weapon_properties is not null
           and e.definition->'weapon_properties' is distinct from m.weapon_properties))
    returning e.id
)
select m.id,m.source,case when linked.id is not null then 'linked' else m.status end as status
from matches m left join linked on linked.id=m.id order by m.id;""")
    if weapon_updates:
        payload = json.dumps(weapon_updates).replace("'", "''")
        statements.append(f"""update public.equipment_definitions e
set definition=e.definition||jsonb_build_object('weapon_properties',w.properties)
from jsonb_to_recordset('{payload}'::jsonb) as w(id text,source text,properties jsonb)
where e.id=w.id and e.definition#>>'{{source,path}}'=w.source
  and e.definition->'weapon_properties' is distinct from w.properties
returning e.id;""")
    return "\n\n".join([*statements, "commit;"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("vault", type=Path, help="Obsidian vault root containing Equipment")
    parser.add_argument("--format", choices=("json", "sql"), default="json")
    args = parser.parse_args()
    try:
        result = build(args.vault)
    except ValueError as error:
        parser.error(str(error))
    print(sql(result) if args.format == "sql" else json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
