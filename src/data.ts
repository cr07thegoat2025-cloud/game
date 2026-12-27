// ============================================================
// EMBERFALL DEPTHS — Game Data
// Enemy definitions, item templates, spells, floor themes,
// quests, achievements, and procedural loot generation.
// ============================================================

// ------------------------------------------------------------
// Rarities
// ------------------------------------------------------------
interface RarityDef {
    name: string;
    color: string;
    mult: number;      // stat multiplier
    dropWeight: number;
    priceMult: number;
}

const RARITIES: RarityDef[] = [
    { name: 'Common',     color: '#bdc3c7', mult: 1.0,  dropWeight: 100, priceMult: 1 },
    { name: 'Uncommon',   color: '#2ecc71', mult: 1.25, dropWeight: 45,  priceMult: 2 },
    { name: 'Rare',       color: '#3498db', mult: 1.6,  dropWeight: 22,  priceMult: 4 },
    { name: 'Epic',       color: '#9b59b6', mult: 2.1,  dropWeight: 9,   priceMult: 8 },
    { name: 'Legendary',  color: '#e67e22', mult: 2.8,  dropWeight: 3,   priceMult: 16 }
];

// ------------------------------------------------------------
// Item templates
// ------------------------------------------------------------
interface ItemTemplate {
    id: string;
    name: string;
    icon: string;
    type: string;        // 'weapon' | 'armor' | 'accessory' | 'consumable' | 'key' | 'quest'
    slot?: string;       // equipment slot
    baseDamage?: number;
    baseArmor?: number;
    baseStats?: Record<string, number>;
    weaponKind?: string; // 'sword' | 'axe' | 'bow' | 'staff' | 'dagger' | 'spear' | 'hammer' | 'wand'
    range?: number;      // attack range in px
    attackSpeed?: number;// attacks per second
    critChance?: number;
    price: number;
    desc: string;
    stackable?: boolean;
    usable?: boolean;
    healAmount?: number;
    manaAmount?: number;
    staminaAmount?: number;
}

const ITEM_TEMPLATES: Record<string, ItemTemplate> = {
    // ---- Weapons ----
    rusty_sword:     { id: 'rusty_sword', name: 'Rusty Sword', icon: '🗡️', type: 'weapon', slot: 'weapon', weaponKind: 'sword', baseDamage: 8, range: 58, attackSpeed: 1.6, critChance: 0.05, price: 25, desc: 'A battered blade. Better than bare hands.' },
    iron_sword:      { id: 'iron_sword', name: 'Iron Sword', icon: '⚔️', type: 'weapon', slot: 'weapon', weaponKind: 'sword', baseDamage: 14, range: 60, attackSpeed: 1.7, critChance: 0.07, price: 80, desc: 'Reliable iron, honestly made.' },
    steel_sword:     { id: 'steel_sword', name: 'Steel Sword', icon: '⚔️', type: 'weapon', slot: 'weapon', weaponKind: 'sword', baseDamage: 22, range: 62, attackSpeed: 1.8, critChance: 0.09, price: 220, desc: 'Forged in the old mountain forges.' },
    war_axe:         { id: 'war_axe', name: 'War Axe', icon: '🪓', type: 'weapon', slot: 'weapon', weaponKind: 'axe', baseDamage: 20, range: 56, attackSpeed: 1.2, critChance: 0.12, price: 150, desc: 'Slow, but it hits like a falling tree.' },
    great_axe:       { id: 'great_axe', name: 'Great Axe', icon: '🪓', type: 'weapon', slot: 'weapon', weaponKind: 'axe', baseDamage: 32, range: 60, attackSpeed: 1.0, critChance: 0.15, price: 380, desc: 'Orc-forged. The edge sings.' },
    hunting_bow:     { id: 'hunting_bow', name: 'Hunting Bow', icon: '🏹', type: 'weapon', slot: 'weapon', weaponKind: 'bow', baseDamage: 12, range: 340, attackSpeed: 1.4, critChance: 0.1, price: 120, desc: 'Yew wood, waxed string.' },
    war_bow:         { id: 'war_bow', name: 'War Bow', icon: '🏹', type: 'weapon', slot: 'weapon', weaponKind: 'bow', baseDamage: 20, range: 380, attackSpeed: 1.5, critChance: 0.13, price: 300, desc: 'It can punch through mail at fifty paces.' },
    apprentice_staff:{ id: 'apprentice_staff', name: 'Apprentice Staff', icon: '🪄', type: 'weapon', slot: 'weapon', weaponKind: 'staff', baseDamage: 10, range: 300, attackSpeed: 1.3, critChance: 0.05, price: 110, desc: 'It hums faintly when held.' },
    archmage_staff:  { id: 'archmage_staff', name: 'Archmage Staff', icon: '🔮', type: 'weapon', slot: 'weapon', weaponKind: 'staff', baseDamage: 18, range: 330, attackSpeed: 1.4, critChance: 0.08, price: 340, desc: 'Crowned with a shard of starlight.' },
    dagger:          { id: 'dagger', name: 'Rogue Dagger', icon: '🔪', type: 'weapon', slot: 'weapon', weaponKind: 'dagger', baseDamage: 9, range: 46, attackSpeed: 2.4, critChance: 0.2, price: 90, desc: 'Fast as a whisper.' },
    spear:           { id: 'spear', name: 'Knight Spear', icon: '🔱', type: 'weapon', slot: 'weapon', weaponKind: 'spear', baseDamage: 16, range: 78, attackSpeed: 1.4, critChance: 0.08, price: 160, desc: 'Keep them at arm\'s length.' },
    war_hammer:      { id: 'war_hammer', name: 'War Hammer', icon: '🔨', type: 'weapon', slot: 'weapon', weaponKind: 'hammer', baseDamage: 28, range: 56, attackSpeed: 1.1, critChance: 0.1, price: 320, desc: 'Every blow shakes the earth.' },
    ember_wand:      { id: 'ember_wand', name: 'Ember Wand', icon: '✨', type: 'weapon', slot: 'weapon', weaponKind: 'wand', baseDamage: 13, range: 280, attackSpeed: 1.8, critChance: 0.06, price: 200, desc: 'A coal from the first fire, bound in silver.' },

    // ---- Armor ----
    cloth_robe:      { id: 'cloth_robe', name: 'Cloth Robe', icon: '🥋', type: 'armor', slot: 'body', baseArmor: 2, price: 40, desc: 'Better than rags. Barely.' },
    leather_armor:   { id: 'leather_armor', name: 'Leather Armor', icon: '🦺', type: 'armor', slot: 'body', baseArmor: 5, price: 110, desc: 'Boiled leather, hunter\'s make.' },
    chainmail:       { id: 'chainmail', name: 'Chainmail', icon: '⛓️', type: 'armor', slot: 'body', baseArmor: 9, price: 260, desc: 'A thousand rings, each one true.' },
    plate_armor:     { id: 'plate_armor', name: 'Plate Armor', icon: '🛡️', type: 'armor', slot: 'body', baseArmor: 14, price: 520, desc: 'Full harness of the old order.' },
    iron_helm:       { id: 'iron_helm', name: 'Iron Helm', icon: '⛑️', type: 'armor', slot: 'head', baseArmor: 3, price: 90, desc: 'Dented, but it has saved lives.' },
    circlet:         { id: 'circlet', name: 'Mage Circlet', icon: '👑', type: 'armor', slot: 'head', baseArmor: 1, baseStats: { int: 3 }, price: 150, desc: 'It itches. It also thinks.' },
    leather_boots:   { id: 'leather_boots', name: 'Leather Boots', icon: '🥾', type: 'armor', slot: 'feet', baseArmor: 2, baseStats: { dex: 2 }, price: 80, desc: 'Soft soles for quiet steps.' },
    iron_boots:      { id: 'iron_boots', name: 'Iron Boots', icon: '🥾', type: 'armor', slot: 'feet', baseArmor: 4, price: 160, desc: 'Heavy. Unbreakable.' },
    buckler:         { id: 'buckler', name: 'Buckler', icon: '🛡️', type: 'armor', slot: 'offhand', baseArmor: 4, price: 100, desc: 'Small shield, big difference.' },
    tower_shield:    { id: 'tower_shield', name: 'Tower Shield', icon: '🛡️', type: 'armor', slot: 'offhand', baseArmor: 9, price: 300, desc: 'A wall you carry.' },
    rune_shield:     { id: 'rune_shield', name: 'Rune Shield', icon: '🔰', type: 'armor', slot: 'offhand', baseArmor: 6, baseStats: { int: 2, wis: 2 }, price: 280, desc: 'The runes glow when danger nears.' },
    leather_gloves:  { id: 'leather_gloves', name: 'Leather Gloves', icon: '🧤', type: 'armor', slot: 'hands', baseArmor: 1, baseStats: { dex: 2 }, price: 60, desc: 'Grip like a vice.' },
    gauntlets:       { id: 'gauntlets', name: 'Steel Gauntlets', icon: '🧤', type: 'armor', slot: 'hands', baseArmor: 3, baseStats: { str: 2 }, price: 140, desc: 'For hands that break things.' },

    // ---- Accessories ----
    amulet_of_vigor: { id: 'amulet_of_vigor', name: 'Amulet of Vigor', icon: '📿', type: 'accessory', slot: 'amulet', baseStats: { vit: 4 }, price: 180, desc: 'Warm to the touch. Your heart beats stronger.' },
    amulet_of_minds: { id: 'amulet_of_minds', name: 'Amulet of Minds', icon: '📿', type: 'accessory', slot: 'amulet', baseStats: { int: 4, wis: 2 }, price: 220, desc: 'Whispers of old scholars.' },
    ring_of_swiftness:{ id: 'ring_of_swiftness', name: 'Ring of Swiftness', icon: '💍', type: 'accessory', slot: 'ring', baseStats: { dex: 4 }, price: 200, desc: 'Your shadow lags behind you.' },
    ring_of_the_bear:{ id: 'ring_of_the_bear', name: 'Ring of the Bear', icon: '💍', type: 'accessory', slot: 'ring', baseStats: { str: 4, vit: 2 }, price: 240, desc: 'You feel the bear\'s patience.' },
    sun_amulet:      { id: 'sun_amulet', name: 'The Sun Amulet', icon: '☀️', type: 'accessory', slot: 'amulet', baseStats: { str: 5, int: 5, vit: 5, dex: 5 }, price: 9999, desc: 'The heart of the old sun. It burns with dawn.' },

    // ---- Consumables ----
    health_potion:   { id: 'health_potion', name: 'Health Potion', icon: '🧪', type: 'consumable', stackable: true, usable: true, healAmount: 60, price: 30, desc: 'Tastes of copper and cherries. Restores 60 HP.' },
    mana_potion:     { id: 'mana_potion', name: 'Mana Potion', icon: '🔮', type: 'consumable', stackable: true, usable: true, manaAmount: 50, price: 30, desc: 'Cold as river stone. Restores 50 mana.' },
    stamina_potion:  { id: 'stamina_potion', name: 'Stamina Tonic', icon: '⚡', type: 'consumable', stackable: true, usable: true, staminaAmount: 100, price: 25, desc: 'Bitter. Restores all stamina.' },
    antidote:        { id: 'antidote', name: 'Antidote', icon: '💊', type: 'consumable', stackable: true, usable: true, price: 20, desc: 'Cures poison and burn.' },
    bomb:            { id: 'bomb', name: 'Powder Bomb', icon: '💣', type: 'consumable', stackable: true, usable: true, price: 40, desc: 'Throw it. Duck. Restores nothing but regret.' },
    scroll_teleport: { id: 'scroll_teleport', name: 'Scroll of Blinking', icon: '📜', type: 'consumable', stackable: true, usable: true, price: 50, desc: 'Teleports you a short distance toward your aim.' },
    elixir:          { id: 'elixir', name: 'Elixir of Embers', icon: '🍶', type: 'consumable', stackable: true, usable: true, healAmount: 150, manaAmount: 100, staminaAmount: 100, price: 150, desc: 'Restores everything. Tastes like a bonfire.' },
    bread:           { id: 'bread', name: 'Traveler\'s Bread', icon: '🍞', type: 'consumable', stackable: true, usable: true, healAmount: 25, price: 8, desc: 'Stale, but honest. Restores 25 HP.' },
    fire_flask:      { id: 'fire_flask', name: 'Flask of Flame', icon: '🔥', type: 'consumable', stackable: true, usable: true, price: 45, desc: 'Throw to ignite enemies. Do not shake.' },

    // ---- Keys & Quest ----
    brass_key:       { id: 'brass_key', name: 'Brass Key', icon: '🗝️', type: 'key', price: 0, desc: 'Opens one locked door.' },
    iron_key:        { id: 'iron_key', name: 'Iron Key', icon: '🗝️', type: 'key', price: 0, desc: 'Opens one locked door.' },
    crypt_sigil:     { id: 'crypt_sigil', name: 'Crypt Sigil', icon: '🏺', type: 'quest', price: 0, desc: 'A token of the Crypt Lord. The way down opens.' },
    dragon_heart:    { id: 'dragon_heart', name: 'Dragon Heart', icon: '❤️', type: 'quest', price: 0, desc: 'Still warm. Still beating. Somehow.' }
};

// Item name generation — prefixes & suffixes by rarity
const ITEM_PREFIXES: Record<number, string[]> = {
    0: ['', '', ''],
    1: ['Fine', 'Sturdy', 'Keen', 'Bright'],
    2: ['Glimmering', 'Runed', 'Ancient', 'True'],
    3: ['Voidforged', 'Starlit', 'Doombringer', 'Soulbound'],
    4: ['Dawn\'s Edge', 'Worldsplitter', 'The Last Light', 'Ember\'s Crown']
};

const ITEM_SUFFIXES: Record<number, string[]> = {
    0: ['', '', ''],
    1: ['of the Fox', 'of the Wolf', 'of Embers'],
    2: ['of the Deep', 'of Thunder', 'of Frost'],
    3: ['of the Void', 'of Ruin', 'of the Phoenix'],
    4: ['of the First Dawn', 'of the Endless Night', 'of the Sun']
};

// Affixes that can appear on generated gear
interface AffixDef {
    id: string;
    text: string;
    apply: (stats: Record<string, number>) => void;
    weight: number;
}

const AFFIXES: AffixDef[] = [
    { id: 'might', text: '+{v} Strength', apply: s => { s.str = (s.str || 0) + 3; }, weight: 10 },
    { id: 'agility', text: '+{v} Dexterity', apply: s => { s.dex = (s.dex || 0) + 3; }, weight: 10 },
    { id: 'wisdom', text: '+{v} Intelligence', apply: s => { s.int = (s.int || 0) + 3; }, weight: 10 },
    { id: 'vitality', text: '+{v} Vitality', apply: s => { s.vit = (s.vit || 0) + 3; }, weight: 10 },
    { id: 'fortitude', text: '+{v} max HP', apply: s => { s.maxHp = (s.maxHp || 0) + 20; }, weight: 8 },
    { id: 'arcane', text: '+{v} max Mana', apply: s => { s.maxMp = (s.maxMp || 0) + 15; }, weight: 8 },
    { id: 'swiftness', text: '+{v}% move speed', apply: s => { s.speedPct = (s.speedPct || 0) + 8; }, weight: 7 },
    { id: 'vampiric', text: 'Lifesteal {v}%', apply: s => { s.lifesteal = (s.lifesteal || 0) + 6; }, weight: 5 },
    { id: 'deadly', text: '+{v}% crit chance', apply: s => { s.crit = (s.crit || 0) + 0.08; }, weight: 6 },
    { id: 'regen', text: 'HP regen +{v}/s', apply: s => { s.hpRegen = (s.hpRegen || 0) + 0.6; }, weight: 5 },
    { id: 'thorns', text: 'Thorns {v}', apply: s => { s.thorns = (s.thorns || 0) + 5; }, weight: 5 },
    { id: 'greed', text: '+{v}% gold found', apply: s => { s.goldPct = (s.goldPct || 0) + 15; }, weight: 6 },
    { id: 'frostbite', text: 'Hits slow enemies {v}%', apply: s => { s.slowOnHit = (s.slowOnHit || 0) + 15; }, weight: 4 },
    { id: 'burning', text: 'Hits ignite enemies', apply: s => { s.burnOnHit = (s.burnOnHit || 0) + 1; }, weight: 4 },
    { id: 'armor', text: '+{v} Armor', apply: s => { s.armor = (s.armor || 0) + 3; }, weight: 8 },
    { id: 'damage', text: '+{v} Damage', apply: s => { s.damage = (s.damage || 0) + 4; }, weight: 9 }
];

// ------------------------------------------------------------
// Item instance (a concrete item with generated stats)
// ------------------------------------------------------------
interface ItemInstance {
    uid: number;
    templateId: string;
    name: string;
    icon: string;
    type: string;
    slot?: string;
    rarity: number;
    damage: number;
    armor: number;
    stats: Record<string, number>;
    weaponKind?: string;
    range: number;
    attackSpeed: number;
    critChance: number;
    price: number;
    sellPrice: number;
    desc: string;
    count: number;
    affixText: string[];
    usable?: boolean;
    healAmount?: number;
    manaAmount?: number;
    staminaAmount?: number;
}

let itemUidCounter = 1;

function createItem(templateId: string, rarity: number = 0, floorScale: number = 1): ItemInstance {
    const t = ITEM_TEMPLATES[templateId];
    if (!t) throw new Error('Unknown item template: ' + templateId);
    const r = RARITIES[rarity];
    const stats: Record<string, number> = {};
    if (t.baseStats) {
        for (const k of Object.keys(t.baseStats)) {
            stats[k] = Math.round(t.baseStats[k] * r.mult);
        }
    }
    // Affixes scale with rarity
    const affixText: string[] = [];
    const numAffixes = rarity === 0 ? 0 : rarity === 1 ? 1 : rarity === 2 ? 1 + (randChance(0.5) ? 1 : 0) : rarity === 3 ? 2 + (randChance(0.5) ? 1 : 0) : 3 + (randChance(0.5) ? 1 : 0);
    const usedAffixes = new Set<string>();
    for (let i = 0; i < numAffixes; i++) {
        const pool = AFFIXES.filter(a => !usedAffixes.has(a.id));
        if (pool.length === 0) break;
        const affix = randWeighted(pool.map(a => ({ item: a, weight: a.weight })));
        usedAffixes.add(affix.id);
        affix.apply(stats);
        affixText.push(affix.text.replace('{v}', String(Math.round((stats.str || stats.dex || stats.int || stats.vit || 3)))));
    }

    const scale = 1 + (floorScale - 1) * 0.12;
    const damage = Math.round((t.baseDamage || 0) * r.mult * scale);
    const armor = Math.round((t.baseArmor || 0) * r.mult * scale);

    // Name: prefix + base + suffix
    const prefix = randPick(ITEM_PREFIXES[rarity]);
    const suffix = randPick(ITEM_SUFFIXES[rarity]);
    let name = t.name;
    if (rarity >= 1) {
        name = (prefix ? prefix + ' ' : '') + t.name + (suffix ? ' ' + suffix : '');
    }

    return {
        uid: itemUidCounter++,
        templateId,
        name,
        icon: t.icon,
        type: t.type,
        slot: t.slot,
        rarity,
        damage,
        armor,
        stats,
        weaponKind: t.weaponKind,
        range: t.range || 0,
        attackSpeed: t.attackSpeed || 1,
        critChance: t.critChance || 0,
        price: Math.round(t.price * r.priceMult * scale),
        sellPrice: Math.max(1, Math.round(t.price * r.priceMult * 0.3 * scale)),
        desc: t.desc,
        count: 1,
        affixText,
        usable: t.usable,
        healAmount: t.healAmount,
        manaAmount: t.manaAmount,
        staminaAmount: t.staminaAmount
    };
}

function rollRarity(luck: number = 0, floor: number = 1): number {
    const entries = RARITIES.map((r, i) => ({
        item: i,
        weight: r.dropWeight * (1 + luck * 0.05) * (i > 0 ? 1 + (floor - 1) * 0.08 * i : 1)
    }));
    return randWeighted(entries);
}

function generateLoot(floor: number, luck: number = 0, forceRarity?: number): ItemInstance {
    // Decide category
    const catRoll = Math.random();
    let templateId: string;
    if (catRoll < 0.42) {
        // Weapon
        const weapons = Object.keys(ITEM_TEMPLATES).filter(id => ITEM_TEMPLATES[id].type === 'weapon');
        templateId = randPick(weapons);
    } else if (catRoll < 0.72) {
        // Armor
        const armors = Object.keys(ITEM_TEMPLATES).filter(id => ITEM_TEMPLATES[id].type === 'armor');
        templateId = randPick(armors);
    } else if (catRoll < 0.86) {
        // Accessory
        const accs = Object.keys(ITEM_TEMPLATES).filter(id => ITEM_TEMPLATES[id].type === 'accessory' && id !== 'sun_amulet');
        templateId = randPick(accs);
    } else {
        // Consumable
        const cons = Object.keys(ITEM_TEMPLATES).filter(id => ITEM_TEMPLATES[id].type === 'consumable');
        templateId = randPick(cons);
    }
    const rarity = forceRarity !== undefined ? forceRarity : rollRarity(luck, floor);
    return createItem(templateId, rarity, floor);
}

// ------------------------------------------------------------
// Enemy definitions
// ------------------------------------------------------------
interface EnemyDef {
    id: string;
    name: string;
    icon: string;
    hp: number;
    damage: number;
    speed: number;       // px per second
    radius: number;
    xp: number;
    goldMin: number;
    goldMax: number;
    ai: string;          // 'chase' | 'ranged' | 'charger' | 'flyer' | 'caster' | 'spawner' | 'tank' | 'boss'
    range?: number;      // attack range
    projectileSpeed?: number;
    color: string;
    darkColor: string;
    desc: string;
    abilities: string[];
    lootBonus?: number;  // extra loot chance
    boss?: boolean;
    flying?: boolean;
    phases?: boolean;    // can pass through walls
    regen?: number;      // hp per second
    summons?: string;    // enemy id to summon
    special?: string;
}

const ENEMY_TYPES: Record<string, EnemyDef> = {
    slime: {
        id: 'slime', name: 'Cave Slime', icon: '🟢', hp: 22, damage: 6, speed: 55, radius: 14,
        xp: 8, goldMin: 0, goldMax: 4, ai: 'chase', range: 30,
        color: '#4caf50', darkColor: '#2e7d32',
        desc: 'A mindless ooze. It splits when slain.',
        abilities: ['split'], special: 'split'
    },
    slime_small: {
        id: 'slime_small', name: 'Slimelet', icon: '🟢', hp: 10, damage: 4, speed: 75, radius: 9,
        xp: 4, goldMin: 0, goldMax: 2, ai: 'chase', range: 24,
        color: '#66bb6a', darkColor: '#43a047',
        desc: 'A fragment of a larger slime.',
        abilities: []
    },
    goblin: {
        id: 'goblin', name: 'Goblin Scrapper', icon: '👺', hp: 30, damage: 9, speed: 105, radius: 13,
        xp: 12, goldMin: 3, goldMax: 12, ai: 'chase', range: 32,
        color: '#8bc34a', darkColor: '#558b2f',
        desc: 'Fast, vicious, and fond of shiny things.',
        abilities: ['quickStrike']
    },
    skeleton: {
        id: 'skeleton', name: 'Risen Skeleton', icon: '💀', hp: 38, damage: 11, speed: 80, radius: 13,
        xp: 16, goldMin: 2, goldMax: 10, ai: 'chase', range: 34,
        color: '#e0e0e0', darkColor: '#9e9e9e',
        desc: 'It died once. It refuses to do so again.',
        abilities: ['boneThrow']
    },
    zombie: {
        id: 'zombie', name: 'Crypt Zombie', icon: '🧟', hp: 65, damage: 13, speed: 48, radius: 15,
        xp: 18, goldMin: 1, goldMax: 8, ai: 'chase', range: 34,
        color: '#9e9d24', darkColor: '#5f5c1a',
        desc: 'Slow. Relentless. Immune to poison.',
        abilities: ['poisonImmune']
    },
    spider: {
        id: 'spider', name: 'Venom Spider', icon: '🕷️', hp: 26, damage: 10, speed: 130, radius: 12,
        xp: 14, goldMin: 0, goldMax: 6, ai: 'charger', range: 30,
        color: '#7b1fa2', darkColor: '#4a148c',
        desc: 'Its bite numbs the limb before the venom kills.',
        abilities: ['poisonBite', 'lunge']
    },
    bat: {
        id: 'bat', name: 'Gloom Bat', icon: '🦇', hp: 18, damage: 7, speed: 140, radius: 10,
        xp: 10, goldMin: 0, goldMax: 5, ai: 'flyer', range: 26, flying: true,
        color: '#5e35b1', darkColor: '#311b92',
        desc: 'Blind, deaf, and somehow always behind you.',
        abilities: ['erratic']
    },
    orc: {
        id: 'orc', name: 'Orc Brute', icon: '👹', hp: 85, damage: 18, speed: 78, radius: 16,
        xp: 26, goldMin: 5, goldMax: 20, ai: 'charger', range: 38,
        color: '#558b2f', darkColor: '#33691e',
        desc: 'A wall of muscle with a grudge.',
        abilities: ['charge', 'shout']
    },
    dark_mage: {
        id: 'dark_mage', name: 'Dark Mage', icon: '🧙', hp: 45, damage: 14, speed: 70, radius: 13,
        xp: 30, goldMin: 8, goldMax: 25, ai: 'caster', range: 260, projectileSpeed: 260,
        color: '#6a1b9a', darkColor: '#4a148c',
        desc: 'It bargained with something below. Something answered.',
        abilities: ['bolt', 'teleport', 'frostNova']
    },
    troll: {
        id: 'troll', name: 'Cave Troll', icon: '🧌', hp: 150, damage: 22, speed: 58, radius: 20,
        xp: 45, goldMin: 5, goldMax: 18, ai: 'tank', range: 44, regen: 3,
        color: '#6d4c41', darkColor: '#3e2723',
        desc: 'Its wounds knit themselves shut. Aim for the head.',
        abilities: ['regen', 'slam']
    },
    wraith: {
        id: 'wraith', name: 'Wraith', icon: '👻', hp: 55, damage: 16, speed: 95, radius: 14,
        xp: 38, goldMin: 4, goldMax: 16, ai: 'chase', range: 34, phases: true,
        color: '#b0bec5', darkColor: '#607d8b',
        desc: 'It remembers being alive. It resents the living.',
        abilities: ['phase', 'manaDrain']
    },
    golem: {
        id: 'golem', name: 'Stone Golem', icon: '🗿', hp: 220, damage: 26, speed: 42, radius: 22,
        xp: 60, goldMin: 6, goldMax: 22, ai: 'tank', range: 48,
        color: '#78909c', darkColor: '#455a64',
        desc: 'An ancient guardian. It does not negotiate.',
        abilities: ['rockThrow', 'slam', 'armor']
    },
    cultist: {
        id: 'cultist', name: 'Depth Cultist', icon: '😈', hp: 50, damage: 12, speed: 72, radius: 13,
        xp: 34, goldMin: 10, goldMax: 30, ai: 'spawner', range: 220, projectileSpeed: 230, summons: 'skeleton',
        color: '#c62828', darkColor: '#7f0000',
        desc: 'It raises the dead to do its bidding.',
        abilities: ['summon', 'bolt']
    },
    crypt_lord: {
        id: 'crypt_lord', name: 'The Crypt Lord', icon: '👑', hp: 650, damage: 28, speed: 85, radius: 24,
        xp: 300, goldMin: 100, goldMax: 200, ai: 'boss', range: 52, boss: true,
        color: '#37474f', darkColor: '#102027',
        desc: 'Once a king. Now a warning.',
        abilities: ['summon', 'slam', 'bolt', 'charge', 'phase'], summons: 'skeleton', special: 'cryptLord'
    },
    ember_dragon: {
        id: 'ember_dragon', name: 'Vesskarath, the Ember Dragon', icon: '🐉', hp: 1200, damage: 34, speed: 110, radius: 30,
        xp: 800, goldMin: 300, goldMax: 600, ai: 'boss', range: 60, boss: true, flying: true,
        color: '#e65100', darkColor: '#bf360c',
        desc: 'The last dragon. The first sin. The final ember.',
        abilities: ['fireBreath', 'summon', 'charge', 'slam', 'bolt'], summons: 'goblin', special: 'emberDragon'
    }
};

// ------------------------------------------------------------
// Spells
// ------------------------------------------------------------
interface SpellDef {
    id: string;
    name: string;
    icon: string;
    manaCost: number;
    cooldown: number;
    desc: string;
    kind: string; // 'projectile' | 'aoe' | 'instant' | 'self' | 'target'
    damage: number;
    radius?: number;
    range?: number;
}

const SPELLS: Record<string, SpellDef> = {
    fireball: {
        id: 'fireball', name: 'Fireball', icon: '🔥', manaCost: 12, cooldown: 1.2,
        desc: 'Hurl a ball of flame that explodes on impact, burning all nearby.', kind: 'projectile', damage: 30, radius: 70, range: 420
    },
    frost_nova: {
        id: 'frost_nova', name: 'Frost Nova', icon: '❄️', manaCost: 18, cooldown: 4,
        desc: 'A blast of freezing cold that damages and slows all enemies around you.', kind: 'aoe', damage: 18, radius: 130
    },
    lightning_strike: {
        id: 'lightning_strike', name: 'Lightning Strike', icon: '⚡', manaCost: 20, cooldown: 3,
        desc: 'Call down lightning on the target location. Heavy damage.', kind: 'target', damage: 55, radius: 60, range: 380
    },
    chain_lightning: {
        id: 'chain_lightning', name: 'Chain Lightning', icon: '🌩️', manaCost: 22, cooldown: 3.5,
        desc: 'Lightning that arcs between up to 4 enemies.', kind: 'target', damage: 28, radius: 90, range: 360
    },
    heal: {
        id: 'heal', name: 'Mend Wounds', icon: '💚', manaCost: 25, cooldown: 6,
        desc: 'Restore 45 health. The light of the old order still answers.', kind: 'self', damage: 45
    },
    arcane_shield: {
        id: 'arcane_shield', name: 'Arcane Shield', icon: '🛡️', manaCost: 20, cooldown: 10,
        desc: 'Gain a shield that absorbs 60 damage for 8 seconds.', kind: 'self', damage: 60
    },
    blink: {
        id: 'blink', name: 'Blink', icon: '🌀', manaCost: 10, cooldown: 2.5,
        desc: 'Teleport a short distance toward your aim.', kind: 'target', damage: 0, range: 220
    },
    poison_cloud: {
        id: 'poison_cloud', name: 'Poison Cloud', icon: '☠️', manaCost: 16, cooldown: 5,
        desc: 'A lingering cloud of poison at the target location.', kind: 'target', damage: 8, radius: 80, range: 320
    },
    meteor: {
        id: 'meteor', name: 'Meteor', icon: '☄️', manaCost: 45, cooldown: 9,
        desc: 'Summon a meteor. Massive damage in a large area.', kind: 'target', damage: 90, radius: 110, range: 420
    },
    time_slow: {
        id: 'time_slow', name: 'Hourglass of Ages', icon: '⏳', manaCost: 30, cooldown: 12,
        desc: 'Slow all enemies by 50% for 6 seconds.', kind: 'self', damage: 0
    }
};

// ------------------------------------------------------------
// Floor themes
// ------------------------------------------------------------
interface FloorTheme {
    name: string;
    floorColor: string;
    wallColor: string;
    wallTopColor: string;
    accent: string;
    fogColor: string;
    ambientParticles: string;
    enemyPool: string[];
    enemyWeights: number[];
    roomCount: [number, number];
    trapChance: number;
    chestCount: number;
    barrelCount: number;
    torchCount: number;
    hasBoss: boolean;
    bossId?: string;
    lockedDoors: number;
    shrineChance: number;
    merchantChance: number;
    desc: string;
}

const FLOOR_THEMES: FloorTheme[] = [
    {
        name: 'The Sunken Crypt', floorColor: '#3a3f4a', wallColor: '#23262e', wallTopColor: '#4a4f5c', accent: '#6b7a8f', fogColor: 'rgba(40,50,70,0.10)',
        ambientParticles: 'dust', enemyPool: ['slime', 'goblin', 'skeleton', 'bat'], enemyWeights: [30, 30, 25, 15],
        roomCount: [7, 10], trapChance: 0.03, chestCount: 3, barrelCount: 6, torchCount: 8, hasBoss: false, lockedDoors: 1, shrineChance: 0.6, merchantChance: 0.4,
        desc: 'Water drips somewhere in the dark. The dead do not rest here.'
    },
    {
        name: 'The Sunken Crypt', floorColor: '#363b46', wallColor: '#1f222a', wallTopColor: '#454b58', accent: '#6b7a8f', fogColor: 'rgba(40,50,70,0.12)',
        ambientParticles: 'dust', enemyPool: ['slime', 'goblin', 'skeleton', 'zombie', 'bat'], enemyWeights: [25, 25, 25, 15, 10],
        roomCount: [8, 11], trapChance: 0.04, chestCount: 3, barrelCount: 7, torchCount: 8, hasBoss: false, lockedDoors: 1, shrineChance: 0.6, merchantChance: 0.4,
        desc: 'The air smells of old stone and older grief.'
    },
    {
        name: 'The Weeping Caverns', floorColor: '#4a4038', wallColor: '#2a241e', wallTopColor: '#5c5044', accent: '#8a7a5c', fogColor: 'rgba(70,60,40,0.10)',
        ambientParticles: 'dust', enemyPool: ['goblin', 'spider', 'skeleton', 'zombie', 'bat'], enemyWeights: [25, 25, 20, 15, 15],
        roomCount: [8, 12], trapChance: 0.05, chestCount: 4, barrelCount: 8, torchCount: 7, hasBoss: false, lockedDoors: 2, shrineChance: 0.5, merchantChance: 0.35,
        desc: 'Something skitters just beyond the torchlight.'
    },
    {
        name: 'The Weeping Caverns', floorColor: '#463c34', wallColor: '#27201a', wallTopColor: '#584c40', accent: '#8a7a5c', fogColor: 'rgba(70,60,40,0.12)',
        ambientParticles: 'dust', enemyPool: ['spider', 'orc', 'zombie', 'goblin', 'wraith'], enemyWeights: [25, 20, 20, 20, 15],
        roomCount: [9, 12], trapChance: 0.06, chestCount: 4, barrelCount: 8, torchCount: 7, hasBoss: false, lockedDoors: 2, shrineChance: 0.5, merchantChance: 0.35,
        desc: 'The walls weep. The floor remembers footsteps.'
    },
    {
        name: 'Throne of the Crypt Lord', floorColor: '#2e2a3a', wallColor: '#1a1826', wallTopColor: '#3e3a52', accent: '#7a6a9f', fogColor: 'rgba(60,50,90,0.14)',
        ambientParticles: 'embers', enemyPool: ['skeleton', 'zombie', 'wraith', 'cultist', 'dark_mage'], enemyWeights: [25, 20, 20, 20, 15],
        roomCount: [8, 10], trapChance: 0.05, chestCount: 4, barrelCount: 6, torchCount: 10, hasBoss: true, bossId: 'crypt_lord', lockedDoors: 2, shrineChance: 0.8, merchantChance: 0.3,
        desc: 'A throne of bones. A king who would not die.'
    },
    {
        name: 'The Ember Halls', floorColor: '#4a3228', wallColor: '#2a1c16', wallTopColor: '#5c4030', accent: '#c97a3a', fogColor: 'rgba(120,60,20,0.12)',
        ambientParticles: 'embers', enemyPool: ['orc', 'goblin', 'dark_mage', 'troll', 'cultist'], enemyWeights: [25, 20, 20, 20, 15],
        roomCount: [9, 12], trapChance: 0.06, chestCount: 4, barrelCount: 10, torchCount: 9, hasBoss: false, lockedDoors: 2, shrineChance: 0.5, merchantChance: 0.35,
        desc: 'The stone is warm. The dark here burns.'
    },
    {
        name: 'The Ember Halls', floorColor: '#462e24', wallColor: '#261a14', wallTopColor: '#583a2c', accent: '#c97a3a', fogColor: 'rgba(120,60,20,0.14)',
        ambientParticles: 'embers', enemyPool: ['orc', 'troll', 'dark_mage', 'golem', 'cultist'], enemyWeights: [25, 20, 20, 20, 15],
        roomCount: [9, 13], trapChance: 0.07, chestCount: 5, barrelCount: 10, torchCount: 9, hasBoss: false, lockedDoors: 3, shrineChance: 0.5, merchantChance: 0.3,
        desc: 'Cracks in the floor glow like dying coals.'
    },
    {
        name: 'The Hollow Dark', floorColor: '#2a2e3a', wallColor: '#181a22', wallTopColor: '#3a3e4e', accent: '#5a7a9f', fogColor: 'rgba(30,40,70,0.16)',
        ambientParticles: 'spores', enemyPool: ['wraith', 'dark_mage', 'troll', 'golem', 'spider'], enemyWeights: [25, 20, 20, 20, 15],
        roomCount: [10, 13], trapChance: 0.07, chestCount: 5, barrelCount: 8, torchCount: 8, hasBoss: false, lockedDoors: 3, shrineChance: 0.45, merchantChance: 0.3,
        desc: 'The dark here has weight. It presses on your thoughts.'
    },
    {
        name: 'The Hollow Dark', floorColor: '#262a36', wallColor: '#15171f', wallTopColor: '#363a48', accent: '#5a7a9f', fogColor: 'rgba(30,40,70,0.18)',
        ambientParticles: 'spores', enemyPool: ['wraith', 'golem', 'cultist', 'dark_mage', 'troll'], enemyWeights: [25, 20, 20, 20, 15],
        roomCount: [10, 14], trapChance: 0.08, chestCount: 5, barrelCount: 8, torchCount: 8, hasBoss: false, lockedDoors: 3, shrineChance: 0.45, merchantChance: 0.3,
        desc: 'You can hear the mountain breathing.'
    },
    {
        name: 'The Dragon\'s Maw', floorColor: '#3a1e1e', wallColor: '#221010', wallTopColor: '#4e2a2a', accent: '#e65100', fogColor: 'rgba(140,40,10,0.16)',
        ambientParticles: 'embers', enemyPool: ['cultist', 'dark_mage', 'golem', 'wraith', 'troll'], enemyWeights: [25, 25, 20, 15, 15],
        roomCount: [9, 11], trapChance: 0.06, chestCount: 5, barrelCount: 12, torchCount: 12, hasBoss: true, bossId: 'ember_dragon', lockedDoors: 2, shrineChance: 1.0, merchantChance: 0.5,
        desc: 'The air shimmers. Something enormous sleeps ahead.'
    }
];

// ------------------------------------------------------------
// Quests
// ------------------------------------------------------------
interface QuestDef {
    id: string;
    name: string;
    desc: string;
    type: string; // 'kill' | 'gold' | 'floor' | 'item' | 'boss' | 'potion' | 'chest'
    target: number;
    rewardGold: number;
    rewardXp: number;
    rewardItem?: string;
}

const QUESTS: QuestDef[] = [
    { id: 'first_blood', name: 'First Blood', desc: 'Slay 5 monsters', type: 'kill', target: 5, rewardGold: 40, rewardXp: 30 },
    { id: 'monster_hunter', name: 'Monster Hunter', desc: 'Slay 25 monsters', type: 'kill', target: 25, rewardGold: 120, rewardXp: 100 },
    { id: 'exterminator', name: 'Exterminator', desc: 'Slay 75 monsters', type: 'kill', target: 75, rewardGold: 300, rewardXp: 250 },
    { id: 'gold_digger', name: 'Gold Digger', desc: 'Collect 250 gold', type: 'gold', target: 250, rewardGold: 60, rewardXp: 50 },
    { id: 'treasure_hoarder', name: 'Treasure Hoarder', desc: 'Collect 1000 gold', type: 'gold', target: 1000, rewardGold: 200, rewardXp: 150 },
    { id: 'delver', name: 'Delver', desc: 'Reach floor 3', type: 'floor', target: 3, rewardGold: 80, rewardXp: 80 },
    { id: 'deep_delver', name: 'Deep Delver', desc: 'Reach floor 6', type: 'floor', target: 6, rewardGold: 200, rewardXp: 200 },
    { id: 'abyss_walker', name: 'Abyss Walker', desc: 'Reach floor 9', type: 'floor', target: 9, rewardGold: 400, rewardXp: 400 },
    { id: 'crypt_bane', name: 'Crypt Bane', desc: 'Slay the Crypt Lord', type: 'boss', target: 1, rewardGold: 500, rewardXp: 500, rewardItem: 'crypt_sigil' },
    { id: 'dragon_slayer', name: 'Dragon Slayer', desc: 'Slay Vesskarath, the Ember Dragon', type: 'boss', target: 1, rewardGold: 1500, rewardXp: 1500 },
    { id: 'potion_master', name: 'Potion Master', desc: 'Drink 10 potions', type: 'potion', target: 10, rewardGold: 100, rewardXp: 80 },
    { id: 'treasure_seeker', name: 'Treasure Seeker', desc: 'Open 8 chests', type: 'chest', target: 8, rewardGold: 150, rewardXp: 120 },
    { id: 'artifact_hunter', name: 'Artifact Hunter', desc: 'Find the Sun Amulet', type: 'item', target: 1, rewardGold: 1000, rewardXp: 1000 }
];

// ------------------------------------------------------------
// Achievements
// ------------------------------------------------------------
interface AchievementDef {
    id: string;
    name: string;
    desc: string;
    icon: string;
}

const ACHIEVEMENTS: AchievementDef[] = [
    { id: 'first_steps', name: 'First Steps', desc: 'Begin your descent', icon: '👣' },
    { id: 'slayer_100', name: 'Monster Slayer', desc: 'Slay 100 monsters', icon: '⚔️' },
    { id: 'slayer_250', name: 'Exterminator', desc: 'Slay 250 monsters', icon: '💀' },
    { id: 'rich', name: 'Gold Hoarder', desc: 'Hold 1500 gold at once', icon: '🪙' },
    { id: 'floor5', name: 'Halfway Down', desc: 'Reach floor 5', icon: '🕳️' },
    { id: 'floor10', name: 'The Maw', desc: 'Reach floor 10', icon: '🐉' },
    { id: 'boss1', name: 'King Slayer', desc: 'Defeat the Crypt Lord', icon: '👑' },
    { id: 'boss2', name: 'Dragon Slayer', desc: 'Defeat the Ember Dragon', icon: '🔥' },
    { id: 'level10', name: 'Seasoned Delver', desc: 'Reach level 10', icon: '⭐' },
    { id: 'level20', name: 'Legend of the Deep', desc: 'Reach level 20', icon: '🌟' },
    { id: 'legendary', name: 'Shiny!', desc: 'Find a legendary item', icon: '💎' },
    { id: 'survivor', name: 'Unkillable', desc: 'Survive with less than 5% HP', icon: '❤️‍🔥' },
    { id: 'speedrun', name: 'Swift Descent', desc: 'Reach floor 10 in under 20 minutes', icon: '⏱️' },
    { id: 'pacifist_floor', name: 'Ghost', desc: 'Clear a floor without killing', icon: '👻' },
    { id: 'barrel_boom', name: 'Demolitionist', desc: 'Blow up 10 barrels', icon: '💥' },
    { id: 'merchant_friend', name: 'Best Customer', desc: 'Buy 5 items from merchants', icon: '🛒' },
    { id: 'spell_slinger', name: 'Spell Slinger', desc: 'Cast 50 spells', icon: '🔮' },
    { id: 'dodge_master', name: 'Untouchable', desc: 'Dodge 100 attacks', icon: '💨' }
];

// ------------------------------------------------------------
// Flavor text
// ------------------------------------------------------------
const DEATH_FLAVOR: string[] = [
    'The depths claim another ember...',
    'Your light gutters and dies.',
    'The mountain keeps its secrets. And you.',
    'Somewhere, a bell tolls. It tolls for you.',
    'The dark is patient. It can wait for the next one.',
    'Your bones will make fine company for the others.',
    'The ember fades. The deep remains.',
    'Not all who descend return. You did not.'
];

const FLOOR_ENTER_TEXT: Record<number, string> = {
    1: 'The air is cold and smells of wet stone. Somewhere, water drips.',
    2: 'Deeper now. The torches burn lower.',
    3: 'Webs choke the corners. Something skitters away.',
    4: 'The walls weep. Your boots splash in dark water.',
    5: 'A throne of bones. A king who would not die.',
    6: 'The stone is warm beneath your feet.',
    7: 'Cracks glow like dying coals. The heat rises.',
    8: 'The dark here has weight. It presses on your thoughts.',
    9: 'You can hear the mountain breathing.',
    10: 'The air shimmers. Something enormous sleeps ahead.'
};

const MERCHANT_GREETINGS: string[] = [
    '"Fine wares, traveler. Gold first, questions later."',
    '"Ah, a living one! Rare, down here. I have goods."',
    '"You look like someone who needs an edge. I have edges."',
    '"The deep provides... for those who pay."',
    '"I followed the smell of gold. You smell of gold."'
];

const SHRINE_TEXTS: string[] = [
    'The shrine hums with old light. Warmth spreads through you.',
    'Dust falls from the ceiling as the shrine awakens.',
    'A whisper of the old order: "We remember you, ember-bearer."'
];

// Difficulty multipliers
const DIFFICULTY_MULT: Record<string, { enemyHp: number; enemyDmg: number; loot: number; xp: number }> = {
    'Easy':   { enemyHp: 0.7, enemyDmg: 0.6, loot: 1.3, xp: 1.2 },
    'Normal': { enemyHp: 1.0, enemyDmg: 1.0, loot: 1.0, xp: 1.0 },
    'Hard':   { enemyHp: 1.35, enemyDmg: 1.4, loot: 1.2, xp: 1.3 },
    'Nightmare': { enemyHp: 1.8, enemyDmg: 1.9, loot: 1.5, xp: 1.6 }
};
