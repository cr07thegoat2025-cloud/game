// ============================================================
// EMBERFALL DEPTHS — Entities
// Player, enemies (with AI state machines), and item drops.
// ============================================================
// ------------------------------------------------------------
// Global game state (shared across all modules)
// ------------------------------------------------------------
const Game = {
    state: 'menu', // 'menu' | 'playing' | 'paused' | 'inventory' | 'character' | 'shop' | 'levelup' | 'gameover' | 'victory' | 'help'
    floor: 1,
    time: 0,
    playTime: 0,
    killsThisFloor: 0,
    endless: false,
    victory: false,
    bossDefeated: false,
    sunAmuletFound: false,
    startedAt: 0,
    shakeTime: 0,
    shakeMag: 0,
    hitStop: 0,
    slowmo: 1,
    stats: {
        totalKills: 0,
        totalGold: 0,
        chestsOpened: 0,
        potionsUsed: 0,
        spellsCast: 0,
        barrelsBlown: 0,
        merchantsBought: 0,
        dodges: 0,
        deaths: 0,
        floorsCleared: 0
    }
};
const Input = {
    keys: {},
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseRightDown: false,
    mouseClicked: false,
    attackHeld: false,
    blockHeld: false,
    touchMode: false,
    joyActive: false,
    joyId: -1,
    joyOriginX: 0,
    joyOriginY: 0,
    joyDX: 0,
    joyDY: 0,
    touchButtons: {}
};
let Entities = [];
let Projectiles = [];
let Particles = [];
let FloatTexts = [];
let Dungeon = null;
let Player = null;
const Camera = {
    x: 0, y: 0,
    shakeX: 0, shakeY: 0
};
function addShake(mag, time) {
    if (!AudioSys.settings.shake)
        return;
    Game.shakeMag = Math.max(Game.shakeMag, mag);
    Game.shakeTime = Math.max(Game.shakeTime, time);
}
function addHitStop(time) {
    Game.hitStop = Math.max(Game.hitStop, time);
}
// ------------------------------------------------------------
// Entity base
// ------------------------------------------------------------
class Entity {
    constructor(x, y) {
        this.vx = 0;
        this.vy = 0;
        this.r = 14;
        this.hp = 10;
        this.maxHp = 10;
        this.dead = false;
        this.facing = 0; // radians
        this.animTime = 0;
        this.walkCycle = 0;
        this.moving = false;
        this.statuses = [];
        this.flashTimer = 0;
        this.knockX = 0;
        this.knockY = 0;
        this.isPlayer = false;
        this.isEnemy = false;
        this.type = 'entity';
        this.slowFactor = 1;
        this.x = x;
        this.y = y;
    }
    get tileX() { return Math.floor(this.x / TILE_SIZE); }
    get tileY() { return Math.floor(this.y / TILE_SIZE); }
    // Move with tile collision (axis separated)
    moveWithCollision(dt) {
        if (!Dungeon)
            return;
        const speed = this.slowFactor;
        // X axis
        this.x += this.vx * dt * speed;
        this.resolveCollision(true);
        // Y axis
        this.y += this.vy * dt * speed;
        this.resolveCollision(false);
        // Knockback decay
        this.x += this.knockX * dt;
        this.y += this.knockY * dt;
        this.knockX *= Math.pow(0.001, dt);
        this.knockY *= Math.pow(0.001, dt);
        if (Math.abs(this.knockX) < 1)
            this.knockX = 0;
        if (Math.abs(this.knockY) < 1)
            this.knockY = 0;
    }
    resolveCollision(isX) {
        if (!Dungeon)
            return;
        const r = this.r;
        const minTx = Math.floor((this.x - r) / TILE_SIZE);
        const maxTx = Math.floor((this.x + r) / TILE_SIZE);
        const minTy = Math.floor((this.y - r) / TILE_SIZE);
        const maxTy = Math.floor((this.y + r) / TILE_SIZE);
        for (let ty = minTy; ty <= maxTy; ty++) {
            for (let tx = minTx; tx <= maxTx; tx++) {
                if (!this.isSolidTile(tx, ty))
                    continue;
                // Push out
                const tileLeft = tx * TILE_SIZE;
                const tileRight = tileLeft + TILE_SIZE;
                const tileTop = ty * TILE_SIZE;
                const tileBottom = tileTop + TILE_SIZE;
                if (isX) {
                    if (this.vx > 0)
                        this.x = tileLeft - r - 0.01;
                    else if (this.vx < 0)
                        this.x = tileRight + r + 0.01;
                }
                else {
                    if (this.vy > 0)
                        this.y = tileTop - r - 0.01;
                    else if (this.vy < 0)
                        this.y = tileBottom + r + 0.01;
                }
            }
        }
    }
    isSolidTile(tx, ty) {
        if (!Dungeon)
            return true;
        const t = tileAt(Dungeon, tx, ty);
        if (t === TILE.WALL || t === TILE.LAVA || t === TILE.SECRET || t === TILE.LOCKED_DOOR)
            return true;
        // Props that block
        const prop = getPropAt(Dungeon, tx, ty);
        if (prop && (prop.kind === 'pillar' || prop.kind === 'statue' || prop.kind === 'shrine'))
            return true;
        return false;
    }
    // Status effects
    addStatus(s) {
        const existing = this.statuses.find(e => e.id === s.id);
        if (existing && !s.stackable) {
            existing.remaining = Math.max(existing.remaining, s.duration);
            existing.magnitude = s.magnitude;
            return;
        }
        this.statuses.push(s);
    }
    hasStatus(id) {
        return this.statuses.some(e => e.id === id);
    }
    getStatus(id) {
        return this.statuses.find(e => e.id === id);
    }
    removeStatus(id) {
        this.statuses = this.statuses.filter(e => e.id !== id);
    }
    updateStatuses(dt) {
        for (let i = this.statuses.length - 1; i >= 0; i--) {
            const s = this.statuses[i];
            s.remaining -= dt;
            s.tickTimer -= dt;
            if (s.tickTimer <= 0) {
                s.tickTimer = s.tickRate;
                this.onStatusTick(s);
            }
            if (s.remaining <= 0) {
                this.statuses.splice(i, 1);
            }
        }
        // Slow factor from freeze/slow
        let slow = 1;
        for (const s of this.statuses) {
            if (s.id === 'freeze')
                slow = Math.min(slow, 0.35);
            if (s.id === 'slow')
                slow = Math.min(slow, 1 - s.magnitude);
            if (s.id === 'stun')
                slow = 0;
        }
        this.slowFactor = slow;
    }
    onStatusTick(s) {
        // Overridden by subclasses
    }
    takeDamage(amount, source, dmgType = 'physical', opts) {
        // Overridden by subclasses
    }
    heal(amount) {
        if (this.dead)
            return;
        this.hp = Math.min(this.maxHp, this.hp + amount);
    }
    update(dt) {
        this.animTime += dt;
        if (this.flashTimer > 0)
            this.flashTimer -= dt;
        this.updateStatuses(dt);
    }
}
// ------------------------------------------------------------
// Player
// ------------------------------------------------------------
class PlayerEntity extends Entity {
    constructor(x, y) {
        super(x, y);
        this.level = 1;
        this.xp = 0;
        this.xpNext = 100;
        this.gold = 0;
        this.stats = { str: 5, dex: 5, int: 5, vit: 5, wis: 5, luck: 3 };
        this.equipment = {
            weapon: null, body: null, head: null, feet: null, offhand: null, hands: null, amulet: null, ring: null
        };
        this.inventory = [];
        this.knownSpells = ['fireball'];
        this.spellSlots = ['fireball', null, null, null];
        this.spellCooldowns = {};
        this.attackCooldown = 0;
        this.dodgeTimer = 0;
        this.dodgeCooldown = 0;
        this.invincibleTimer = 0;
        this.blocking = false;
        this.mp = 50;
        this.sp = 100;
        this.stepTimer = 0;
        this.swingAnim = 0;
        this.castAnim = 0;
        this.hurtTimer = 0;
        this.shieldHp = 0;
        this.shieldTimer = 0;
        this.keys = 0;
        this.pendingLevelUps = 0;
        this.isPlayer = true;
        this.type = 'player';
        this.r = 13;
        // Starting gear
        this.equipment.weapon = createItem('iron_sword');
        this.equipment.body = createItem('leather_armor');
        this.inventory.push(createItem('health_potion'));
        this.inventory.push(createItem('health_potion'));
        this.inventory.push(createItem('health_potion'));
        this.inventory.push(createItem('mana_potion'));
        this.inventory.push(createItem('mana_potion'));
        this.inventory.push(createItem('stamina_potion'));
        this.inventory.push(createItem('bread'));
        this.recalcStats();
        this.hp = this.maxHp;
        this.mp = this.maxMp;
    }
    // ---- Derived stats ----
    getDerived() {
        const d = {
            str: this.stats.str, dex: this.stats.dex, int: this.stats.int,
            vit: this.stats.vit, wis: this.stats.wis, luck: this.stats.luck,
            maxHpBonus: 0, maxMpBonus: 0, armor: 0, damage: 0, speedPct: 0,
            lifesteal: 0, crit: 0, hpRegen: 0, thorns: 0, goldPct: 0, slowOnHit: 0, burnOnHit: 0
        };
        for (const slot of Object.keys(this.equipment)) {
            const item = this.equipment[slot];
            if (!item)
                continue;
            d.armor += item.armor;
            d.damage += item.damage;
            for (const k of Object.keys(item.stats)) {
                const v = item.stats[k];
                if (k === 'maxHp')
                    d.maxHpBonus += v;
                else if (k === 'maxMp')
                    d.maxMpBonus += v;
                else if (k === 'armor')
                    d.armor += v;
                else if (k === 'damage')
                    d.damage += v;
                else if (k === 'speedPct')
                    d.speedPct += v;
                else if (k === 'lifesteal')
                    d.lifesteal += v;
                else if (k === 'crit')
                    d.crit += v;
                else if (k === 'hpRegen')
                    d.hpRegen += v;
                else if (k === 'thorns')
                    d.thorns += v;
                else if (k === 'goldPct')
                    d.goldPct += v;
                else if (k === 'slowOnHit')
                    d.slowOnHit += v;
                else if (k === 'burnOnHit')
                    d.burnOnHit += v;
                else if (d[k] !== undefined)
                    d[k] += v;
            }
        }
        return d;
    }
    recalcStats() {
        const d = this.getDerived();
        const oldMaxHp = this.maxHp;
        this.maxHp = Math.round(80 + d.vit * 8 + d.maxHpBonus);
        this.maxMp = Math.round(40 + d.int * 4 + d.wis * 3 + d.maxMpBonus);
        this.maxSp = Math.round(100 + d.dex * 2);
        if (this.hp > this.maxHp)
            this.hp = this.maxHp;
        if (oldMaxHp > 0 && this.hp / oldMaxHp < 0.3 && this.maxHp > oldMaxHp) {
            // keep ratio-ish; do nothing special
        }
        this.mp = Math.min(this.mp, this.maxMp);
        this.sp = Math.min(this.sp, this.maxSp);
    }
    get maxMp() { return this._maxMp || 50; }
    set maxMp(v) { this._maxMp = v; }
    get maxSp() { return this._maxSp || 100; }
    set maxSp(v) { this._maxSp = v; }
    get moveSpeed() {
        const d = this.getDerived();
        return (145 + d.dex * 1.6) * (1 + d.speedPct / 100);
    }
    get meleeDamage() {
        const d = this.getDerived();
        const w = this.equipment.weapon;
        const base = w ? w.damage : 4;
        return base + d.str * 0.9 + d.damage;
    }
    get magicDamage() {
        const d = this.getDerived();
        const w = this.equipment.weapon;
        const base = w && (w.weaponKind === 'staff' || w.weaponKind === 'wand') ? w.damage : 0;
        return base + d.int * 1.3 + d.damage * 0.5;
    }
    get armorValue() {
        const d = this.getDerived();
        return d.armor + d.vit * 0.4;
    }
    get critChance() {
        const d = this.getDerived();
        const w = this.equipment.weapon;
        return 0.05 + d.dex * 0.008 + (w ? w.critChance : 0) + d.crit;
    }
    get hpRegen() {
        const d = this.getDerived();
        return 0.4 + d.vit * 0.04 + d.hpRegen;
    }
    get mpRegen() {
        const d = this.getDerived();
        return 0.8 + d.wis * 0.12;
    }
    get luckValue() {
        return this.getDerived().luck;
    }
    // ---- Inventory ----
    addItem(item) {
        // Stack consumables
        if (item.type === 'consumable') {
            const existing = this.inventory.find(i => i.templateId === item.templateId && i.rarity === item.rarity);
            if (existing) {
                existing.count += item.count;
                return true;
            }
        }
        if (this.inventory.length >= 30)
            return false;
        this.inventory.push(item);
        return true;
    }
    removeItem(uid, count = 1) {
        const idx = this.inventory.findIndex(i => i.uid === uid);
        if (idx < 0)
            return;
        const item = this.inventory[idx];
        item.count -= count;
        if (item.count <= 0)
            this.inventory.splice(idx, 1);
    }
    countItem(templateId) {
        let n = 0;
        for (const i of this.inventory) {
            if (i.templateId === templateId)
                n += i.count;
        }
        return n;
    }
    findItem(templateId) {
        return this.inventory.find(i => i.templateId === templateId);
    }
    equip(item) {
        if (!item.slot)
            return;
        const current = this.equipment[item.slot];
        // Remove from inventory
        this.removeItem(item.uid, 1);
        // Unequip current back to inventory
        if (current) {
            this.inventory.push(current);
        }
        this.equipment[item.slot] = item;
        this.recalcStats();
        AudioSys.play('equip');
    }
    unequip(slot) {
        const item = this.equipment[slot];
        if (!item)
            return;
        if (this.inventory.length >= 30) {
            UI.toast('Inventory full!', 'bad');
            return;
        }
        this.equipment[slot] = null;
        this.inventory.push(item);
        this.recalcStats();
        AudioSys.play('uiClick');
    }
    // ---- Potions ----
    drinkPotion(kind) {
        const map = { hp: 'health_potion', mp: 'mana_potion', sp: 'stamina_potion' };
        const item = this.findItem(map[kind]);
        if (!item) {
            UI.toast('No ' + kind.toUpperCase() + ' potion!', 'bad');
            AudioSys.play('error');
            return;
        }
        if (kind === 'hp' && this.hp >= this.maxHp) {
            UI.toast('Health already full', 'bad');
            return;
        }
        if (kind === 'mp' && this.mp >= this.maxMp) {
            UI.toast('Mana already full', 'bad');
            return;
        }
        this.removeItem(item.uid, 1);
        if (item.healAmount)
            this.heal(item.healAmount);
        if (item.manaAmount)
            this.mp = Math.min(this.maxMp, this.mp + item.manaAmount);
        if (item.staminaAmount)
            this.sp = Math.min(this.maxSp, this.sp + item.staminaAmount);
        Game.stats.potionsUsed++;
        AudioSys.play('potion');
        spawnParticles(this.x, this.y, 'heal', 10);
        UI.healFlash();
        QuestSystem.progress('potion', 1);
        UI.updateHUD();
    }
    useItem(item) {
        if (item.templateId === 'bomb') {
            this.removeItem(item.uid, 1);
            throwBomb(this);
            return;
        }
        if (item.templateId === 'fire_flask') {
            this.removeItem(item.uid, 1);
            throwFlask(this);
            return;
        }
        if (item.templateId === 'scroll_teleport') {
            this.removeItem(item.uid, 1);
            blinkPlayer(this, 260);
            return;
        }
        if (item.templateId === 'antidote') {
            this.removeItem(item.uid, 1);
            this.removeStatus('poison');
            this.removeStatus('burn');
            AudioSys.play('potion');
            UI.toast('Cleansed!', 'good');
            return;
        }
        if (item.healAmount || item.manaAmount || item.staminaAmount) {
            this.removeItem(item.uid, 1);
            if (item.healAmount)
                this.heal(item.healAmount);
            if (item.manaAmount)
                this.mp = Math.min(this.maxMp, this.mp + item.manaAmount);
            if (item.staminaAmount)
                this.sp = Math.min(this.maxSp, this.sp + item.staminaAmount);
            Game.stats.potionsUsed++;
            AudioSys.play('potion');
            spawnParticles(this.x, this.y, 'heal', 10);
            UI.healFlash();
            QuestSystem.progress('potion', 1);
            return;
        }
        if (item.type === 'key') {
            UI.toast('Keys are used automatically on locked doors.', 'info');
            return;
        }
        UI.toast('Cannot use this item.', 'bad');
    }
    // ---- Combat ----
    tryAttack() {
        if (this.attackCooldown > 0 || this.dead)
            return;
        const weapon = this.equipment.weapon;
        const kind = weapon ? weapon.weaponKind : 'sword';
        const speed = weapon ? weapon.attackSpeed : 1.5;
        this.attackCooldown = 1 / speed;
        this.swingAnim = 1;
        if (kind === 'bow' || kind === 'staff' || kind === 'wand') {
            // Ranged attack
            const isMagic = kind === 'staff' || kind === 'wand';
            const range = weapon ? weapon.range : 300;
            AudioSys.play(isMagic ? 'cast' : 'shoot');
            const dmg = isMagic ? this.magicDamage : this.meleeDamage;
            spawnProjectile({
                x: this.x, y: this.y - 6,
                vx: Math.cos(this.facing) * 520, vy: Math.sin(this.facing) * 520,
                damage: dmg, fromPlayer: true,
                kind: isMagic ? 'magicBolt' : 'arrow',
                range, critChance: this.critChance,
                source: this
            });
            this.castAnim = 1;
        }
        else {
            // Melee swing
            AudioSys.play(kind === 'axe' || kind === 'hammer' ? 'swingHeavy' : 'swing');
            const range = weapon ? weapon.range : 56;
            const arc = kind === 'spear' ? 0.7 : 1.9;
            meleeArcAttack(this, range, arc, this.meleeDamage, this.critChance);
        }
    }
    tryDodge() {
        if (this.dodgeCooldown > 0 || this.sp < 20 || this.dead)
            return;
        this.sp -= 20;
        this.dodgeTimer = 0.32;
        this.dodgeCooldown = 0.55;
        this.invincibleTimer = Math.max(this.invincibleTimer, 0.38);
        Game.stats.dodges++;
        AudioSys.play('dodge');
        spawnParticles(this.x, this.y, 'dust', 8);
        // Dodge in movement direction (or facing)
        const mv = getMoveVector();
        let dx = mv.x, dy = mv.y;
        if (dx === 0 && dy === 0) {
            dx = Math.cos(this.facing);
            dy = Math.sin(this.facing);
        }
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        this.knockX += (dx / len) * 420;
        this.knockY += (dy / len) * 420;
    }
    tryCast(slotIndex) {
        const spellId = this.spellSlots[slotIndex];
        if (!spellId)
            return;
        const spell = SPELLS[spellId];
        if (!spell)
            return;
        if ((this.spellCooldowns[spellId] || 0) > 0)
            return;
        if (this.mp < spell.manaCost) {
            UI.toast('Not enough mana!', 'bad');
            AudioSys.play('error');
            return;
        }
        this.mp -= spell.manaCost;
        this.spellCooldowns[spellId] = spell.cooldown;
        Game.stats.spellsCast++;
        castSpell(this, spell);
        UI.updateHUD();
    }
    learnSpell(spellId) {
        if (this.knownSpells.includes(spellId))
            return;
        this.knownSpells.push(spellId);
        const emptySlot = this.spellSlots.findIndex(s => !s);
        if (emptySlot >= 0)
            this.spellSlots[emptySlot] = spellId;
        UI.toast('Learned: ' + SPELLS[spellId].name + ' ' + SPELLS[spellId].icon, 'good');
    }
    // ---- XP / Level ----
    gainXP(amount) {
        const diff = DIFFICULTY_MULT[AudioSys.settings.difficulty] || DIFFICULTY_MULT['Normal'];
        amount = Math.round(amount * diff.xp);
        this.xp += amount;
        addFloatText(this.x, this.y - 30, '+' + amount + ' XP', '#ffd700', 13);
        while (this.xp >= this.xpNext) {
            this.xp -= this.xpNext;
            this.level++;
            this.xpNext = Math.round(100 * Math.pow(this.level, 1.35));
            this.pendingLevelUps++;
            AudioSys.play('levelup');
            spawnParticles(this.x, this.y, 'levelup', 30);
            if (this.level === 10)
                AchievementSystem.unlock('level10');
            if (this.level === 20)
                AchievementSystem.unlock('level20');
        }
        if (this.pendingLevelUps > 0 && Game.state === 'playing') {
            UI.showLevelUp();
        }
    }
    applyLevelUpChoice(choiceId) {
        switch (choiceId) {
            case 'might':
                this.stats.str += 2;
                UI.toast('+2 Strength', 'good');
                break;
            case 'agility':
                this.stats.dex += 2;
                UI.toast('+2 Dexterity', 'good');
                break;
            case 'mind':
                this.stats.int += 2;
                UI.toast('+2 Intelligence', 'good');
                break;
            case 'vitality':
                this.stats.vit += 2;
                UI.toast('+2 Vitality', 'good');
                break;
            case 'wisdom':
                this.stats.wis += 2;
                UI.toast('+2 Wisdom', 'good');
                break;
            case 'luck':
                this.stats.luck += 2;
                UI.toast('+2 Luck', 'good');
                break;
            case 'heal':
                this.heal(this.maxHp * 0.5);
                this.mp = this.maxMp;
                UI.toast('Fully restored!', 'good');
                break;
            case 'spell':
                // Learn a random unlearned spell
                const unlearned = Object.keys(SPELLS).filter(id => !this.knownSpells.includes(id));
                if (unlearned.length > 0) {
                    this.learnSpell(randPick(unlearned));
                }
                else {
                    this.stats.int += 2;
                    UI.toast('+2 Intelligence (all spells known)', 'good');
                }
                break;
            case 'gold':
                this.gold += 75 + this.level * 10;
                UI.toast('Found ' + (75 + this.level * 10) + ' gold!', 'good');
                break;
        }
        this.recalcStats();
        this.pendingLevelUps--;
        AudioSys.play('quest');
        if (this.pendingLevelUps > 0) {
            UI.showLevelUp();
        }
        else {
            UI.hideScreen('screen-levelup');
            Game.state = 'playing';
        }
        UI.updateHUD();
    }
    // ---- Damage ----
    takeDamage(amount, source, dmgType = 'physical', opts) {
        if (this.dead || this.invincibleTimer > 0)
            return;
        // Shield absorbs first
        if (this.shieldHp > 0) {
            const absorbed = Math.min(this.shieldHp, amount);
            this.shieldHp -= absorbed;
            amount -= absorbed;
            spawnParticles(this.x, this.y, 'shield', 4);
            if (amount <= 0) {
                AudioSys.play('shield');
                return;
            }
        }
        // Armor reduction
        const armor = this.armorValue;
        const reduction = armor / (armor + 40);
        let finalDmg = amount * (1 - reduction);
        // Blocking
        if (this.blocking && this.sp > 0) {
            finalDmg *= 0.3;
            this.sp = Math.max(0, this.sp - amount * 0.6);
            AudioSys.play('block');
            spawnParticles(this.x, this.y, 'spark', 5);
        }
        finalDmg = Math.max(1, Math.round(finalDmg));
        this.hp -= finalDmg;
        this.flashTimer = 0.15;
        this.hurtTimer = 0.3;
        AudioSys.play('hurt');
        UI.damageFlash();
        addShake(4, 0.15);
        addFloatText(this.x + rand(-10, 10), this.y - 24, '-' + finalDmg, '#ff6b6b', 15);
        spawnParticles(this.x, this.y, 'blood', 6);
        // Knockback
        if (opts && opts.knockback && opts.angle !== undefined) {
            this.knockX += Math.cos(opts.angle) * opts.knockback;
            this.knockY += Math.sin(opts.angle) * opts.knockback;
        }
        // Thorns reflect
        const d = this.getDerived();
        if (d.thorns > 0 && source && !source.isPlayer) {
            dealDamage(this, source, d.thorns, 'physical');
        }
        if (this.hp <= 0) {
            this.hp = 0;
            this.die();
        }
        UI.updateHUD();
    }
    die() {
        this.dead = true;
        Game.stats.deaths++;
        AudioSys.play('death');
        AudioSys.play('gameover');
        spawnParticles(this.x, this.y, 'blood', 40);
        spawnParticles(this.x, this.y, 'soul', 20);
        addShake(10, 0.5);
        setTimeout(() => {
            UI.showGameOver();
        }, 1200);
    }
    onStatusTick(s) {
        if (s.id === 'poison') {
            this.hp -= s.magnitude;
            addFloatText(this.x, this.y - 20, '-' + Math.round(s.magnitude), '#7ee2a0', 11);
            spawnParticles(this.x, this.y, 'poison', 2);
            if (this.hp <= 0 && !this.dead) {
                this.hp = 0;
                this.die();
            }
        }
        else if (s.id === 'burn') {
            this.hp -= s.magnitude;
            addFloatText(this.x, this.y - 20, '-' + Math.round(s.magnitude), '#ff9f43', 11);
            spawnParticles(this.x, this.y, 'fire', 2);
            if (this.hp <= 0 && !this.dead) {
                this.hp = 0;
                this.die();
            }
        }
        else if (s.id === 'regen') {
            this.heal(s.magnitude);
        }
    }
    update(dt) {
        super.update(dt);
        if (this.dead)
            return;
        // Timers
        if (this.attackCooldown > 0)
            this.attackCooldown -= dt;
        if (this.dodgeCooldown > 0)
            this.dodgeCooldown -= dt;
        if (this.dodgeTimer > 0)
            this.dodgeTimer -= dt;
        if (this.invincibleTimer > 0)
            this.invincibleTimer -= dt;
        if (this.swingAnim > 0)
            this.swingAnim -= dt * 4;
        if (this.castAnim > 0)
            this.castAnim -= dt * 3;
        if (this.hurtTimer > 0)
            this.hurtTimer -= dt;
        if (this.shieldTimer > 0) {
            this.shieldTimer -= dt;
            if (this.shieldTimer <= 0)
                this.shieldHp = 0;
        }
        for (const k of Object.keys(this.spellCooldowns)) {
            if (this.spellCooldowns[k] > 0)
                this.spellCooldowns[k] -= dt;
        }
        // Blocking state
        this.blocking = (Input.mouseRightDown || Input.keys['k']) && this.sp > 0 && this.dodgeTimer <= 0;
        // Movement
        const mv = getMoveVector();
        const speed = this.moveSpeed * (this.blocking ? 0.45 : 1);
        if (this.dodgeTimer > 0) {
            // During dodge, keep knockback velocity
            this.vx = 0;
            this.vy = 0;
        }
        else {
            this.vx = mv.x * speed;
            this.vy = mv.y * speed;
        }
        this.moving = (mv.x !== 0 || mv.y !== 0);
        if (this.moving) {
            this.walkCycle += dt * 10;
            this.stepTimer -= dt;
            if (this.stepTimer <= 0) {
                this.stepTimer = 0.28;
                AudioSys.play('step', { vol: 0.5 });
            }
        }
        // Facing: toward mouse (world coords)
        if (!Input.touchMode) {
            const worldMouse = screenToWorld(Input.mouseX, Input.mouseY);
            this.facing = angleTo(this.x, this.y, worldMouse.x, worldMouse.y);
        }
        else if (this.moving) {
            this.facing = Math.atan2(mv.y, mv.x);
        }
        // Attack input
        if ((Input.mouseDown || Input.keys['j'] || Input.touchButtons['attack']) && !this.blocking) {
            this.tryAttack();
        }
        // Regen
        this.hp = Math.min(this.maxHp, this.hp + this.hpRegen * dt);
        this.mp = Math.min(this.maxMp, this.mp + this.mpRegen * dt);
        if (!this.blocking) {
            this.sp = Math.min(this.maxSp, this.sp + 22 * dt);
        }
        this.moveWithCollision(dt);
        // Trap checks
        if (Dungeon) {
            const t = tileAt(Dungeon, this.tileX, this.tileY);
            if (t === TILE.TRAP_SPIKE && randChance(0.5)) {
                this.takeDamage(8 + Game.floor * 2, null, 'physical');
                AudioSys.play('trap');
            }
            else if (t === TILE.TRAP_DART && randChance(0.3)) {
                this.takeDamage(6 + Game.floor * 2, null, 'physical');
                AudioSys.play('trap');
            }
        }
        // Update explored tiles
        if (Dungeon) {
            const r = 4;
            for (let ty = this.tileY - r; ty <= this.tileY + r; ty++) {
                for (let tx = this.tileX - r; tx <= this.tileX + r; tx++) {
                    if (tx >= 0 && ty >= 0 && tx < Dungeon.w && ty < Dungeon.h) {
                        if (dist(tx, ty, this.tileX, this.tileY) <= r) {
                            Dungeon.explored[ty][tx] = true;
                        }
                    }
                }
            }
        }
    }
}
function getMoveVector() {
    let x = 0, y = 0;
    if (Input.keys['a'] || Input.keys['arrowleft'])
        x -= 1;
    if (Input.keys['d'] || Input.keys['arrowright'])
        x += 1;
    if (Input.keys['w'] || Input.keys['arrowup'])
        y -= 1;
    if (Input.keys['s'] || Input.keys['arrowdown'])
        y += 1;
    if (Input.touchMode && Input.joyActive) {
        x = Input.joyDX;
        y = Input.joyDY;
    }
    const len = Math.sqrt(x * x + y * y);
    if (len > 1) {
        x /= len;
        y /= len;
    }
    return { x, y };
}
function screenToWorld(sx, sy) {
    const canvas = elOrNull('game-canvas');
    if (!canvas)
        return { x: sx, y: sy };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
        x: (sx - rect.left) * scaleX + Camera.x,
        y: (sy - rect.top) * scaleY + Camera.y
    };
}
// ------------------------------------------------------------
// Enemy
// ------------------------------------------------------------
class EnemyEntity extends Entity {
    constructor(typeId, x, y, floorNum) {
        super(x, y);
        this.aiState = 'idle';
        this.aggroRange = 260;
        this.attackCooldown = 0;
        this.specialCooldown = 0;
        this.path = [];
        this.pathTimer = 0;
        this.wanderTimer = 0;
        this.wanderTarget = null;
        this.summonCount = 0;
        this.phaseTimer = 0;
        this.isPhased = false;
        this.chargeState = 'none'; // 'none' | 'telegraph' | 'charging'
        this.chargeTimer = 0;
        this.chargeDir = 0;
        this.elite = false;
        this.floorScale = 1;
        this.spawnAnim = 1;
        this.hasAggro = false;
        this.strafeDir = 1;
        this.strafeTimer = 0;
        this.breathTimer = 0;
        this.def = ENEMY_TYPES[typeId];
        this.type = typeId;
        this.isEnemy = true;
        this.r = this.def.radius;
        const diff = DIFFICULTY_MULT[AudioSys.settings.difficulty] || DIFFICULTY_MULT['Normal'];
        this.floorScale = 1 + (floorNum - 1) * 0.18;
        // Elite chance
        this.elite = !this.def.boss && randChance(0.08 + floorNum * 0.01);
        const eliteMult = this.elite ? 2.2 : 1;
        this.maxHp = Math.round(this.def.hp * this.floorScale * diff.enemyHp * eliteMult);
        this.hp = this.maxHp;
        this.spawnAnim = 1;
        if (this.elite) {
            this.maxHp = Math.round(this.maxHp * 1.5);
            this.hp = this.maxHp;
        }
    }
    get damage() {
        const diff = DIFFICULTY_MULT[AudioSys.settings.difficulty] || DIFFICULTY_MULT['Normal'];
        const eliteMult = this.elite ? 1.5 : 1;
        return Math.round(this.def.damage * (1 + (Game.floor - 1) * 0.1) * diff.enemyDmg * eliteMult);
    }
    get speed() {
        return this.def.speed * (this.elite ? 1.1 : 1);
    }
    get xpValue() {
        return Math.round(this.def.xp * this.floorScale * (this.elite ? 3 : 1));
    }
    canSeePlayer() {
        if (!Player || Player.dead || !Dungeon)
            return false;
        const d = dist(this.x, this.y, Player.x, Player.y);
        if (d > this.aggroRange * 1.6)
            return false;
        if (d < 60)
            return true; // proximity sense
        return hasLineOfSight(this.tileX, this.tileY, Player.tileX, Player.tileY, (tx, ty) => isTileBlockingSight(Dungeon, tx, ty));
    }
    update(dt) {
        super.update(dt);
        if (this.dead)
            return;
        if (this.spawnAnim > 0)
            this.spawnAnim -= dt * 1.5;
        if (this.attackCooldown > 0)
            this.attackCooldown -= dt;
        if (this.specialCooldown > 0)
            this.specialCooldown -= dt;
        if (this.pathTimer > 0)
            this.pathTimer -= dt;
        if (this.strafeTimer > 0)
            this.strafeTimer -= dt;
        // Regen for trolls
        if (this.def.regen) {
            this.hp = Math.min(this.maxHp, this.hp + this.def.regen * dt);
        }
        // Phase (wraiths, crypt lord)
        if (this.def.phases) {
            this.phaseTimer -= dt;
            if (this.phaseTimer <= 0) {
                this.isPhased = !this.isPhased;
                this.phaseTimer = rand(2, 4);
                spawnParticles(this.x, this.y, 'soul', 8);
            }
        }
        const dToPlayer = Player ? dist(this.x, this.y, Player.x, Player.y) : 9999;
        const seesPlayer = this.canSeePlayer();
        if (seesPlayer && !this.hasAggro) {
            this.hasAggro = true;
            this.aiState = 'chase';
        }
        if (this.hasAggro && !seesPlayer && dToPlayer > this.aggroRange * 2.2) {
            this.hasAggro = false;
            this.aiState = 'idle';
        }
        // Face player when aggro
        if (this.hasAggro && Player) {
            this.facing = angleTo(this.x, this.y, Player.x, Player.y);
        }
        let moveX = 0, moveY = 0;
        const spd = this.speed;
        switch (this.aiState) {
            case 'idle': {
                // Wander
                this.wanderTimer -= dt;
                if (this.wanderTimer <= 0) {
                    this.wanderTimer = rand(2, 5);
                    if (Dungeon) {
                        const tx = clamp(this.tileX + randInt(-4, 4), 1, Dungeon.w - 2);
                        const ty = clamp(this.tileY + randInt(-4, 4), 1, Dungeon.h - 2);
                        if (isTileWalkable(Dungeon, tx, ty)) {
                            this.wanderTarget = tileToWorld(tx, ty);
                        }
                    }
                }
                if (this.wanderTarget) {
                    const a = angleTo(this.x, this.y, this.wanderTarget.x, this.wanderTarget.y);
                    if (dist(this.x, this.y, this.wanderTarget.x, this.wanderTarget.y) < 8) {
                        this.wanderTarget = null;
                    }
                    else {
                        moveX = Math.cos(a) * spd * 0.3;
                        moveY = Math.sin(a) * spd * 0.3;
                        this.facing = a;
                    }
                }
                break;
            }
            case 'chase': {
                this.updateChase(dt, dToPlayer, seesPlayer, (mx, my) => { moveX = mx; moveY = my; });
                break;
            }
        }
        // Apply movement
        this.vx = moveX;
        this.vy = moveY;
        this.moving = (moveX !== 0 || moveY !== 0);
        if (this.moving)
            this.walkCycle += dt * 8;
        // Separation from other enemies
        for (const e of Entities) {
            if (e === this || !e.isEnemy || e.dead)
                continue;
            const d = dist(this.x, this.y, e.x, e.y);
            const minD = this.r + e.r + 2;
            if (d > 0 && d < minD) {
                const push = (minD - d) * 3;
                const a = angleTo(e.x, e.y, this.x, this.y);
                this.x += Math.cos(a) * push * dt;
                this.y += Math.sin(a) * push * dt;
            }
        }
        // Don't overlap player
        if (Player && !Player.dead) {
            const d = dist(this.x, this.y, Player.x, Player.y);
            const minD = this.r + Player.r;
            if (d > 0 && d < minD) {
                const a = angleTo(Player.x, Player.y, this.x, this.y);
                this.x += Math.cos(a) * (minD - d) * 0.5;
                this.y += Math.sin(a) * (minD - d) * 0.5;
            }
        }
        this.moveWithCollision(dt);
        // Trap damage for enemies (except flyers)
        if (Dungeon && !this.def.flying) {
            const t = tileAt(Dungeon, this.tileX, this.tileY);
            if (t === TILE.TRAP_SPIKE && randChance(0.4)) {
                this.takeDamage(6 + Game.floor * 2, null, 'physical');
            }
        }
    }
    updateChase(dt, dToPlayer, seesPlayer, setMove) {
        if (!Player || !Dungeon)
            return;
        const ai = this.def.ai;
        const range = this.def.range || 34;
        // ---- Charge logic (orc, spider, bosses) ----
        if (this.chargeState === 'telegraph') {
            this.chargeTimer -= dt;
            this.chargeDir = angleTo(this.x, this.y, Player.x, Player.y);
            this.facing = this.chargeDir;
            if (this.chargeTimer <= 0) {
                this.chargeState = 'charging';
                this.chargeTimer = 0.5;
                AudioSys.play('roar', { vol: 0.5 });
            }
            setMove(0, 0);
            return;
        }
        if (this.chargeState === 'charging') {
            this.chargeTimer -= dt;
            const cs = this.speed * 4.2;
            setMove(Math.cos(this.chargeDir) * cs, Math.sin(this.chargeDir) * cs);
            spawnParticles(this.x, this.y, 'dust', 1);
            // Charge hit
            if (dToPlayer < this.r + Player.r + 6 && Player.invincibleTimer <= 0) {
                Player.takeDamage(this.damage * 1.3, this, 'physical', { knockback: 300, angle: this.chargeDir });
                this.chargeState = 'none';
            }
            if (this.chargeTimer <= 0)
                this.chargeState = 'none';
            return;
        }
        // ---- Boss special patterns ----
        if (this.def.boss) {
            this.updateBoss(dt, dToPlayer, setMove);
            return;
        }
        // ---- Ranged / caster ----
        if (ai === 'caster' || ai === 'spawner' || ai === 'ranged') {
            const wantRange = range;
            if (dToPlayer > wantRange) {
                this.moveTowardPlayer(spdSafe(this.speed), setMove, seesPlayer);
            }
            else if (dToPlayer < wantRange * 0.55) {
                // Back away
                const a = angleTo(Player.x, Player.y, this.x, this.y);
                setMove(Math.cos(a) * this.speed * 0.8, Math.sin(a) * this.speed * 0.8);
            }
            else {
                // Strafe
                if (this.strafeTimer <= 0) {
                    this.strafeTimer = rand(1, 2.5);
                    this.strafeDir = randChance(0.5) ? 1 : -1;
                }
                const perp = this.facing + Math.PI / 2 * this.strafeDir;
                setMove(Math.cos(perp) * this.speed * 0.4, Math.sin(perp) * this.speed * 0.4);
            }
            // Shoot
            if (this.attackCooldown <= 0 && seesPlayer && dToPlayer < wantRange * 1.3) {
                this.attackCooldown = rand(1.4, 2.2);
                this.shootAtPlayer();
            }
            // Spawner summon
            if (ai === 'spawner' && this.specialCooldown <= 0 && this.summonCount < 3) {
                this.specialCooldown = rand(6, 9);
                this.summonMinion();
            }
            // Caster teleport
            if (ai === 'caster' && this.specialCooldown <= 0 && randChance(0.4)) {
                this.specialCooldown = rand(4, 7);
                this.teleportAway();
            }
            return;
        }
        // ---- Flyer (bat) ----
        if (ai === 'flyer') {
            // Erratic swooping
            const wobble = Math.sin(this.animTime * 6) * 0.6;
            const a = angleTo(this.x, this.y, Player.x, Player.y) + wobble;
            if (dToPlayer > range) {
                setMove(Math.cos(a) * this.speed, Math.sin(a) * this.speed);
            }
            else if (this.attackCooldown <= 0) {
                this.attackCooldown = rand(0.7, 1.2);
                this.meleeAttackPlayer();
            }
            return;
        }
        // ---- Charger (spider, orc) ----
        if (ai === 'charger') {
            if (this.specialCooldown <= 0 && dToPlayer > 80 && dToPlayer < 240 && seesPlayer) {
                this.specialCooldown = rand(3, 5);
                this.chargeState = 'telegraph';
                this.chargeTimer = 0.45;
                return;
            }
            if (dToPlayer > range) {
                this.moveTowardPlayer(this.speed, setMove, seesPlayer);
            }
            else if (this.attackCooldown <= 0) {
                this.attackCooldown = rand(0.9, 1.4);
                this.meleeAttackPlayer();
            }
            return;
        }
        // ---- Tank (troll, golem) ----
        if (ai === 'tank') {
            if (dToPlayer > range) {
                this.moveTowardPlayer(this.speed, setMove, seesPlayer);
            }
            else if (this.attackCooldown <= 0) {
                this.attackCooldown = rand(1.2, 1.8);
                this.meleeAttackPlayer();
                // Slam AoE
                if (randChance(0.35)) {
                    this.slamAttack();
                }
            }
            // Golem rock throw
            if (this.type === 'golem' && this.specialCooldown <= 0 && dToPlayer > 100 && dToPlayer < 300 && seesPlayer) {
                this.specialCooldown = rand(3, 5);
                this.shootAtPlayer();
            }
            return;
        }
        // ---- Default chase (slime, goblin, skeleton, zombie, wraith) ----
        if (dToPlayer > range) {
            this.moveTowardPlayer(this.speed, setMove, seesPlayer);
        }
        else if (this.attackCooldown <= 0) {
            this.attackCooldown = rand(0.8, 1.3);
            this.meleeAttackPlayer();
        }
        // Skeleton bone throw
        if (this.type === 'skeleton' && this.specialCooldown <= 0 && dToPlayer > 90 && dToPlayer < 280 && seesPlayer) {
            this.specialCooldown = rand(2.5, 4);
            this.shootAtPlayer();
        }
    }
    moveTowardPlayer(speed, setMove, seesPlayer) {
        if (!Player || !Dungeon)
            return;
        if (seesPlayer || this.def.phases) {
            const a = angleTo(this.x, this.y, Player.x, Player.y);
            setMove(Math.cos(a) * speed, Math.sin(a) * speed);
        }
        else {
            // Pathfind
            if (this.pathTimer <= 0 || this.path.length === 0) {
                this.pathTimer = 0.8;
                this.path = findPath(this.tileX, this.tileY, Player.tileX, Player.tileY, (tx, ty) => isTileWalkable(Dungeon, tx, ty, true));
            }
            if (this.path.length > 0) {
                const [tx, ty] = this.path[0];
                const target = tileToWorld(tx, ty);
                if (dist(this.x, this.y, target.x, target.y) < 6) {
                    this.path.shift();
                }
                else {
                    const a = angleTo(this.x, this.y, target.x, target.y);
                    setMove(Math.cos(a) * speed, Math.sin(a) * speed);
                }
            }
            else {
                const a = angleTo(this.x, this.y, Player.x, Player.y);
                setMove(Math.cos(a) * speed * 0.5, Math.sin(a) * speed * 0.5);
            }
        }
    }
    updateBoss(dt, dToPlayer, setMove) {
        if (!Player)
            return;
        const range = this.def.range || 50;
        // Boss ability rotation
        if (this.specialCooldown <= 0) {
            const abilities = this.def.abilities;
            const ability = randPick(abilities);
            this.specialCooldown = rand(2.5, 4.5);
            switch (ability) {
                case 'summon':
                    this.summonMinion();
                    break;
                case 'slam':
                    this.slamAttack();
                    break;
                case 'charge':
                    this.chargeState = 'telegraph';
                    this.chargeTimer = 0.5;
                    break;
                case 'bolt':
                    this.shootAtPlayer();
                    if (this.type === 'ember_dragon') {
                        // Triple shot
                        setTimeout(() => this.shootAtPlayer(), 120);
                        setTimeout(() => this.shootAtPlayer(), 240);
                    }
                    break;
                case 'fireBreath':
                    this.fireBreath();
                    break;
                case 'phase':
                    this.teleportAway();
                    break;
            }
        }
        // Movement: keep pressure on player
        if (dToPlayer > range) {
            this.moveTowardPlayer(this.speed, setMove, true);
        }
        else if (this.attackCooldown <= 0) {
            this.attackCooldown = rand(1, 1.5);
            this.meleeAttackPlayer();
        }
        // Dragon flight: occasionally repositions
        if (this.type === 'ember_dragon' && randChance(0.005)) {
            this.teleportAway();
        }
    }
    meleeAttackPlayer() {
        if (!Player || Player.dead)
            return;
        const a = angleTo(this.x, this.y, Player.x, Player.y);
        this.facing = a;
        AudioSys.play('swing', { vol: 0.4, pitch: 0.7 });
        const range = (this.def.range || 34) + this.r + Player.r;
        if (dist(this.x, this.y, Player.x, Player.y) < range) {
            const dmg = this.damage;
            Player.takeDamage(dmg, this, 'physical', { knockback: 140, angle: a });
            // Spider poison
            if (this.type === 'spider' && randChance(0.4)) {
                Player.addStatus(makeStatus('poison', 'Poisoned', '☠️', 4, 3 + Game.floor, '#7ee2a0', 1));
                AudioSys.play('poison');
            }
            // Wraith mana drain
            if (this.type === 'wraith') {
                Player.mp = Math.max(0, Player.mp - 8);
                spawnParticles(Player.x, Player.y, 'soul', 6);
            }
        }
    }
    shootAtPlayer() {
        if (!Player || Player.dead)
            return;
        const a = angleTo(this.x, this.y, Player.x, Player.y);
        this.facing = a;
        const spd = this.def.projectileSpeed || 240;
        const kind = this.type === 'dark_mage' || this.type === 'cultist' ? 'darkBolt'
            : this.type === 'ember_dragon' ? 'fireBolt'
                : this.type === 'golem' ? 'rock'
                    : 'bone';
        AudioSys.play(kind === 'fireBolt' ? 'fireball' : 'shoot', { vol: 0.5, pitch: 0.8 });
        spawnProjectile({
            x: this.x, y: this.y - 4,
            vx: Math.cos(a) * spd, vy: Math.sin(a) * spd,
            damage: this.damage * 0.8, fromPlayer: false,
            kind, range: 500, source: this
        });
    }
    slamAttack() {
        if (!Player)
            return;
        AudioSys.play('slam');
        addShake(6, 0.25);
        spawnParticles(this.x, this.y, 'dust', 20);
        spawnParticles(this.x, this.y, 'spark', 10);
        const radius = 80 + this.r;
        if (dist(this.x, this.y, Player.x, Player.y) < radius) {
            Player.takeDamage(this.damage * 1.2, this, 'physical', { knockback: 260, angle: angleTo(this.x, this.y, Player.x, Player.y) });
        }
        // Damage other enemies? No — boss slam only hurts player.
    }
    fireBreath() {
        if (!Player)
            return;
        AudioSys.play('fireball');
        const a = angleTo(this.x, this.y, Player.x, Player.y);
        for (let i = -2; i <= 2; i++) {
            const spread = a + i * 0.18;
            spawnProjectile({
                x: this.x, y: this.y,
                vx: Math.cos(spread) * 300, vy: Math.sin(spread) * 300,
                damage: this.damage * 0.6, fromPlayer: false,
                kind: 'fireBolt', range: 380, source: this
            });
        }
        spawnParticles(this.x, this.y, 'fire', 20);
    }
    summonMinion() {
        if (!this.def.summons || !Dungeon)
            return;
        if (this.summonCount >= 4)
            return;
        this.summonCount++;
        AudioSys.play('summon');
        for (let i = 0; i < 2; i++) {
            const a = rand(0, Math.PI * 2);
            const sx = this.x + Math.cos(a) * 50;
            const sy = this.y + Math.sin(a) * 50;
            const { tx, ty } = worldToTile(sx, sy);
            if (isTileWalkable(Dungeon, tx, ty)) {
                const minion = new EnemyEntity(this.def.summons, sx, sy, Game.floor);
                minion.hasAggro = true;
                minion.aiState = 'chase';
                Entities.push(minion);
                spawnParticles(sx, sy, 'soul', 12);
            }
        }
    }
    teleportAway() {
        if (!Dungeon || !Player)
            return;
        AudioSys.play('teleport');
        spawnParticles(this.x, this.y, 'soul', 14);
        for (let tries = 0; tries < 20; tries++) {
            const tx = clamp(this.tileX + randInt(-6, 6), 1, Dungeon.w - 2);
            const ty = clamp(this.tileY + randInt(-6, 6), 1, Dungeon.h - 2);
            if (isTileWalkable(Dungeon, tx, ty) && dist(tx, ty, Player.tileX, Player.tileY) > 4) {
                const w = tileToWorld(tx, ty);
                this.x = w.x;
                this.y = w.y;
                break;
            }
        }
        spawnParticles(this.x, this.y, 'soul', 14);
    }
    takeDamage(amount, source, dmgType = 'physical', opts) {
        if (this.dead)
            return;
        // Golem armor
        if (this.type === 'golem') {
            amount *= 0.75;
        }
        // Phased wraiths take reduced damage
        if (this.isPhased) {
            amount *= 0.5;
        }
        amount = Math.max(1, Math.round(amount));
        this.hp -= amount;
        this.flashTimer = 0.12;
        this.hasAggro = true;
        if (this.aiState === 'idle')
            this.aiState = 'chase';
        // Damage number
        if (AudioSys.settings.dmgNumbers) {
            addFloatText(this.x + rand(-8, 8), this.y - this.r - 8, String(amount), opts?.crit ? '#ffd700' : '#ffffff', opts?.crit ? 18 : 13);
        }
        spawnParticles(this.x, this.y, dmgType === 'fire' ? 'fire' : dmgType === 'frost' ? 'frost' : dmgType === 'lightning' ? 'spark' : 'blood', opts?.crit ? 10 : 5);
        // Knockback
        if (opts && opts.knockback && opts.angle !== undefined && !this.def.boss) {
            this.knockX += Math.cos(opts.angle) * opts.knockback;
            this.knockY += Math.sin(opts.angle) * opts.knockback;
        }
        // Lifesteal for player
        if (source && source.isPlayer) {
            const d = source.getDerived();
            if (d.lifesteal > 0) {
                source.heal(amount * d.lifesteal / 100);
            }
            // On-hit effects
            if (d.slowOnHit > 0 && randChance(0.5)) {
                this.addStatus(makeStatus('slow', 'Slowed', '🐌', 2, d.slowOnHit / 100, '#8ec8e8', 999));
            }
            if (d.burnOnHit > 0) {
                this.addStatus(makeStatus('burn', 'Burning', '🔥', 3, 4 + Game.floor, '#ff9f43', 1));
            }
        }
        if (this.hp <= 0) {
            this.hp = 0;
            this.die(source);
        }
    }
    onStatusTick(s) {
        if (s.id === 'poison') {
            if (this.type === 'zombie')
                return; // immune
            this.hp -= s.magnitude;
            addFloatText(this.x, this.y - 20, '-' + Math.round(s.magnitude), '#7ee2a0', 10);
            spawnParticles(this.x, this.y, 'poison', 2);
            if (this.hp <= 0 && !this.dead) {
                this.hp = 0;
                this.die(null);
            }
        }
        else if (s.id === 'burn') {
            this.hp -= s.magnitude;
            addFloatText(this.x, this.y - 20, '-' + Math.round(s.magnitude), '#ff9f43', 10);
            spawnParticles(this.x, this.y, 'fire', 2);
            if (this.hp <= 0 && !this.dead) {
                this.hp = 0;
                this.die(null);
            }
        }
    }
    die(source) {
        if (this.dead)
            return;
        this.dead = true;
        AudioSys.play('enemyDeath', { pitch: rand(0.85, 1.15) });
        spawnParticles(this.x, this.y, 'blood', this.def.boss ? 50 : 16);
        spawnParticles(this.x, this.y, 'soul', this.def.boss ? 30 : 8);
        // Slime split
        if (this.type === 'slime') {
            for (let i = 0; i < 2; i++) {
                const a = rand(0, Math.PI * 2);
                const mini = new EnemyEntity('slime_small', this.x + Math.cos(a) * 16, this.y + Math.sin(a) * 16, Game.floor);
                mini.hasAggro = true;
                mini.aiState = 'chase';
                Entities.push(mini);
            }
        }
        // Drops
        this.dropLoot(source);
        // XP & gold
        if (Player && !Player.dead) {
            Player.gainXP(this.xpValue);
            const goldAmt = randInt(this.def.goldMin, this.def.goldMax);
            if (goldAmt > 0) {
                const d = Player.getDerived();
                const finalGold = Math.round(goldAmt * (1 + d.goldPct / 100));
                Player.gold += finalGold;
                Game.stats.totalGold += finalGold;
                QuestSystem.progress('gold', finalGold);
                addFloatText(this.x, this.y - 10, '+' + finalGold + ' 🪙', '#ffd700', 12);
                AudioSys.play('coin', { vol: 0.6 });
            }
            Game.stats.totalKills++;
            Game.killsThisFloor++;
            QuestSystem.progress('kill', 1);
            if (Game.stats.totalKills === 100)
                AchievementSystem.unlock('slayer_100');
            if (Game.stats.totalKills === 250)
                AchievementSystem.unlock('slayer_250');
        }
        // Boss handling
        if (this.def.boss) {
            AudioSys.play('roar');
            addShake(12, 0.6);
            addHitStop(0.15);
            UI.toast(this.def.name + ' has fallen!', 'good');
            if (this.type === 'crypt_lord') {
                AchievementSystem.unlock('boss1');
                QuestSystem.progress('boss', 1);
                Game.bossDefeated = true;
                // Drop sigil + guaranteed epic
                dropItemAt(this.x, this.y, createItem('crypt_sigil'));
                dropItemAt(this.x + 20, this.y, generateLoot(Game.floor, 2, 3));
                UI.showBossBar(false);
                // Open stairs
                if (Dungeon && Dungeon.stairsPos) {
                    setTile(Dungeon, Dungeon.stairsPos.tx, Dungeon.stairsPos.ty, TILE.STAIRS);
                }
            }
            else if (this.type === 'ember_dragon') {
                AchievementSystem.unlock('boss2');
                QuestSystem.progress('boss', 1);
                Game.bossDefeated = true;
                dropItemAt(this.x, this.y, createItem('dragon_heart'));
                dropItemAt(this.x + 24, this.y, generateLoot(Game.floor, 3, 4));
                dropItemAt(this.x - 24, this.y, generateLoot(Game.floor, 3, 3));
                UI.showBossBar(false);
                setTimeout(() => {
                    if (!Game.endless)
                        UI.showVictory();
                }, 1500);
            }
        }
        // Music intensity update
        updateMusicIntensity();
    }
    dropLoot(source) {
        if (!Player)
            return;
        const luck = Player.luckValue;
        const diff = DIFFICULTY_MULT[AudioSys.settings.difficulty] || DIFFICULTY_MULT['Normal'];
        // Elite always drops
        if (this.elite) {
            dropItemAt(this.x, this.y, generateLoot(Game.floor, luck + 2));
            if (randChance(0.4))
                dropItemAt(this.x + 16, this.y, generateLoot(Game.floor, luck));
            return;
        }
        // Boss drops handled separately
        if (this.def.boss)
            return;
        // Normal drop chance
        const dropChance = (0.22 + luck * 0.012) * diff.loot + (this.def.lootBonus || 0);
        if (randChance(dropChance)) {
            dropItemAt(this.x, this.y, generateLoot(Game.floor, luck));
        }
        // Potion drops
        if (randChance(0.12)) {
            dropItemAt(this.x, this.y, createItem(randChance(0.6) ? 'health_potion' : 'mana_potion'));
        }
        // Key drops from cultists/mages
        if ((this.type === 'cultist' || this.type === 'dark_mage') && randChance(0.18)) {
            dropItemAt(this.x, this.y, createItem('brass_key'));
        }
    }
}
function spdSafe(v) { return v; }
// ------------------------------------------------------------
// Item drops on the ground
// ------------------------------------------------------------
class ItemDropEntity extends Entity {
    constructor(x, y, item) {
        super(x, y);
        this.lifeTime = 120; // seconds before despawn
        this.item = item;
        this.type = 'drop';
        this.r = 10;
        this.bobPhase = rand(0, Math.PI * 2);
    }
    update(dt) {
        super.update(dt);
        this.lifeTime -= dt;
        if (this.lifeTime <= 0)
            this.dead = true;
        // Pickup on touch
        if (Player && !Player.dead && dist(this.x, this.y, Player.x, Player.y) < this.r + Player.r + 4) {
            if (this.item.type === 'key') {
                Player.keys++;
                AudioSys.play('key');
                UI.toast('Picked up ' + this.item.name, 'info');
                addFloatText(this.x, this.y - 16, this.item.icon + ' ' + this.item.name, '#ffd700', 12);
                this.dead = true;
                UI.updateHUD();
                return;
            }
            if (this.item.type === 'quest') {
                if (this.item.templateId === 'sun_amulet') {
                    Game.sunAmuletFound = true;
                    QuestSystem.progress('item', 1);
                }
                if (Player.addItem(this.item)) {
                    AudioSys.play('pickup');
                    UI.toast('Picked up ' + this.item.name, 'good');
                    this.dead = true;
                }
                return;
            }
            if (Player.addItem(this.item)) {
                AudioSys.play('pickup');
                const rarityColor = RARITIES[this.item.rarity].color;
                addFloatText(this.x, this.y - 16, this.item.icon + ' ' + this.item.name, rarityColor, 12);
                if (this.item.rarity === 4) {
                    AchievementSystem.unlock('legendary');
                    UI.toast('LEGENDARY: ' + this.item.name, 'good');
                }
                spawnParticles(this.x, this.y, 'sparkle', 6);
                this.dead = true;
                UI.updateHUD();
            }
            else {
                // Inventory full — show hint occasionally
                if (randChance(0.02))
                    UI.toast('Inventory full! Press I to manage.', 'bad');
            }
        }
    }
}
function dropItemAt(x, y, item) {
    // Nudge to a walkable nearby tile if needed
    let dx = x, dy = y;
    if (Dungeon) {
        const { tx, ty } = worldToTile(x, y);
        if (!isTileWalkable(Dungeon, tx, ty)) {
            for (let tries = 0; tries < 10; tries++) {
                const ntx = tx + randInt(-1, 1);
                const nty = ty + randInt(-1, 1);
                if (isTileWalkable(Dungeon, ntx, nty)) {
                    const w = tileToWorld(ntx, nty);
                    dx = w.x + rand(-8, 8);
                    dy = w.y + rand(-8, 8);
                    break;
                }
            }
        }
    }
    Entities.push(new ItemDropEntity(dx, dy, item));
}
function updateMusicIntensity() {
    let nearby = 0;
    if (Player) {
        for (const e of Entities) {
            if (e.isEnemy && !e.dead && e.hasAggro && dist(e.x, e.y, Player.x, Player.y) < 400) {
                nearby++;
            }
        }
    }
    AudioSys.setIntensity(clamp(nearby / 3, 0, 1));
}
