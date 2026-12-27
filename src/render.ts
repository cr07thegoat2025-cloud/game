// ============================================================
// EMBERFALL DEPTHS — Renderer
// Canvas rendering: tiles, props, entities (procedural
// sprites), projectiles, lighting, and the minimap.
// ============================================================

const CANVAS_W = 1280;
const CANVAS_H = 720;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let lightCanvas: HTMLCanvasElement | null = null;
let lightCtx: CanvasRenderingContext2D | null = null;

function initRenderer(): void {
    canvas = elOrNull<HTMLCanvasElement>('game-canvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = CANVAS_W;
    lightCanvas.height = CANVAS_H;
    lightCtx = lightCanvas.getContext('2d');
}

function updateCamera(dt: number): void {
    if (!Player) return;
    const targetX = Player.x - CANVAS_W / 2;
    const targetY = Player.y - CANVAS_H / 2;
    Camera.x = lerp(Camera.x, targetX, 1 - Math.pow(0.001, dt));
    Camera.y = lerp(Camera.y, targetY, 1 - Math.pow(0.001, dt));
    // Clamp to dungeon bounds
    if (Dungeon) {
        Camera.x = clamp(Camera.x, 0, Math.max(0, Dungeon.w * TILE_SIZE - CANVAS_W));
        Camera.y = clamp(Camera.y, 0, Math.max(0, Dungeon.h * TILE_SIZE - CANVAS_H));
    }
    // Screen shake
    if (Game.shakeTime > 0) {
        Game.shakeTime -= dt;
        const m = Game.shakeMag * (Game.shakeTime > 0 ? Game.shakeTime : 0);
        Camera.shakeX = rand(-m, m);
        Camera.shakeY = rand(-m, m);
        if (Game.shakeTime <= 0) {
            Game.shakeMag = 0;
            Camera.shakeX = 0;
            Camera.shakeY = 0;
        }
    }
}

function render(): void {
    if (!ctx || !Dungeon || !Player) return;
    const theme = Dungeon.theme;
    const camX = Math.round(Camera.x + Camera.shakeX);
    const camY = Math.round(Camera.y + Camera.shakeY);

    // Background
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // ---- Tiles ----
    const startTx = Math.max(0, Math.floor(camX / TILE_SIZE) - 1);
    const endTx = Math.min(Dungeon.w - 1, Math.ceil((camX + CANVAS_W) / TILE_SIZE) + 1);
    const startTy = Math.max(0, Math.floor(camY / TILE_SIZE) - 1);
    const endTy = Math.min(Dungeon.h - 1, Math.ceil((camY + CANVAS_H) / TILE_SIZE) + 1);

    for (let ty = startTy; ty <= endTy; ty++) {
        for (let tx = startTx; tx <= endTx; tx++) {
            drawTile(tx, ty, camX, camY, theme);
        }
    }

    // ---- Props (sorted by y for depth) ----
    const visibleProps = Dungeon.props.filter(p => {
        const sx = p.x - camX, sy = p.y - camY;
        return sx > -60 && sy > -60 && sx < CANVAS_W + 60 && sy < CANVAS_H + 60;
    });
    visibleProps.sort((a, b) => a.y - b.y);
    for (const p of visibleProps) {
        drawProp(p, camX, camY, theme);
    }

    // ---- Item drops ----
    for (const e of Entities) {
        if (e.type === 'drop') {
            const sx = e.x - camX, sy = e.y - camY;
            if (sx > -40 && sy > -40 && sx < CANVAS_W + 40 && sy < CANVAS_H + 40) {
                drawItemDrop(e, camX, camY);
            }
        }
    }

    // ---- Entities sorted by y ----
    const visibleEntities = Entities.filter(e => e.isEnemy || e.isPlayer).filter(e => {
        const sx = e.x - camX, sy = e.y - camY;
        return sx > -80 && sy > -80 && sx < CANVAS_W + 80 && sy < CANVAS_H + 80;
    });
    visibleEntities.sort((a, b) => a.y - b.y);
    for (const e of visibleEntities) {
        drawEntity(e, camX, camY);
    }

    // ---- Projectiles ----
    for (const p of Projectiles) {
        drawProjectile(p, camX, camY);
    }

    // ---- Poison zones ----
    for (const z of PoisonZones) {
        const sx = z.x - camX, sy = z.y - camY;
        ctx.globalAlpha = 0.25 + Math.sin(Game.time * 3) * 0.08;
        ctx.fillStyle = '#27ae60';
        ctx.beginPath();
        ctx.arc(sx, sy, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    // ---- Particles ----
    drawParticles(ctx, camX, camY);

    // ---- Floating texts ----
    drawFloatTexts(ctx, camX, camY);

    // ---- Fog overlay (theme) ----
    ctx.fillStyle = theme.fogColor;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // ---- Lighting ----
    drawLighting(camX, camY);

    // ---- Aim indicator (desktop) ----
    if (!Input.touchMode && Game.state === 'playing') {
        const world = screenToWorld(Input.mouseX, Input.mouseY);
        const sx = world.x - camX, sy = world.y - camY;
        ctx.strokeStyle = 'rgba(255,215,0,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx - 6, sy);
        ctx.lineTo(sx + 6, sy);
        ctx.moveTo(sx, sy - 6);
        ctx.lineTo(sx, sy + 6);
        ctx.stroke();
    }
}

// ------------------------------------------------------------
// Tile drawing
// ------------------------------------------------------------
function drawTile(tx: number, ty: number, camX: number, camY: number, theme: FloorTheme): void {
    if (!ctx || !Dungeon) return;
    const t = Dungeon.tiles[ty][tx];
    const sx = tx * TILE_SIZE - camX;
    const sy = ty * TILE_SIZE - camY;

    // Deterministic per-tile variation
    const hash = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
    const variation = (hash % 100) / 100;

    if (t === TILE.WALL || t === TILE.SECRET) {
        // Wall: draw floor beneath first (for depth illusion), then wall block
        ctx.fillStyle = shade(theme.floorColor, -0.15);
        ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
        // Wall body
        ctx.fillStyle = theme.wallColor;
        ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
        // Wall top face (lighter) — fake 3D
        ctx.fillStyle = theme.wallTopColor;
        ctx.fillRect(sx, sy, TILE_SIZE, 10);
        ctx.fillStyle = shade(theme.wallTopColor, 0.15);
        ctx.fillRect(sx, sy, TILE_SIZE, 3);
        // Brick lines
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(sx, sy + 16, TILE_SIZE, 1);
        ctx.fillRect(sx, sy + 24, TILE_SIZE, 1);
        if (variation > 0.7) {
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fillRect(sx + (hash % 20), sy + 12, 6, 4);
        }
        if (t === TILE.SECRET) {
            // Very subtle crack hint
            ctx.strokeStyle = 'rgba(0,0,0,0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx + 8, sy + 4);
            ctx.lineTo(sx + 14, sy + 14);
            ctx.lineTo(sx + 10, sy + 24);
            ctx.stroke();
        }
        return;
    }

    // Floor base
    ctx.fillStyle = shade(theme.floorColor, (variation - 0.5) * 0.12);
    ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);

    // Floor tile pattern
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    if (variation > 0.85) {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.beginPath();
        ctx.arc(sx + 8 + (hash % 16), sy + 8 + ((hash >> 4) % 16), 2.5, 0, Math.PI * 2);
        ctx.fill();
    }

    switch (t) {
        case TILE.DOOR: {
            ctx.fillStyle = '#6b4a2a';
            ctx.fillRect(sx + 2, sy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.fillStyle = '#8a6238';
            ctx.fillRect(sx + 2, sy + 2, TILE_SIZE - 4, 5);
            ctx.fillStyle = '#d4af37';
            ctx.beginPath();
            ctx.arc(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case TILE.LOCKED_DOOR: {
            ctx.fillStyle = '#4a3a2a';
            ctx.fillRect(sx + 2, sy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.fillStyle = '#6b5638';
            ctx.fillRect(sx + 2, sy + 2, TILE_SIZE - 4, 5);
            ctx.fillStyle = '#d4af37';
            ctx.fillRect(sx + TILE_SIZE / 2 - 4, sy + TILE_SIZE / 2 - 2, 8, 8);
            ctx.beginPath();
            ctx.arc(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2 + 6, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case TILE.TRAP_SPIKE: {
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.fillRect(sx + 4, sy + 4, TILE_SIZE - 8, TILE_SIZE - 8);
            ctx.fillStyle = '#9e9e9e';
            for (let i = 0; i < 3; i++) {
                for (let j = 0; j < 3; j++) {
                    const px = sx + 8 + i * 8;
                    const py = sy + 8 + j * 8;
                    ctx.beginPath();
                    ctx.moveTo(px, py + 5);
                    ctx.lineTo(px + 3, py);
                    ctx.lineTo(px + 6, py + 5);
                    ctx.fill();
                }
            }
            break;
        }
        case TILE.TRAP_DART: {
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.fillRect(sx + 6, sy + 6, TILE_SIZE - 12, TILE_SIZE - 12);
            ctx.fillStyle = '#7a7a7a';
            ctx.beginPath();
            ctx.arc(sx + TILE_SIZE / 2, sy + TILE_SIZE / 2, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case TILE.STAIRS: {
            const isBossFloor = Dungeon.theme.hasBoss && !Game.bossDefeated;
            ctx.fillStyle = '#1a1a2e';
            ctx.fillRect(sx + 2, sy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
            ctx.fillStyle = isBossFloor ? '#5c2e2e' : '#3a3a5c';
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(sx + 4 + i * 2, sy + 6 + i * 6, TILE_SIZE - 8 - i * 4, 4);
            }
            if (isBossFloor) {
                ctx.fillStyle = '#e74c3c';
                ctx.font = '10px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('🔒', sx + TILE_SIZE / 2, sy + TILE_SIZE / 2 + 4);
                ctx.textAlign = 'left';
            } else {
                // Glowing arrow
                const pulse = 0.6 + Math.sin(Game.time * 3) * 0.4;
                ctx.fillStyle = `rgba(255,215,0,${pulse})`;
                ctx.font = 'bold 14px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('▼', sx + TILE_SIZE / 2, sy + TILE_SIZE / 2 + 5);
                ctx.textAlign = 'left';
            }
            break;
        }
        case TILE.LAVA: {
            const pulse = 0.7 + Math.sin(Game.time * 2 + tx) * 0.3;
            ctx.fillStyle = '#e65100';
            ctx.fillRect(sx, sy, TILE_SIZE, TILE_SIZE);
            ctx.fillStyle = `rgba(255,215,0,${pulse * 0.7})`;
            ctx.beginPath();
            ctx.arc(sx + 10 + variation * 12, sy + 10 + variation * 12, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(sx + 22 - variation * 8, sy + 20 - variation * 6, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
    }
}

// ------------------------------------------------------------
// Prop drawing
// ------------------------------------------------------------
function drawProp(p: Prop, camX: number, camY: number, theme: FloorTheme): void {
    if (!ctx) return;
    const sx = p.x - camX;
    const sy = p.y - camY;

    // Shadow
    if (p.kind !== 'torch') {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 12, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    switch (p.kind) {
        case 'chest': {
            const opened = p.opened;
            ctx.fillStyle = opened ? '#5c4a2a' : '#8a6238';
            ctx.fillRect(sx - 13, sy - 8, 26, 18);
            ctx.fillStyle = opened ? '#4a3a20' : '#a07848';
            ctx.fillRect(sx - 13, sy - 8, 26, 7);
            ctx.fillStyle = '#d4af37';
            ctx.fillRect(sx - 3, sy - 2, 6, 8);
            if (!opened) {
                // Sparkle hint
                if (Math.sin(Game.time * 2 + p.tx) > 0.7) {
                    ctx.fillStyle = '#ffd700';
                    ctx.font = '10px sans-serif';
                    ctx.fillText('✨', sx + 8, sy - 10);
                }
            }
            break;
        }
        case 'barrel':
        case 'barrelExplosive': {
            ctx.fillStyle = p.kind === 'barrelExplosive' ? '#7a3a2a' : '#6b4a2a';
            ctx.beginPath();
            ctx.ellipse(sx, sy, 11, 13, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.fillRect(sx - 11, sy - 2, 22, 3);
            ctx.fillRect(sx - 11, sy + 5, 22, 3);
            if (p.kind === 'barrelExplosive') {
                ctx.fillStyle = '#e74c3c';
                ctx.font = '9px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('💥', sx, sy + 3);
                ctx.textAlign = 'left';
            }
            break;
        }
        case 'torch': {
            // Wall torch with flame
            ctx.fillStyle = '#4a3a2a';
            ctx.fillRect(sx - 2, sy - 2, 4, 10);
            const flicker = 0.8 + Math.sin(Game.time * 10 + p.tx * 3) * 0.2;
            ctx.fillStyle = '#ff9f43';
            ctx.beginPath();
            ctx.ellipse(sx, sy - 6, 4 * flicker, 7 * flicker, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffd700';
            ctx.beginPath();
            ctx.ellipse(sx, sy - 4, 2 * flicker, 4 * flicker, 0, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'pillar': {
            ctx.fillStyle = shade(theme.wallTopColor, -0.1);
            ctx.fillRect(sx - 10, sy - 14, 20, 28);
            ctx.fillStyle = shade(theme.wallTopColor, 0.1);
            ctx.fillRect(sx - 10, sy - 14, 20, 5);
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.fillRect(sx - 10, sy - 2, 20, 2);
            break;
        }
        case 'rubble': {
            ctx.fillStyle = '#5c5044';
            ctx.beginPath();
            ctx.arc(sx - 5, sy + 4, 5, 0, Math.PI * 2);
            ctx.arc(sx + 4, sy + 6, 4, 0, Math.PI * 2);
            ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'bones': {
            ctx.strokeStyle = '#d5d8dc';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx - 8, sy + 4);
            ctx.lineTo(sx + 6, sy - 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sx - 6, sy - 5);
            ctx.lineTo(sx + 8, sy + 3);
            ctx.stroke();
            ctx.fillStyle = '#d5d8dc';
            ctx.beginPath();
            ctx.arc(sx + 9, sy - 5, 3.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'statue': {
            ctx.fillStyle = '#6b7a8f';
            ctx.fillRect(sx - 8, sy - 18, 16, 30);
            ctx.beginPath();
            ctx.arc(sx, sy - 22, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(sx - 4, sy - 24, 3, 3);
            ctx.fillRect(sx + 2, sy - 24, 3, 3);
            break;
        }
        case 'shrine': {
            const used = p.used;
            ctx.fillStyle = '#3a3a5c';
            ctx.fillRect(sx - 12, sy - 4, 24, 16);
            ctx.fillStyle = used ? '#2a2a44' : '#5a5a8c';
            ctx.fillRect(sx - 12, sy - 4, 24, 5);
            if (!used) {
                const pulse = 0.6 + Math.sin(Game.time * 2.5) * 0.4;
                ctx.fillStyle = `rgba(125,226,160,${pulse})`;
                ctx.font = '16px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('✦', sx, sy + 6);
                ctx.textAlign = 'left';
            } else {
                ctx.fillStyle = '#555';
                ctx.font = '12px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('✦', sx, sy + 5);
                ctx.textAlign = 'left';
            }
            break;
        }
        case 'merchant': {
            // Cloaked figure with lantern
            ctx.fillStyle = '#2e5c3a';
            ctx.beginPath();
            ctx.moveTo(sx, sy - 20);
            ctx.lineTo(sx - 11, sy + 12);
            ctx.lineTo(sx + 11, sy + 12);
            ctx.fill();
            ctx.fillStyle = '#f1c27d';
            ctx.beginPath();
            ctx.arc(sx, sy - 14, 6, 0, Math.PI * 2);
            ctx.fill();
            // Lantern
            ctx.strokeStyle = '#8a6238';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx + 10, sy - 8);
            ctx.lineTo(sx + 16, sy + 2);
            ctx.stroke();
            const flicker = 0.7 + Math.sin(Game.time * 8) * 0.3;
            ctx.fillStyle = `rgba(255,215,0,${flicker})`;
            ctx.beginPath();
            ctx.arc(sx + 16, sy + 5, 4, 0, Math.PI * 2);
            ctx.fill();
            // "!" marker
            ctx.fillStyle = '#ffd700';
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('!', sx, sy - 28);
            ctx.textAlign = 'left';
            break;
        }
        case 'stairs': {
            // Handled by tile drawing
            break;
        }
    }
}

// ------------------------------------------------------------
// Item drop drawing
// ------------------------------------------------------------
function drawItemDrop(e: any, camX: number, camY: number): void {
    if (!ctx) return;
    const sx = e.x - camX;
    const sy = e.y - camY + Math.sin(Game.time * 3 + e.bobPhase) * 3;
    const item: ItemInstance = e.item;
    const rarityColor = RARITIES[item.rarity].color;

    // Glow for rare+
    if (item.rarity >= 2) {
        const pulse = 0.3 + Math.sin(Game.time * 4 + e.bobPhase) * 0.15;
        ctx.fillStyle = rgba(rarityColor, pulse);
        ctx.beginPath();
        ctx.arc(sx, sy, 16, 0, Math.PI * 2);
        ctx.fill();
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, e.y - camY + 8, 8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.icon, sx, sy + 5);
    ctx.textAlign = 'left';

    // Despawn warning (blink when about to expire)
    if (e.lifeTime < 10 && Math.sin(Game.time * 10) > 0) {
        ctx.globalAlpha = 0.4;
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.icon, sx, sy + 5);
        ctx.textAlign = 'left';
        ctx.globalAlpha = 1;
    }
}

// ------------------------------------------------------------
// Entity drawing (procedural sprites)
// ------------------------------------------------------------
function drawEntity(e: any, camX: number, camY: number): void {
    if (!ctx) return;
    const sx = e.x - camX;
    const sy = e.y - camY;

    // Spawn animation (scale in)
    let scale = 1;
    if (e.spawnAnim !== undefined && e.spawnAnim > 0) {
        scale = 1 - e.spawnAnim * 0.5;
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + e.r * 0.8, e.r * 0.9, e.r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);

    // Invincibility blink
    if (e.isPlayer && e.invincibleTimer > 0 && Math.sin(Game.time * 30) > 0) {
        ctx.globalAlpha = 0.5;
    }
    // Phased wraith
    if (e.isPhased) {
        ctx.globalAlpha = 0.45;
    }

    if (e.isPlayer) {
        drawPlayerSprite(e);
    } else {
        drawEnemySprite(e);
    }

    ctx.restore();
    ctx.globalAlpha = 1;

    // HP bar for enemies
    if (e.isEnemy && e.hp < e.maxHp) {
        const w = Math.max(30, e.r * 2);
        const pct = clamp(e.hp / e.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(sx - w / 2, sy - e.r - 14, w, 5);
        ctx.fillStyle = e.elite ? '#e67e22' : e.def.boss ? '#e74c3c' : '#c0392b';
        ctx.fillRect(sx - w / 2 + 1, sy - e.r - 13, (w - 2) * pct, 3);
        if (e.elite) {
            ctx.fillStyle = '#ffd700';
            ctx.font = '9px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('★', sx, sy - e.r - 16);
            ctx.textAlign = 'left';
        }
    }

    // Shield bubble
    if (e.isPlayer && e.shieldHp > 0) {
        ctx.strokeStyle = 'rgba(93,173,226,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, e.r + 8, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Status icons above head
    if (e.statuses && e.statuses.length > 0) {
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        let ox = 0;
        for (const s of e.statuses) {
            if (s.id === 'slow' || s.id === 'freeze' || s.id === 'poison' || s.id === 'burn' || s.id === 'stun') {
                ctx.fillText(s.icon, sx + ox, sy - e.r - 18);
                ox += 12;
            }
        }
        ctx.textAlign = 'left';
    }
}

function drawPlayerSprite(e: any): void {
    if (!ctx) return;
    const walkBob = e.moving ? Math.sin(e.walkCycle) * 2 : 0;
    const swing = e.swingAnim > 0 ? Math.sin((1 - e.swingAnim) * Math.PI) : 0;
    const hurt = e.hurtTimer > 0;

    // Cloak (dark red)
    ctx.fillStyle = hurt ? '#e74c3c' : '#7a1f2b';
    ctx.beginPath();
    ctx.moveTo(0, -14 + walkBob);
    ctx.lineTo(-11, 12);
    ctx.lineTo(11, 12);
    ctx.fill();

    // Body
    ctx.fillStyle = hurt ? '#ff8a7a' : '#4a4a6a';
    ctx.fillRect(-7, -8 + walkBob, 14, 14);

    // Head with hood
    ctx.fillStyle = hurt ? '#ff8a7a' : '#f1c27d';
    ctx.beginPath();
    ctx.arc(0, -13 + walkBob, 6, 0, Math.PI * 2);
    ctx.fill();
    // Hood
    ctx.fillStyle = hurt ? '#e74c3c' : '#5c1a24';
    ctx.beginPath();
    ctx.arc(0, -15 + walkBob, 7, Math.PI, Math.PI * 2);
    ctx.fill();

    // Weapon arm
    const weapon = e.equipment.weapon;
    const kind = weapon ? weapon.weaponKind : 'sword';
    const armAngle = e.facing + (swing > 0 ? -1.2 + swing * 2.2 : 0.3);
    const handX = Math.cos(armAngle) * 12;
    const handY = Math.sin(armAngle) * 12 - 2 + walkBob;

    ctx.strokeStyle = hurt ? '#ff8a7a' : '#f1c27d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -4 + walkBob);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Weapon
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(armAngle);
    drawWeaponShape(kind, weapon);
    ctx.restore();

    // Offhand shield
    if (e.equipment.offhand) {
        const shX = Math.cos(e.facing + 2.2) * 10;
        const shY = Math.sin(e.facing + 2.2) * 10;
        ctx.fillStyle = '#8a6238';
        ctx.beginPath();
        ctx.arc(shX, shY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d4af37';
        ctx.beginPath();
        ctx.arc(shX, shY, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    // Blocking pose
    if (e.blocking) {
        ctx.strokeStyle = 'rgba(212,175,55,0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(Math.cos(e.facing) * 14, Math.sin(e.facing) * 14 - 2, 8, e.facing - 1, e.facing + 1);
        ctx.stroke();
    }
}

function drawWeaponShape(kind: string, weapon: any): void {
    if (!ctx) return;
    const rarityColor = weapon ? RARITIES[weapon.rarity].color : '#bdc3c7';
    ctx.strokeStyle = rarityColor;
    ctx.fillStyle = rarityColor;
    switch (kind) {
        case 'sword':
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(16, 0);
            ctx.stroke();
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(2, -3);
            ctx.lineTo(2, 3);
            ctx.stroke();
            break;
        case 'axe':
            ctx.strokeStyle = '#8a6238';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(13, 0);
            ctx.stroke();
            ctx.fillStyle = rarityColor;
            ctx.beginPath();
            ctx.moveTo(13, -6);
            ctx.lineTo(19, 0);
            ctx.lineTo(13, 6);
            ctx.fill();
            break;
        case 'bow':
            ctx.strokeStyle = '#8a6238';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, 12, -1.2, 1.2);
            ctx.stroke();
            ctx.strokeStyle = '#d5d8dc';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(Math.cos(-1.2) * 12, Math.sin(-1.2) * 12);
            ctx.lineTo(Math.cos(1.2) * 12, Math.sin(1.2) * 12);
            ctx.stroke();
            break;
        case 'staff':
        case 'wand':
            ctx.strokeStyle = '#6b4a2a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(15, 0);
            ctx.stroke();
            ctx.fillStyle = rarityColor;
            ctx.beginPath();
            ctx.arc(16, 0, 3.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        case 'dagger':
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(11, 0);
            ctx.stroke();
            break;
        case 'spear':
            ctx.strokeStyle = '#8a6238';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(-4, 0);
            ctx.lineTo(18, 0);
            ctx.stroke();
            ctx.fillStyle = rarityColor;
            ctx.beginPath();
            ctx.moveTo(18, -3);
            ctx.lineTo(24, 0);
            ctx.lineTo(18, 3);
            ctx.fill();
            break;
        case 'hammer':
            ctx.strokeStyle = '#8a6238';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(12, 0);
            ctx.stroke();
            ctx.fillStyle = rarityColor;
            ctx.fillRect(10, -5, 9, 10);
            break;
        default:
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(14, 0);
            ctx.stroke();
    }
}

function drawEnemySprite(e: any): void {
    if (!ctx) return;
    const def: EnemyDef = e.def;
    const flash = e.flashTimer > 0;
    const c = flash ? '#ffffff' : def.color;
    const dc = flash ? '#ffffff' : def.darkColor;
    const bob = e.moving ? Math.sin(e.walkCycle) * 2 : Math.sin(e.animTime * 2) * 1;
    const r = e.r;

    switch (e.type) {
        case 'slime':
        case 'slime_small': {
            // Blob
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.ellipse(0, bob * 0.5, r, r * 0.8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = rgba(def.color, 0.5);
            ctx.beginPath();
            ctx.ellipse(-r * 0.3, -r * 0.3, r * 0.4, r * 0.3, 0, 0, Math.PI * 2);
            ctx.fill();
            // Eyes
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(-r * 0.3, -2, 2.5, 0, Math.PI * 2);
            ctx.arc(r * 0.3, -2, 2.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'goblin': {
            // Small green humanoid with dagger
            ctx.fillStyle = dc;
            ctx.fillRect(-6, -4 + bob, 12, 12);
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -8 + bob, 6, 0, Math.PI * 2);
            ctx.fill();
            // Ears
            ctx.beginPath();
            ctx.moveTo(-6, -10 + bob);
            ctx.lineTo(-11, -12 + bob);
            ctx.lineTo(-6, -6 + bob);
            ctx.moveTo(6, -10 + bob);
            ctx.lineTo(11, -12 + bob);
            ctx.lineTo(6, -6 + bob);
            ctx.fill();
            // Eyes
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(-3, -9 + bob, 2.5, 2.5);
            ctx.fillRect(1, -9 + bob, 2.5, 2.5);
            // Dagger
            ctx.strokeStyle = '#bdc3c7';
            ctx.lineWidth = 2;
            const hx = Math.cos(e.facing) * 10, hy = Math.sin(e.facing) * 10;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + Math.cos(e.facing) * 8, hy + Math.sin(e.facing) * 8);
            ctx.stroke();
            break;
        }
        case 'skeleton': {
            // Skull + ribs
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -9 + bob, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(-5, -4 + bob, 10, 3);
            // Eye sockets
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(-2.5, -10 + bob, 2, 0, Math.PI * 2);
            ctx.arc(2.5, -10 + bob, 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e74c3c';
            ctx.beginPath();
            ctx.arc(-2.5, -10 + bob, 1, 0, Math.PI * 2);
            ctx.arc(2.5, -10 + bob, 1, 0, Math.PI * 2);
            ctx.fill();
            // Ribcage
            ctx.strokeStyle = c;
            ctx.lineWidth = 2;
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.moveTo(-6, -2 + bob + i * 4);
                ctx.lineTo(6, -2 + bob + i * 4);
                ctx.stroke();
            }
            // Bone sword
            ctx.strokeStyle = '#d5d8dc';
            ctx.lineWidth = 2.5;
            const hx = Math.cos(e.facing) * 9, hy = Math.sin(e.facing) * 9;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + Math.cos(e.facing) * 10, hy + Math.sin(e.facing) * 10);
            ctx.stroke();
            break;
        }
        case 'zombie': {
            // Shambling humanoid
            ctx.fillStyle = dc;
            ctx.fillRect(-7, -4 + bob, 14, 14);
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -9 + bob, 6.5, 0, Math.PI * 2);
            ctx.fill();
            // Eyes (sickly)
            ctx.fillStyle = '#f9e79f';
            ctx.fillRect(-3, -10 + bob, 2.5, 2.5);
            ctx.fillRect(1, -10 + bob, 2.5, 2.5);
            // Arms out
            ctx.strokeStyle = c;
            ctx.lineWidth = 4;
            const reach = Math.cos(e.facing) * 10;
            ctx.beginPath();
            ctx.moveTo(-6, -2 + bob);
            ctx.lineTo(-6 + reach, -2 + bob + Math.sin(e.facing) * 6);
            ctx.moveTo(6, -2 + bob);
            ctx.lineTo(6 + reach, -2 + bob + Math.sin(e.facing) * 6);
            ctx.stroke();
            break;
        }
        case 'spider': {
            // Body + legs
            ctx.strokeStyle = dc;
            ctx.lineWidth = 2.5;
            for (let i = 0; i < 4; i++) {
                const side = i < 2 ? -1 : 1;
                const ly = -6 + (i % 2) * 8;
                ctx.beginPath();
                ctx.moveTo(side * 4, ly + bob);
                ctx.lineTo(side * 13, ly - 4 + bob + Math.sin(e.walkCycle + i) * 3);
                ctx.stroke();
            }
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.ellipse(0, bob, r * 0.9, r * 0.7, 0, 0, Math.PI * 2);
            ctx.fill();
            // Eyes cluster
            ctx.fillStyle = '#e74c3c';
            for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.arc(-4.5 + i * 3, -4 + bob, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
            // Fangs
            ctx.strokeStyle = '#d5d8dc';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-3, 4 + bob);
            ctx.lineTo(-2, 8 + bob);
            ctx.moveTo(3, 4 + bob);
            ctx.lineTo(2, 8 + bob);
            ctx.stroke();
            break;
        }
        case 'bat': {
            // Wings flapping
            const flap = Math.sin(e.animTime * 14) * 0.5;
            ctx.fillStyle = dc;
            ctx.beginPath();
            ctx.moveTo(0, bob);
            ctx.lineTo(-r - 6, -6 - flap * 8);
            ctx.lineTo(-r + 2, 2);
            ctx.lineTo(-r - 2, 6);
            ctx.lineTo(0, 3);
            ctx.lineTo(r + 2, 6);
            ctx.lineTo(r - 2, 2);
            ctx.lineTo(r + 6, -6 - flap * 8);
            ctx.lineTo(0, bob);
            ctx.fill();
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, bob, 5, 0, Math.PI * 2);
            ctx.fill();
            // Ears
            ctx.beginPath();
            ctx.moveTo(-3, -4 + bob);
            ctx.lineTo(-4, -8 + bob);
            ctx.lineTo(-1, -5 + bob);
            ctx.moveTo(3, -4 + bob);
            ctx.lineTo(4, -8 + bob);
            ctx.lineTo(1, -5 + bob);
            ctx.fill();
            // Eyes
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(-2.5, -1 + bob, 2, 2);
            ctx.fillRect(1, -1 + bob, 2, 2);
            break;
        }
        case 'orc': {
            // Big brute with club
            ctx.fillStyle = dc;
            ctx.fillRect(-9, -4 + bob, 18, 16);
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -10 + bob, 8, 0, Math.PI * 2);
            ctx.fill();
            // Tusks
            ctx.fillStyle = '#d5d8dc';
            ctx.beginPath();
            ctx.moveTo(-4, -4 + bob);
            ctx.lineTo(-3, -1 + bob);
            ctx.lineTo(-2, -4 + bob);
            ctx.moveTo(2, -4 + bob);
            ctx.lineTo(3, -1 + bob);
            ctx.lineTo(4, -4 + bob);
            ctx.fill();
            // Eyes
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(-4, -11 + bob, 3, 3);
            ctx.fillRect(1, -11 + bob, 3, 3);
            // Club
            const hx = Math.cos(e.facing) * 13, hy = Math.sin(e.facing) * 13;
            ctx.strokeStyle = '#6b4a2a';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + Math.cos(e.facing) * 12, hy + Math.sin(e.facing) * 12);
            ctx.stroke();
            ctx.fillStyle = '#8a6238';
            ctx.beginPath();
            ctx.arc(hx + Math.cos(e.facing) * 14, hy + Math.sin(e.facing) * 14, 5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'dark_mage': {
            // Robed figure with staff
            ctx.fillStyle = dc;
            ctx.beginPath();
            ctx.moveTo(0, -16 + bob);
            ctx.lineTo(-10, 12);
            ctx.lineTo(10, 12);
            ctx.fill();
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -11 + bob, 6, 0, Math.PI * 2);
            ctx.fill();
            // Hood shadow face
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(0, -10 + bob, 4.5, 0, Math.PI * 2);
            ctx.fill();
            // Glowing eyes
            ctx.fillStyle = '#b39ddb';
            ctx.fillRect(-2.5, -11 + bob, 2, 2);
            ctx.fillRect(1, -11 + bob, 2, 2);
            // Staff
            const hx = Math.cos(e.facing) * 11, hy = Math.sin(e.facing) * 11;
            ctx.strokeStyle = '#4a3a2a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(hx, hy - 8);
            ctx.lineTo(hx, hy + 10);
            ctx.stroke();
            ctx.fillStyle = '#b39ddb';
            ctx.beginPath();
            ctx.arc(hx, hy - 10, 3.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'troll': {
            // Huge hunched brute
            ctx.fillStyle = dc;
            ctx.beginPath();
            ctx.ellipse(0, 2 + bob, r * 0.95, r * 0.8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -12 + bob, 9, 0, Math.PI * 2);
            ctx.fill();
            // Long arms
            ctx.strokeStyle = c;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(-r * 0.7, 0 + bob);
            ctx.lineTo(-r * 0.9, 10 + bob + Math.sin(e.walkCycle) * 2);
            ctx.moveTo(r * 0.7, 0 + bob);
            ctx.lineTo(r * 0.9, 10 + bob - Math.sin(e.walkCycle) * 2);
            ctx.stroke();
            // Eyes
            ctx.fillStyle = '#f9e79f';
            ctx.fillRect(-4, -13 + bob, 3, 3);
            ctx.fillRect(1, -13 + bob, 3, 3);
            // Mouth
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(-4, -7 + bob, 8, 2.5);
            break;
        }
        case 'wraith': {
            // Ghostly figure, tattered
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.moveTo(0, -14 + bob);
            ctx.quadraticCurveTo(10, -8 + bob, 9, 4 + bob);
            // Tattered bottom
            for (let i = 0; i < 4; i++) {
                const bx = 9 - i * 6;
                ctx.lineTo(bx - 3, 12 + Math.sin(e.animTime * 3 + i) * 3);
                ctx.lineTo(bx - 6, 4 + bob);
            }
            ctx.quadraticCurveTo(-10, -8 + bob, 0, -14 + bob);
            ctx.fill();
            // Face
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(-3, -9 + bob, 2.5, 0, Math.PI * 2);
            ctx.arc(3, -9 + bob, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(0, -3 + bob, 3, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            // Claws
            ctx.strokeStyle = c;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-8, 0 + bob);
            ctx.lineTo(-13, 4 + bob);
            ctx.moveTo(8, 0 + bob);
            ctx.lineTo(13, 4 + bob);
            ctx.stroke();
            break;
        }
        case 'golem': {
            // Stone block figure
            ctx.fillStyle = dc;
            ctx.fillRect(-r * 0.8, -r * 0.4 + bob, r * 1.6, r * 1.1);
            ctx.fillStyle = c;
            ctx.fillRect(-r * 0.5, -r * 1.1 + bob, r, r * 0.8);
            // Cracks
            ctx.strokeStyle = 'rgba(0,0,0,0.4)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(-r * 0.3, -r * 0.8 + bob);
            ctx.lineTo(-r * 0.1, -r * 0.4 + bob);
            ctx.lineTo(-r * 0.3, 0 + bob);
            ctx.stroke();
            // Eyes (glowing core)
            ctx.fillStyle = '#ff9f43';
            ctx.fillRect(-r * 0.3, -r * 0.9 + bob, 4, 4);
            ctx.fillRect(r * 0.2, -r * 0.9 + bob, 4, 4);
            // Core
            ctx.fillStyle = '#e65100';
            ctx.beginPath();
            ctx.arc(0, r * 0.2 + bob, 5, 0, Math.PI * 2);
            ctx.fill();
            // Arms
            ctx.fillStyle = dc;
            ctx.fillRect(-r - 4, -r * 0.2 + bob, 8, r);
            ctx.fillRect(r - 4, -r * 0.2 + bob, 8, r);
            break;
        }
        case 'cultist': {
            // Red-robed figure with dagger
            ctx.fillStyle = dc;
            ctx.beginPath();
            ctx.moveTo(0, -15 + bob);
            ctx.lineTo(-9, 12);
            ctx.lineTo(9, 12);
            ctx.fill();
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, -10 + bob, 5.5, 0, Math.PI * 2);
            ctx.fill();
            // Mask
            ctx.fillStyle = '#d5d8dc';
            ctx.beginPath();
            ctx.arc(0, -9 + bob, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(-2.5, -10 + bob, 2, 2);
            ctx.fillRect(1, -10 + bob, 2, 2);
            // Dagger
            const hx = Math.cos(e.facing) * 10, hy = Math.sin(e.facing) * 10;
            ctx.strokeStyle = '#bdc3c7';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + Math.cos(e.facing) * 9, hy + Math.sin(e.facing) * 9);
            ctx.stroke();
            break;
        }
        case 'crypt_lord': {
            // Crowned skeletal king
            ctx.fillStyle = dc;
            ctx.beginPath();
            ctx.moveTo(0, -18 + bob);
            ctx.lineTo(-12, 14);
            ctx.lineTo(12, 14);
            ctx.fill();
            // Skull
            ctx.fillStyle = '#e0e0e0';
            ctx.beginPath();
            ctx.arc(0, -13 + bob, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(-3, -14 + bob, 2.5, 0, Math.PI * 2);
            ctx.arc(3, -14 + bob, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e74c3c';
            ctx.beginPath();
            ctx.arc(-3, -14 + bob, 1.2, 0, Math.PI * 2);
            ctx.arc(3, -14 + bob, 1.2, 0, Math.PI * 2);
            ctx.fill();
            // Crown
            ctx.fillStyle = '#d4af37';
            ctx.beginPath();
            ctx.moveTo(-7, -20 + bob);
            ctx.lineTo(-7, -25 + bob);
            ctx.lineTo(-3, -21 + bob);
            ctx.lineTo(0, -26 + bob);
            ctx.lineTo(3, -21 + bob);
            ctx.lineTo(7, -25 + bob);
            ctx.lineTo(7, -20 + bob);
            ctx.fill();
            // Sword
            const hx = Math.cos(e.facing) * 13, hy = Math.sin(e.facing) * 13;
            ctx.strokeStyle = '#bdc3c7';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(hx, hy);
            ctx.lineTo(hx + Math.cos(e.facing) * 16, hy + Math.sin(e.facing) * 16);
            ctx.stroke();
            break;
        }
        case 'ember_dragon': {
            // Massive dragon
            const flap = Math.sin(e.animTime * 6) * 0.3;
            // Wings
            ctx.fillStyle = dc;
            ctx.beginPath();
            ctx.moveTo(0, -6 + bob);
            ctx.lineTo(-r - 18, -r - 10 - flap * 10);
            ctx.lineTo(-r - 4, 0);
            ctx.lineTo(-r - 12, 8);
            ctx.lineTo(0, 4);
            ctx.lineTo(r + 12, 8);
            ctx.lineTo(r + 4, 0);
            ctx.lineTo(r + 18, -r - 10 - flap * 10);
            ctx.lineTo(0, -6 + bob);
            ctx.fill();
            // Body
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.ellipse(0, bob, r * 0.9, r * 0.75, 0, 0, Math.PI * 2);
            ctx.fill();
            // Head
            ctx.beginPath();
            ctx.arc(0, -r * 0.7 + bob, r * 0.45, 0, Math.PI * 2);
            ctx.fill();
            // Horns
            ctx.fillStyle = '#d5d8dc';
            ctx.beginPath();
            ctx.moveTo(-r * 0.3, -r * 1.0 + bob);
            ctx.lineTo(-r * 0.45, -r * 1.3 + bob);
            ctx.lineTo(-r * 0.15, -r * 1.05 + bob);
            ctx.moveTo(r * 0.3, -r * 1.0 + bob);
            ctx.lineTo(r * 0.45, -r * 1.3 + bob);
            ctx.lineTo(r * 0.15, -r * 1.05 + bob);
            ctx.fill();
            // Eyes
            ctx.fillStyle = '#ffd700';
            ctx.beginPath();
            ctx.arc(-r * 0.18, -r * 0.75 + bob, 3.5, 0, Math.PI * 2);
            ctx.arc(r * 0.18, -r * 0.75 + bob, 3.5, 0, Math.PI * 2);
            ctx.fill();
            // Belly plates
            ctx.fillStyle = '#ffd54f';
            ctx.beginPath();
            ctx.ellipse(0, r * 0.3 + bob, r * 0.5, r * 0.35, 0, 0, Math.PI * 2);
            ctx.fill();
            // Tail
            ctx.strokeStyle = c;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.moveTo(0, r * 0.6 + bob);
            ctx.quadraticCurveTo(Math.sin(e.animTime * 2) * 10, r + 10, Math.sin(e.animTime * 2 + 1) * 14, r + 18);
            ctx.stroke();
            break;
        }
        default: {
            // Fallback blob
            ctx.fillStyle = c;
            ctx.beginPath();
            ctx.arc(0, bob, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#1a1a1a';
            ctx.beginPath();
            ctx.arc(-r * 0.3, -2, 2.5, 0, Math.PI * 2);
            ctx.arc(r * 0.3, -2, 2.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // Elite aura
    if (e.elite) {
        ctx.strokeStyle = 'rgba(230,126,34,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Charge telegraph
    if (e.chargeState === 'telegraph') {
        ctx.strokeStyle = 'rgba(231,76,60,0.8)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(e.chargeDir) * 120, Math.sin(e.chargeDir) * 120);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}

// ------------------------------------------------------------
// Projectile drawing
// ------------------------------------------------------------
function drawProjectile(p: any, camX: number, camY: number): void {
    if (!ctx) return;
    const sx = p.x - camX;
    const sy = p.y - camY;
    if (sx < -30 || sy < -30 || sx > CANVAS_W + 30 || sy > CANVAS_H + 30) return;

    switch (p.kind) {
        case 'arrow': {
            ctx.strokeStyle = '#d5d8dc';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sx - Math.cos(p.facing) * 8, sy - Math.sin(p.facing) * 8);
            ctx.lineTo(sx + Math.cos(p.facing) * 6, sy + Math.sin(p.facing) * 6);
            ctx.stroke();
            ctx.fillStyle = '#8a6238';
            ctx.beginPath();
            ctx.arc(sx - Math.cos(p.facing) * 8, sy - Math.sin(p.facing) * 8, 2, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'fireBolt': {
            const flicker = 0.8 + Math.sin(Game.time * 20) * 0.2;
            ctx.fillStyle = '#e65100';
            ctx.beginPath();
            ctx.arc(sx, sy, 7 * flicker, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffd700';
            ctx.beginPath();
            ctx.arc(sx, sy, 4 * flicker, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'magicBolt': {
            ctx.fillStyle = '#7e57c2';
            ctx.beginPath();
            ctx.arc(sx, sy, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#d1c4e9';
            ctx.beginPath();
            ctx.arc(sx, sy, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'darkBolt': {
            ctx.fillStyle = '#4a148c';
            ctx.beginPath();
            ctx.arc(sx, sy, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#b39ddb';
            ctx.beginPath();
            ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'frostBolt': {
            ctx.fillStyle = '#5dade2';
            ctx.beginPath();
            ctx.arc(sx, sy, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#d6eaf8';
            ctx.beginPath();
            ctx.arc(sx, sy, 2, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'bone': {
            ctx.fillStyle = '#e0e0e0';
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(p.facing);
            ctx.fillRect(-5, -2, 10, 4);
            ctx.beginPath();
            ctx.arc(-5, -2, 2.5, 0, Math.PI * 2);
            ctx.arc(-5, 2, 2.5, 0, Math.PI * 2);
            ctx.arc(5, -2, 2.5, 0, Math.PI * 2);
            ctx.arc(5, 2, 2.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            break;
        }
        case 'rock': {
            ctx.fillStyle = '#78909c';
            ctx.beginPath();
            ctx.arc(sx, sy, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#546e7a';
            ctx.beginPath();
            ctx.arc(sx - 2, sy - 2, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
        case 'bomb': {
            ctx.fillStyle = '#37474f';
            ctx.beginPath();
            ctx.arc(sx, sy, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ff9f43';
            ctx.beginPath();
            ctx.arc(sx, sy - 6, 2.5 + Math.sin(Game.time * 15) * 1, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
    }
}

// ------------------------------------------------------------
// Lighting pass
// ------------------------------------------------------------
function drawLighting(camX: number, camY: number): void {
    if (!ctx || !lightCtx || !lightCanvas) return;
    const lc = lightCtx;

    // Fill with darkness
    lc.clearRect(0, 0, CANVAS_W, CANVAS_H);
    lc.fillStyle = 'rgba(2, 2, 12, 0.88)';
    lc.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Cut light holes
    lc.globalCompositeOperation = 'destination-out';

    const cutLight = (x: number, y: number, radius: number, strength: number) => {
        const sx = x - camX;
        const sy = y - camY;
        if (sx < -radius || sy < -radius || sx > CANVAS_W + radius || sy > CANVAS_H + radius) return;
        const grad = lc.createRadialGradient(sx, sy, 0, sx, sy, radius);
        grad.addColorStop(0, `rgba(0,0,0,${strength})`);
        grad.addColorStop(0.6, `rgba(0,0,0,${strength * 0.6})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lc.fillStyle = grad;
        lc.beginPath();
        lc.arc(sx, sy, radius, 0, Math.PI * 2);
        lc.fill();
    };

    // Player light (torch glow)
    if (Player) {
        const flicker = 0.95 + Math.sin(Game.time * 7) * 0.05;
        cutLight(Player.x, Player.y, 240 * flicker, 0.95);
        cutLight(Player.x, Player.y, 110, 1);
    }

    // Torch lights
    if (Dungeon) {
        for (const p of Dungeon.props) {
            if (p.kind === 'torch') {
                const flicker = 0.9 + Math.sin(Game.time * 9 + p.tx * 5) * 0.1;
                cutLight(p.x, p.y, 130 * flicker, 0.85);
            } else if (p.kind === 'shrine' && !p.used) {
                cutLight(p.x, p.y, 100, 0.7);
            } else if (p.kind === 'merchant') {
                cutLight(p.x, p.y, 120, 0.8);
            } else if (p.kind === 'stairs') {
                const isBossFloor = Dungeon.theme.hasBoss && !Game.bossDefeated;
                if (!isBossFloor) cutLight(p.x, p.y, 90, 0.6);
            }
        }
    }

    // Lava glow
    if (Dungeon) {
        const startTx = Math.max(0, Math.floor(camX / TILE_SIZE));
        const endTx = Math.min(Dungeon.w - 1, Math.ceil((camX + CANVAS_W) / TILE_SIZE));
        const startTy = Math.max(0, Math.floor(camY / TILE_SIZE));
        const endTy = Math.min(Dungeon.h - 1, Math.ceil((camY + CANVAS_H) / TILE_SIZE));
        for (let ty = startTy; ty <= endTy; ty++) {
            for (let tx = startTx; tx <= endTx; tx++) {
                if (Dungeon.tiles[ty][tx] === TILE.LAVA) {
                    cutLight(tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, 70, 0.5);
                }
            }
        }
    }

    // Projectile lights
    for (const p of Projectiles) {
        if (p.kind === 'fireBolt' || p.kind === 'magicBolt' || p.kind === 'darkBolt') {
            cutLight(p.x, p.y, 70, 0.6);
        }
    }

    lc.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
}

// ------------------------------------------------------------
// Minimap
// ------------------------------------------------------------
function drawMinimap(): void {
    const mm = elOrNull<HTMLCanvasElement>('minimap');
    if (!mm || !Dungeon || !Player) return;
    const mctx = mm.getContext('2d');
    if (!mctx) return;
    const W = mm.width;
    const H = mm.height;
    mctx.clearRect(0, 0, W, H);
    mctx.fillStyle = '#0a0a14';
    mctx.fillRect(0, 0, W, H);

    const scaleX = W / Dungeon.w;
    const scaleY = H / Dungeon.h;
    const scale = Math.min(scaleX, scaleY);
    const offX = (W - Dungeon.w * scale) / 2;
    const offY = (H - Dungeon.h * scale) / 2;

    for (let ty = 0; ty < Dungeon.h; ty++) {
        for (let tx = 0; tx < Dungeon.w; tx++) {
            if (!Dungeon.explored[ty][tx]) continue;
            const t = Dungeon.tiles[ty][tx];
            if (t === TILE.WALL || t === TILE.SECRET) continue;
            mctx.fillStyle = t === TILE.STAIRS ? '#ffd700' : t === TILE.LAVA ? '#e65100' : '#3a3a5c';
            mctx.fillRect(offX + tx * scale, offY + ty * scale, Math.max(1, scale), Math.max(1, scale));
        }
    }

    // Props markers
    for (const p of Dungeon.props) {
        if (!Dungeon.explored[p.ty] || !Dungeon.explored[p.ty][p.tx]) continue;
        if (p.kind === 'chest' && !p.opened) mctx.fillStyle = '#d4af37';
        else if (p.kind === 'shrine' && !p.used) mctx.fillStyle = '#7ee2a0';
        else if (p.kind === 'merchant') mctx.fillStyle = '#2ecc71';
        else continue;
        mctx.fillRect(offX + p.tx * scale - 1, offY + p.ty * scale - 1, 3, 3);
    }

    // Enemies (only if recently seen / aggro)
    for (const e of Entities) {
        if (!e.isEnemy || e.dead) continue;
        const { tx, ty } = worldToTile(e.x, e.y);
        if (tx < 0 || ty < 0 || tx >= Dungeon.w || ty >= Dungeon.h) continue;
        if (!Dungeon.explored[ty][tx]) continue;
        mctx.fillStyle = e.def.boss ? '#e74c3c' : '#c0392b';
        const s = e.def.boss ? 4 : 2.5;
        mctx.fillRect(offX + tx * scale - s / 2, offY + ty * scale - s / 2, s, s);
    }

    // Player
    mctx.fillStyle = '#ffffff';
    mctx.beginPath();
    mctx.arc(offX + Player.tileX * scale + scale / 2, offY + Player.tileY * scale + scale / 2, 3, 0, Math.PI * 2);
    mctx.fill();
    mctx.strokeStyle = '#ffd700';
    mctx.lineWidth = 1;
    mctx.stroke();
}
