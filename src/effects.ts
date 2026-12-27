// ============================================================
// EMBERFALL DEPTHS — Particle & Floating Text Effects
// ============================================================

interface Particle {
    x: number; y: number;
    vx: number; vy: number;
    life: number; maxLife: number;
    size: number;
    color: string;
    gravity: number;
    drag: number;
    kind: string;
    dead: boolean;
}

const PARTICLE_COLORS: Record<string, string[]> = {
    blood: ['#c0392b', '#e74c3c', '#7a1f1f', '#922b21'],
    fire: ['#ff9f43', '#e65100', '#ffd700', '#ff6b35'],
    frost: ['#8ec8e8', '#5dade2', '#d6eaf8', '#aed6f1'],
    magic: ['#b39ddb', '#7e57c2', '#d1c4e9', '#9575cd'],
    spark: ['#ffd700', '#fff3b0', '#f39c12', '#ffffff'],
    dust: ['#8a7a5c', '#6b5d43', '#a89878', '#5c5044'],
    heal: ['#7ee2a0', '#2ecc71', '#a9dfbf', '#f9e79f'],
    soul: ['#b0bec5', '#78909c', '#eceff1', '#90a4ae'],
    poison: ['#7ee2a0', '#27ae60', '#a9dfbf', '#58d68d'],
    sparkle: ['#ffd700', '#fff9c4', '#ffffff', '#ffe082'],
    shield: ['#5dade2', '#85c1e9', '#d6eaf8'],
    levelup: ['#ffd700', '#fff3b0', '#f39c12', '#ffffff', '#7ee2a0'],
    smoke: ['#555555', '#777777', '#333333', '#999999'],
    leaf: ['#7ee2a0', '#27ae60', '#a9dfbf'],
    ember: ['#ff9f43', '#e65100', '#ffd700'],
    spore: ['#aed6f1', '#85c1e9', '#d6eaf8']
};

function spawnParticles(x: number, y: number, kind: string, count: number, opts?: { speed?: number; size?: number; life?: number; spread?: number }): void {
    const colors = PARTICLE_COLORS[kind] || PARTICLE_COLORS.spark;
    const speed = opts?.speed || (kind === 'dust' ? 40 : kind === 'smoke' ? 25 : 120);
    const size = opts?.size || (kind === 'smoke' ? 8 : 3);
    const life = opts?.life || (kind === 'smoke' ? 1.2 : 0.6);
    const spread = opts?.spread || Math.PI * 2;

    for (let i = 0; i < count; i++) {
        if (Particles.length > 900) return; // cap
        const a = rand(0, spread) - spread / 2 + (spread < Math.PI * 2 ? 0 : 0);
        const sp = rand(speed * 0.3, speed);
        const p: Particle = {
            x: x + rand(-4, 4),
            y: y + rand(-4, 4),
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - (kind === 'heal' || kind === 'sparkle' || kind === 'levelup' ? 40 : 0),
            life: rand(life * 0.5, life),
            maxLife: life,
            size: rand(size * 0.5, size * 1.4),
            color: randPick(colors),
            gravity: kind === 'blood' || kind === 'dust' ? 60 : kind === 'fire' || kind === 'ember' ? -30 : 0,
            drag: 2.5,
            kind,
            dead: false
        };
        Particles.push(p);
    }
}

function spawnRing(x: number, y: number, radius: number, color: string): void {
    // Expanding ring effect via particles arranged in a circle
    const count = Math.floor(radius / 6);
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        Particles.push({
            x: x + Math.cos(a) * radius * 0.3,
            y: y + Math.sin(a) * radius * 0.3,
            vx: Math.cos(a) * radius * 2.2,
            vy: Math.sin(a) * radius * 2.2,
            life: 0.35,
            maxLife: 0.35,
            size: 3,
            color,
            gravity: 0,
            drag: 4,
            kind: 'ring',
            dead: false
        });
    }
}

function updateParticles(dt: number): void {
    for (let i = Particles.length - 1; i >= 0; i--) {
        const p = Particles[i];
        p.life -= dt;
        if (p.life <= 0) {
            Particles.splice(i, 1);
            continue;
        }
        p.vy += p.gravity * dt;
        const dragF = Math.pow(0.1, p.drag * dt);
        p.vx *= dragF;
        p.vy *= dragF;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
    }
}

function drawParticles(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const p of Particles) {
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        const sx = p.x - camX;
        const sy = p.y - camY;
        if (sx < -20 || sy < -20 || sx > 1300 || sy > 740) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        const s = p.size * (p.kind === 'smoke' ? (1.6 - alpha) : 1);
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.5, s), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;
}

// ------------------------------------------------------------
// Floating text (damage numbers, pickups, XP)
// ------------------------------------------------------------
interface FloatText {
    x: number; y: number;
    text: string;
    color: string;
    size: number;
    life: number;
    maxLife: number;
    vy: number;
    dead: boolean;
}

function addFloatText(x: number, y: number, text: string, color: string, size: number = 13): void {
    if (FloatTexts.length > 60) FloatTexts.shift();
    FloatTexts.push({
        x: x + rand(-6, 6), y,
        text, color, size,
        life: 0.9, maxLife: 0.9,
        vy: -45,
        dead: false
    });
}

function updateFloatTexts(dt: number): void {
    for (let i = FloatTexts.length - 1; i >= 0; i--) {
        const ft = FloatTexts[i];
        ft.life -= dt;
        ft.y += ft.vy * dt;
        ft.vy *= Math.pow(0.1, 2 * dt);
        if (ft.life <= 0) FloatTexts.splice(i, 1);
    }
}

function drawFloatTexts(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    ctx.textAlign = 'center';
    for (const ft of FloatTexts) {
        const alpha = clamp(ft.life / ft.maxLife, 0, 1);
        const sx = ft.x - camX;
        const sy = ft.y - camY;
        if (sx < -40 || sy < -20 || sx > 1320 || sy > 740) continue;
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${ft.size}px 'IM Fell English', Georgia, serif`;
        ctx.fillStyle = '#000000';
        ctx.fillText(ft.text, sx + 1, sy + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, sx, sy);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
}

// ------------------------------------------------------------
// Ambient particles (dust, embers, spores per floor theme)
// ------------------------------------------------------------
let ambientTimer = 0;

function updateAmbient(dt: number, theme: FloorTheme): void {
    ambientTimer -= dt;
    if (ambientTimer > 0) return;
    ambientTimer = 0.15;
    if (!Player) return;
    const kind = theme.ambientParticles;
    // Spawn around the player within view
    const x = Player.x + rand(-500, 500);
    const y = Player.y + rand(-350, 350);
    if (kind === 'embers') {
        Particles.push({
            x, y, vx: rand(-8, 8), vy: rand(-30, -10),
            life: rand(2, 4), maxLife: 4, size: rand(1, 2.5),
            color: randPick(PARTICLE_COLORS.ember), gravity: -8, drag: 0.2, kind: 'ember', dead: false
        });
    } else if (kind === 'spores') {
        Particles.push({
            x, y, vx: rand(-12, 12), vy: rand(-8, 8),
            life: rand(3, 5), maxLife: 5, size: rand(1, 2),
            color: randPick(PARTICLE_COLORS.spore), gravity: 0, drag: 0.1, kind: 'spore', dead: false
        });
    } else {
        Particles.push({
            x, y, vx: rand(-6, 6), vy: rand(-4, 4),
            life: rand(2, 4), maxLife: 4, size: rand(0.8, 1.8),
            color: randPick(PARTICLE_COLORS.dust), gravity: 0, drag: 0.1, kind: 'dust', dead: false
        });
    }
}
