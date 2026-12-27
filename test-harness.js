// Smoke test: stub DOM, load game scripts, run dungeon gen + ticks
const fs = require('fs');
const vm = require('vm');

// --- Minimal DOM stubs ---
function makeEl() {
    return {
        style: {},
        classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
        children: [],
        appendChild(c) { this.children.push(c); return c; },
        remove() {},
        addEventListener() {},
        removeEventListener() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
        getContext() { return null; },
        getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; },
        setAttribute() {},
        textContent: '',
        innerHTML: '',
        title: '',
        width: 1280,
        height: 720,
        firstChild: null
    };
}

const elements = {};
const documentStub = {
    getElementById(id) {
        if (!elements[id]) elements[id] = makeEl();
        return elements[id];
    },
    createElement(tag) { return makeEl(); },
    createElementNS(ns, tag) { return makeEl(); },
    querySelectorAll() { return []; },
    addEventListener() {},
    head: makeEl(),
    body: makeEl()
};

const localStorageStub = {
    _data: {},
    getItem(k) { return this._data[k] || null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; }
};

const sandbox = {
    console,
    Math,
    JSON,
    Date,
    performance: { now: () => Date.now() },
    setTimeout: (fn) => 0,
    setInterval: () => 0,
    clearTimeout: () => {},
    clearInterval: () => {},
    requestAnimationFrame: () => {},
    localStorage: localStorageStub,
    document: documentStub,
    window: {
        addEventListener() {},
        innerWidth: 1280,
        innerHeight: 720,
        AudioContext: undefined,
        devicePixelRatio: 1
    },
    navigator: { maxTouchPoints: 0 },
    KeyboardEvent: class {},
    navigator2: undefined
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);

const files = ['utils.js', 'audio.js', 'data.js', 'dungeon.js', 'entities.js', 'combat.js', 'effects.js', 'render.js', 'ui.js', 'save.js', 'main.js'];
for (const f of files) {
    const code = fs.readFileSync('js/' + f, 'utf8');
    try {
        vm.runInContext(code, sandbox, { filename: f });
        console.log('✓ loaded', f);
    } catch (e) {
        console.error('✗ FAILED to load', f, ':', e.message);
        console.error(e.stack.split('\n').slice(0, 4).join('\n'));
        process.exit(1);
    }
}

// --- Run game logic tests ---
const test = `
(function() {
    const results = [];
    function assert(cond, msg) {
        if (!cond) { results.push('FAIL: ' + msg); }
        else { results.push('ok: ' + msg); }
    }

    // 1. Dungeon generation for all 10 floors
    for (let f = 1; f <= 10; f++) {
        const d = generateFloor(f);
        assert(d.rooms.length >= 5, 'floor ' + f + ' has rooms (' + d.rooms.length + ')');
        assert(d.stairsPos !== null, 'floor ' + f + ' has stairs');
        assert(d.props.length > 0, 'floor ' + f + ' has props (' + d.props.length + ')');
        // Connectivity: stairs reachable from start
        const walkable = (tx, ty) => {
            if (tx < 0 || ty < 0 || tx >= d.w || ty >= d.h) return false;
            const t = d.tiles[ty][tx];
            return t === TILE.FLOOR || t === TILE.DOOR || t === TILE.LOCKED_DOOR || t === TILE.STAIRS || t === TILE.TRAP_SPIKE || t === TILE.TRAP_DART;
        };
        const reach = floodFill(d.playerStart.tx, d.playerStart.ty, walkable);
        assert(reach.has(d.stairsPos.tx + ',' + d.stairsPos.ty), 'floor ' + f + ' stairs reachable');
        // Boss floors
        if (d.theme.hasBoss) {
            assert(d.bossRoom !== null, 'floor ' + f + ' has boss room');
        }
    }

    // 2. Item generation
    for (let i = 0; i < 50; i++) {
        const item = generateLoot(5, 2);
        assert(item.name && item.name.length > 0, 'loot has name');
        assert(item.rarity >= 0 && item.rarity <= 4, 'loot rarity valid');
    }
    const leg = createItem('steel_sword', 4, 5);
    assert(leg.rarity === 4, 'legendary created');
    assert(leg.damage > createItem('steel_sword', 0, 5).damage, 'legendary stronger than common');

    // 3. Player creation & stats
    Dungeon = generateFloor(1);
    Player = new PlayerEntity(100, 100);
    assert(Player.maxHp > 50, 'player has HP (' + Player.maxHp + ')');
    assert(Player.meleeDamage > 5, 'player melee damage (' + Player.meleeDamage + ')');
    assert(Player.equipment.weapon !== null, 'player has weapon');
    assert(Player.inventory.length >= 5, 'player has starting items');

    // 4. Enemy creation for all types
    const enemyIds = Object.keys(ENEMY_TYPES);
    assert(enemyIds.length >= 14, 'at least 14 enemy types (' + enemyIds.length + ')');
    for (const id of enemyIds) {
        const e = new EnemyEntity(id, 200, 200, 3);
        assert(e.maxHp > 0, id + ' has HP');
        assert(e.damage > 0, id + ' has damage');
        assert(e.xpValue > 0, id + ' has XP');
    }

    // 5. Spells
    const spellIds = Object.keys(SPELLS);
    assert(spellIds.length >= 10, 'at least 10 spells (' + spellIds.length + ')');

    // 6. Simulate combat ticks
    Entities = [Player];
    for (let i = 0; i < 5; i++) {
        const e = new EnemyEntity('goblin', 300 + i * 30, 300, 1);
        e.hasAggro = true;
        Entities.push(e);
    }
    for (let tick = 0; tick < 120; tick++) {
        Player.update(1/60);
        for (const e of Entities) { if (e !== Player) e.update(1/60); }
        Entities = Entities.filter(e => !e.dead);
    }
    assert(true, '120 combat ticks ran without crashing');

    // 7. Player attacks
    Player.tryAttack();
    Player.tryDodge();
    Player.tryCast(0);
    assert(true, 'attack/dodge/cast ran');

    // 8. XP & level up
    const lvlBefore = Player.level;
    Player.gainXP(10000);
    assert(Player.level > lvlBefore, 'player leveled up (' + lvlBefore + ' -> ' + Player.level + ')');
    assert(Player.pendingLevelUps >= 0, 'pending level ups tracked');

    // 9. Potions
    Player.hp = 1;
    Player.drinkPotion('hp');
    assert(Player.hp > 1, 'potion healed (' + Player.hp + ')');

    // 10. Inventory ops
    const it = generateLoot(3, 0);
    const added = Player.addItem(it);
    assert(added, 'item added to inventory');
    Player.equip(it);
    assert(true, 'equip ran');

    // 11. Pathfinding
    const path = findPath(1, 1, Dungeon.w - 2, Dungeon.h - 2, (tx, ty) => isTileWalkable(Dungeon, tx, ty));
    assert(Array.isArray(path), 'pathfinding returned array');

    // 12. Save/load roundtrip
    Game.floor = 1;
    SaveSystem.save();
    assert(SaveSystem.hasSave(), 'save exists');
    const loaded = SaveSystem.load();
    assert(loaded, 'save loaded');

    console.log(results.join('\\n'));
    const fails = results.filter(r => r.startsWith('FAIL'));
    console.log('\\n=== ' + (results.length - fails.length) + '/' + results.length + ' passed ===');
    if (fails.length > 0) process.exit(1);
})();
`;

try {
    vm.runInContext(test, sandbox, { filename: 'test' });
} catch (e) {
    console.error('TEST CRASH:', e.message);
    console.error(e.stack.split('\n').slice(0, 8).join('\n'));
    process.exit(1);
}
