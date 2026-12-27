// ============================================================
// EMBERFALL DEPTHS — Combat System
// Damage resolution, melee arcs, spell casting, projectiles,
// explosions, and area-of-effect abilities.
// ============================================================

// Central damage function used by everything
function dealDamage(source: any, target: any, amount: number, dmgType: string = 'physical', opts?: { crit?: boolean; knockback?: number; angle?: number }): void {
    if (!target || target.dead) return;
    let finalAmount = amount;
    let isCrit = false;

    // Crit roll for player-sourced damage
    if (source && source.isPlayer && opts?.crit === undefined) {
        isCrit = randChance(source.critChance);
        if (isCrit) finalAmount *= 1.8;
    } else if (opts?.crit) {
        isCrit = true;
    }

    target.takeDamage(finalAmount, source, dmgType, { crit: isCrit, knockback: opts?.knockback, angle: opts?.angle });

    if (isCrit) {
        AudioSys.play('crit', { vol: 0.7 });
        addHitStop(0.03);
    } else if (target.isEnemy) {
        AudioSys.play('hit', { vol: 0.5 });
    }
}

// Melee arc attack (player)
function meleeArcAttack(attacker: any, range: number, arc: number, damage: number, critChance: number): void {
    let hitAny = false;
    for (const e of Entities) {
        if (!e.isEnemy || e.dead) continue;
        const d = dist(attacker.x, attacker.y, e.x, e.y);
        if (d > range + e.r) continue;
        const a = angleTo(attacker.x, attacker.y, e.x, e.y);
        if (Math.abs(angleDiff(a, attacker.facing)) > arc / 2 + Math.atan2(e.r, d)) continue;
        // Line of sight not required for melee (adjacent)
        const isCrit = randChance(critChance);
        let dmg = damage * rand(0.85, 1.15);
        if (isCrit) dmg *= 1.8;
        dealDamage(attacker, e, dmg, 'physical', { crit: isCrit, knockback: 120, angle: a });
        hitAny = true;
    }
    // Hit props (barrels)
    if (Dungeon) {
        for (const p of Dungeon.props) {
            if (p.kind !== 'barrel' && p.kind !== 'barrelExplosive') continue;
            if (p.hp === undefined || p.hp <= 0) continue;
            const d = dist(attacker.x, attacker.y, p.x, p.y);
            if (d > range + 16) continue;
            const a = angleTo(attacker.x, attacker.y, p.x, p.y);
            if (Math.abs(angleDiff(a, attacker.facing)) > arc / 2 + 0.4) continue;
            damageProp(p, damage, attacker);
            hitAny = true;
        }
        // Secret walls can be revealed by attacks
        const tx = attacker.tileX + Math.round(Math.cos(attacker.facing));
        const ty = attacker.tileY + Math.round(Math.sin(attacker.facing));
        if (tileAt(Dungeon, tx, ty) === TILE.SECRET) {
            revealSecret(tx, ty);
            hitAny = true;
        }
    }
    if (hitAny) {
        addShake(2, 0.08);
    }
}

// Damage a prop (barrel etc.)
function damageProp(prop: Prop, amount: number, source?: any): void {
    if (prop.hp === undefined) return;
    prop.hp -= amount;
    spawnParticles(prop.x, prop.y, 'dust', 4);
    if (prop.hp <= 0) {
        destroyProp(prop, source);
    } else {
        AudioSys.play('barrel', { vol: 0.6 });
    }
}

function destroyProp(prop: Prop, source?: any): void {
    if (!Dungeon) return;
    prop.hp = 0;
    AudioSys.play('barrel');
    spawnParticles(prop.x, prop.y, 'dust', 14);
    if (prop.kind === 'barrelExplosive') {
        explodeAt(prop.x, prop.y, 90, 45 + Game.floor * 5, true, source);
        Game.stats.barrelsBlown++;
        if (Game.stats.barrelsBlown === 10) AchievementSystem.unlock('barrel_boom');
    } else {
        // Normal barrel: loot chance
        if (randChance(0.35)) {
            dropItemAt(prop.x, prop.y, generateLoot(Game.floor, Player ? Player.luckValue : 0));
        } else if (randChance(0.3)) {
            dropItemAt(prop.x, prop.y, createItem('bread'));
        } else if (randChance(0.25)) {
            // Gold burst
            if (Player) {
                const g = randInt(5, 20 + Game.floor * 3);
                Player.gold += g;
                Game.stats.totalGold += g;
                QuestSystem.progress('gold', g);
                addFloatText(prop.x, prop.y - 14, '+' + g + ' 🪙', '#ffd700', 12);
                AudioSys.play('coin');
            }
        }
    }
    // Remove prop
    const idx = Dungeon.props.indexOf(prop);
    if (idx >= 0) Dungeon.props.splice(idx, 1);
}

function revealSecret(tx: number, ty: number): void {
    if (!Dungeon) return;
    setTile(Dungeon, tx, ty, TILE.FLOOR);
    AudioSys.play('door');
    spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, 'dust', 16);
    UI.toast('A secret passage!', 'good');
    addShake(3, 0.2);
}

// ------------------------------------------------------------
// Projectiles
// ------------------------------------------------------------
class ProjectileEntity extends Entity {
    vx: number; vy: number;
    damage: number;
    fromPlayer: boolean;
    kind: string;
    rangeLeft: number;
    critChance: number;
    source: any;
    pierce: boolean;
    hitSet: Set<any>;
    trailTimer: number = 0;

    constructor(opts: { x: number; y: number; vx: number; vy: number; damage: number; fromPlayer: boolean; kind: string; range: number; critChance?: number; source?: any; pierce?: boolean }) {
        super(opts.x, opts.y);
        this.vx = opts.vx;
        this.vy = opts.vy;
        this.damage = opts.damage;
        this.fromPlayer = opts.fromPlayer;
        this.kind = opts.kind;
        this.rangeLeft = opts.range;
        this.critChance = opts.critChance || 0;
        this.source = opts.source;
        this.pierce = opts.pierce || false;
        this.hitSet = new Set();
        this.type = 'projectile';
        this.r = this.kind === 'rock' ? 8 : 5;
        this.facing = Math.atan2(opts.vy, opts.vx);
    }

    update(dt: number): void {
        super.update(dt);
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        const distMoved = speed * dt;
        this.rangeLeft -= distMoved;
        if (this.rangeLeft <= 0) {
            this.dead = true;
            if (this.kind === 'fireBolt' || this.kind === 'magicBolt') {
                spawnParticles(this.x, this.y, this.kind === 'fireBolt' ? 'fire' : 'magic', 4);
            }
            return;
        }

        // Trail particles
        this.trailTimer -= dt;
        if (this.trailTimer <= 0) {
            this.trailTimer = 0.03;
            const trailKind = this.kind === 'fireBolt' ? 'fire' : this.kind === 'magicBolt' ? 'magic' : this.kind === 'darkBolt' ? 'soul' : this.kind === 'frostBolt' ? 'frost' : null;
            if (trailKind) spawnParticles(this.x, this.y, trailKind, 1);
        }

        // Move (projectiles don't collide with tiles via entity system; check manually)
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Tile collision
        if (Dungeon) {
            const t = tileAt(Dungeon, this.tileX, this.tileY);
            if (t === TILE.WALL || t === TILE.SECRET || t === TILE.LOCKED_DOOR) {
                this.impact();
                return;
            }
        }

        // Entity collision
        if (this.fromPlayer) {
            for (const e of Entities) {
                if (!e.isEnemy || e.dead || this.hitSet.has(e)) continue;
                if (dist(this.x, this.y, e.x, e.y) < this.r + e.r) {
                    this.hitSet.add(e);
                    const isCrit = randChance(this.critChance);
                    let dmg = this.damage * rand(0.9, 1.1);
                    if (isCrit) dmg *= 1.8;
                    const dmgType = this.kind === 'fireBolt' ? 'fire' : this.kind === 'frostBolt' ? 'frost' : this.kind === 'magicBolt' || this.kind === 'darkBolt' ? 'magic' : 'physical';
                    dealDamage(this.source, e, dmg, dmgType, { crit: isCrit, knockback: 60, angle: this.facing });
                    // Elemental riders
                    if (this.kind === 'fireBolt' && randChance(0.4)) {
                        e.addStatus(makeStatus('burn', 'Burning', '🔥', 3, 4 + Game.floor, '#ff9f43', 1));
                    }
                    if (this.kind === 'frostBolt' && randChance(0.4)) {
                        e.addStatus(makeStatus('slow', 'Slowed', '🐌', 2, 0.4, '#8ec8e8', 999));
                    }
                    if (!this.pierce) {
                        this.impact();
                        return;
                    }
                }
            }
            // Hit barrels
            if (Dungeon) {
                for (const p of Dungeon.props) {
                    if ((p.kind === 'barrel' || p.kind === 'barrelExplosive') && p.hp !== undefined && p.hp > 0) {
                        if (dist(this.x, this.y, p.x, p.y) < this.r + 14) {
                            damageProp(p, this.damage, this.source);
                            this.impact();
                            return;
                        }
                    }
                }
            }
        } else {
            // Enemy projectile vs player
            if (Player && !Player.dead && dist(this.x, this.y, Player.x, Player.y) < this.r + Player.r) {
                const dmgType = this.kind === 'fireBolt' ? 'fire' : this.kind === 'frostBolt' ? 'frost' : 'magic';
                Player.takeDamage(this.damage, this.source, dmgType, { knockback: 80, angle: this.facing });
                this.impact();
                return;
            }
        }
    }

    impact(): void {
        this.dead = true;
        if (this.kind === 'fireBolt') {
            explodeAt(this.x, this.y, 50, this.damage * 0.5, this.fromPlayer, this.source, 'fire');
        } else if (this.kind === 'magicBolt') {
            spawnParticles(this.x, this.y, 'magic', 6);
        } else if (this.kind === 'darkBolt') {
            spawnParticles(this.x, this.y, 'soul', 6);
        } else if (this.kind === 'rock') {
            spawnParticles(this.x, this.y, 'dust', 6);
            AudioSys.play('hit', { vol: 0.4 });
        } else if (this.kind === 'bone') {
            spawnParticles(this.x, this.y, 'dust', 4);
        } else if (this.kind === 'arrow') {
            spawnParticles(this.x, this.y, 'dust', 3);
        }
    }
}

function spawnProjectile(opts: { x: number; y: number; vx: number; vy: number; damage: number; fromPlayer: boolean; kind: string; range: number; critChance?: number; source?: any; pierce?: boolean }): void {
    Projectiles.push(new ProjectileEntity(opts));
}

// ------------------------------------------------------------
// Explosions & AoE
// ------------------------------------------------------------
function explodeAt(x: number, y: number, radius: number, damage: number, hurtsPlayer: boolean, source?: any, dmgType: string = 'fire'): void {
    AudioSys.play('explosion');
    addShake(7, 0.3);
    spawnParticles(x, y, 'fire', 24);
    spawnParticles(x, y, 'dust', 16);
    spawnParticles(x, y, 'spark', 12);
    spawnRing(x, y, radius, dmgType === 'fire' ? '#ff9f43' : '#8ec8e8');

    // Damage enemies
    for (const e of Entities) {
        if (!e.isEnemy || e.dead) continue;
        const d = dist(x, y, e.x, e.y);
        if (d < radius + e.r) {
            const falloff = 1 - (d / (radius + e.r)) * 0.5;
            dealDamage(source, e, damage * falloff, dmgType, { knockback: 200, angle: angleTo(x, y, e.x, e.y) });
            if (dmgType === 'fire') {
                e.addStatus(makeStatus('burn', 'Burning', '🔥', 3, 4 + Game.floor, '#ff9f43', 1));
            }
        }
    }
    // Damage player if requested (barrels, enemy explosions)
    if (hurtsPlayer && Player && !Player.dead) {
        const d = dist(x, y, Player.x, Player.y);
        if (d < radius + Player.r) {
            const falloff = 1 - (d / (radius + Player.r)) * 0.5;
            Player.takeDamage(damage * falloff, source, dmgType, { knockback: 220, angle: angleTo(x, y, Player.x, Player.y) });
        }
    }
    // Damage barrels (chain reactions)
    if (Dungeon) {
        for (const p of Dungeon.props.slice()) {
            if ((p.kind === 'barrel' || p.kind === 'barrelExplosive') && p.hp !== undefined && p.hp > 0) {
                if (dist(x, y, p.x, p.y) < radius + 14) {
                    damageProp(p, damage, source);
                }
            }
        }
    }
}

function aoeDamage(x: number, y: number, radius: number, damage: number, source: any, dmgType: string, applyStatus?: StatusEffect): void {
    for (const e of Entities) {
        if (!e.isEnemy || e.dead) continue;
        const d = dist(x, y, e.x, e.y);
        if (d < radius + e.r) {
            const falloff = 1 - (d / (radius + e.r)) * 0.4;
            dealDamage(source, e, damage * falloff, dmgType, { knockback: 100, angle: angleTo(x, y, e.x, e.y) });
            if (applyStatus) {
                e.addStatus({ ...applyStatus });
            }
        }
    }
}

// ------------------------------------------------------------
// Spell casting
// ------------------------------------------------------------
function castSpell(player: any, spell: SpellDef): void {
    const dmg = player.magicDamage * (spell.damage / 30); // scale relative to base 30
    player.castAnim = 1;

    switch (spell.id) {
        case 'fireball': {
            AudioSys.play('fireball');
            spawnProjectile({
                x: player.x, y: player.y - 6,
                vx: Math.cos(player.facing) * 460, vy: Math.sin(player.facing) * 460,
                damage: dmg, fromPlayer: true, kind: 'fireBolt',
                range: spell.range || 420, critChance: player.critChance, source: player
            });
            break;
        }
        case 'frost_nova': {
            AudioSys.play('frost');
            spawnParticles(player.x, player.y, 'frost', 30);
            spawnRing(player.x, player.y, spell.radius || 130, '#8ec8e8');
            aoeDamage(player.x, player.y, spell.radius || 130, dmg, player, 'frost',
                makeStatus('slow', 'Frozen', '❄️', 2.5, 0.6, '#8ec8e8', 999));
            addShake(3, 0.15);
            break;
        }
        case 'lightning_strike': {
            AudioSys.play('lightning');
            const target = getAimTarget(spell.range || 380);
            spawnLightning(target.x, target.y);
            aoeDamage(target.x, target.y, spell.radius || 60, dmg, player, 'lightning');
            addShake(4, 0.2);
            break;
        }
        case 'chain_lightning': {
            AudioSys.play('lightning');
            const target = getAimTarget(spell.range || 360);
            chainLightning(player, target.x, target.y, dmg);
            break;
        }
        case 'heal': {
            AudioSys.play('heal');
            player.heal(spell.damage);
            spawnParticles(player.x, player.y, 'heal', 24);
            addFloatText(player.x, player.y - 30, '+' + spell.damage, '#7ee2a0', 16);
            UI.healFlash();
            break;
        }
        case 'arcane_shield': {
            AudioSys.play('shield');
            player.shieldHp = spell.damage;
            player.shieldTimer = 8;
            spawnParticles(player.x, player.y, 'shield', 16);
            UI.toast('Arcane Shield active!', 'info');
            break;
        }
        case 'blink': {
            AudioSys.play('teleport');
            blinkPlayer(player, spell.range || 220);
            break;
        }
        case 'poison_cloud': {
            AudioSys.play('poison');
            const target = getAimTarget(spell.range || 320);
            spawnPoisonCloud(target.x, target.y, spell.radius || 80, dmg, player);
            break;
        }
        case 'meteor': {
            AudioSys.play('explosion');
            const target = getAimTarget(spell.range || 420);
            // Telegraph then impact
            spawnParticles(target.x, target.y, 'fire', 10);
            setTimeout(() => {
                explodeAt(target.x, target.y, spell.radius || 110, dmg, false, player, 'fire');
            }, 350);
            break;
        }
        case 'time_slow': {
            AudioSys.play('summon');
            for (const e of Entities) {
                if (e.isEnemy && !e.dead) {
                    e.addStatus(makeStatus('slow', 'Time Slowed', '⏳', 6, 0.5, '#b39ddb', 999));
                }
            }
            spawnParticles(player.x, player.y, 'soul', 20);
            UI.toast('Time slows...', 'info');
            break;
        }
    }
}

function getAimTarget(range: number): { x: number; y: number } {
    if (Input.touchMode) {
        // Aim in facing direction at range
        return {
            x: Player.x + Math.cos(Player.facing) * range * 0.7,
            y: Player.y + Math.sin(Player.facing) * range * 0.7
        };
    }
    const world = screenToWorld(Input.mouseX, Input.mouseY);
    const d = dist(Player.x, Player.y, world.x, world.y);
    if (d > range) {
        const a = angleTo(Player.x, Player.y, world.x, world.y);
        return { x: Player.x + Math.cos(a) * range, y: Player.y + Math.sin(a) * range };
    }
    return world;
}

function blinkPlayer(player: any, range: number): void {
    const target = getAimTarget(range);
    const { tx, ty } = worldToTile(target.x, target.y);
    if (Dungeon && isTileWalkable(Dungeon, tx, ty)) {
        spawnParticles(player.x, player.y, 'soul', 12);
        const w = tileToWorld(tx, ty);
        player.x = w.x;
        player.y = w.y;
        spawnParticles(player.x, player.y, 'soul', 12);
    } else {
        // Try stepping toward target until walkable
        for (let step = range; step > 30; step -= 20) {
            const a = angleTo(player.x, player.y, target.x, target.y);
            const nx = player.x + Math.cos(a) * step;
            const ny = player.y + Math.sin(a) * step;
            const n = worldToTile(nx, ny);
            if (Dungeon && isTileWalkable(Dungeon, n.tx, n.ty)) {
                spawnParticles(player.x, player.y, 'soul', 12);
                player.x = nx; player.y = ny;
                spawnParticles(player.x, player.y, 'soul', 12);
                return;
            }
        }
        UI.toast('Cannot blink there!', 'bad');
    }
}

function throwBomb(player: any): void {
    AudioSys.play('shoot', { pitch: 0.6 });
    spawnProjectile({
        x: player.x, y: player.y - 6,
        vx: Math.cos(player.facing) * 380, vy: Math.sin(player.facing) * 380,
        damage: 55 + Game.floor * 6, fromPlayer: true, kind: 'bomb',
        range: 300, source: player
    });
}

function throwFlask(player: any): void {
    AudioSys.play('shoot', { pitch: 1.2 });
    spawnProjectile({
        x: player.x, y: player.y - 6,
        vx: Math.cos(player.facing) * 380, vy: Math.sin(player.facing) * 380,
        damage: 30 + Game.floor * 4, fromPlayer: true, kind: 'fireBolt',
        range: 300, source: player
    });
}

function chainLightning(source: any, x: number, y: number, damage: number): void {
    // Find up to 4 enemies near target point, chain between them
    const hit: any[] = [];
    let currentX = x, currentY = y;
    let dmg = damage;
    for (let i = 0; i < 4; i++) {
        let best: any = null;
        let bestD = 160;
        for (const e of Entities) {
            if (!e.isEnemy || e.dead || hit.includes(e)) continue;
            const d = dist(currentX, currentY, e.x, e.y);
            if (d < bestD) { bestD = d; best = e; }
        }
        if (!best) break;
        spawnLightning(best.x, best.y);
        dealDamage(source, best, dmg, 'lightning', { knockback: 40, angle: angleTo(currentX, currentY, best.x, best.y) });
        hit.push(best);
        currentX = best.x;
        currentY = best.y;
        dmg *= 0.75;
    }
    if (hit.length === 0) {
        spawnLightning(x, y);
    }
}

function spawnLightning(x: number, y: number): void {
    // Visual: jagged line particles
    for (let i = 0; i < 8; i++) {
        spawnParticles(x + rand(-14, 14), y + rand(-30, 10), 'spark', 2);
    }
    spawnParticles(x, y, 'spark', 8);
}

function spawnPoisonCloud(x: number, y: number, radius: number, damage: number, source: any): void {
    // Create a lingering damage zone (handled as a special particle emitter)
    const zone = {
        x, y, radius, damage, source,
        life: 5, tickTimer: 0,
        update(dt: number) {
            this.life -= dt;
            this.tickTimer -= dt;
            if (this.tickTimer <= 0) {
                this.tickTimer = 0.5;
                for (const e of Entities) {
                    if (e.isEnemy && !e.dead && dist(this.x, this.y, e.x, e.y) < this.radius) {
                        dealDamage(this.source, e, this.damage * 0.5, 'poison');
                        e.addStatus(makeStatus('poison', 'Poisoned', '☠️', 2, 3 + Game.floor, '#7ee2a0', 1));
                    }
                }
            }
            if (randChance(0.3)) spawnParticles(this.x + rand(-radius, radius) * 0.6, this.y + rand(-radius, radius) * 0.6, 'poison', 1);
            return this.life > 0;
        }
    };
    PoisonZones.push(zone);
}

const PoisonZones: any[] = [];

function updatePoisonZones(dt: number): void {
    for (let i = PoisonZones.length - 1; i >= 0; i--) {
        if (!PoisonZones[i].update(dt)) {
            PoisonZones.splice(i, 1);
        }
    }
}
