// ============================================================
// EMBERFALL DEPTHS — Utility Library
// Math helpers, seeded RNG, pathfinding, color utilities,
// event bus, and general-purpose functions.
// ============================================================
// ------------------------------------------------------------
// Seeded Random Number Generator (mulberry32)
// Used for reproducible dungeon generation.
// ------------------------------------------------------------
class RNG {
    constructor(seed) {
        this.state = seed >>> 0;
        if (this.state === 0)
            this.state = 0x9e3779b9;
    }
    reseed(seed) {
        this.state = seed >>> 0;
        if (this.state === 0)
            this.state = 0x9e3779b9;
    }
    // Returns a float in [0, 1)
    next() {
        let t = (this.state += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    // Returns a float in [min, max)
    range(min, max) {
        return min + this.next() * (max - min);
    }
    // Returns an integer in [min, max] inclusive
    int(min, max) {
        return Math.floor(this.range(min, max + 1));
    }
    // Returns true with the given probability [0..1]
    chance(p) {
        return this.next() < p;
    }
    // Picks a random element from an array
    pick(arr) {
        if (arr.length === 0)
            return undefined;
        return arr[Math.floor(this.next() * arr.length)];
    }
    // Picks an element using weighted entries: [{item, weight}, ...]
    weightedPick(entries) {
        let total = 0;
        for (const e of entries)
            total += e.weight;
        let roll = this.next() * total;
        for (const e of entries) {
            roll -= e.weight;
            if (roll <= 0)
                return e.item;
        }
        return entries[entries.length - 1].item;
    }
    // Fisher-Yates shuffle (in place, returns the array)
    shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(this.next() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }
    // Gaussian-ish distribution centered on mean
    gaussian(mean, spread) {
        return mean + (this.next() + this.next() + this.next() - 1.5) * spread;
    }
}
// Global unseeded RNG for gameplay randomness (non-deterministic)
const Rnd = new RNG((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
// ------------------------------------------------------------
// Math helpers
// ------------------------------------------------------------
function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
}
function lerp(a, b, t) {
    return a + (b - a) * t;
}
function dist(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
}
function distSq(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
}
function angleTo(x1, y1, x2, y2) {
    return Math.atan2(y2 - y1, x2 - x1);
}
function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI)
        d -= Math.PI * 2;
    while (d < -Math.PI)
        d += Math.PI * 2;
    return d;
}
function angleLerp(a, b, t) {
    return a + angleDiff(b, a) * t;
}
function rand(min, max) {
    return Rnd.range(min, max);
}
function randInt(min, max) {
    return Rnd.int(min, max);
}
function randChance(p) {
    return Rnd.chance(p);
}
function randPick(arr) {
    return Rnd.pick(arr);
}
function randWeighted(entries) {
    return Rnd.weightedPick(entries);
}
function shuffleArr(arr) {
    return Rnd.shuffle(arr);
}
function choice(...args) {
    return args[Math.floor(Math.random() * args.length)];
}
function coinFlip() {
    return Math.random() < 0.5;
}
// Smoothstep easing
function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
}
// Ease-out cubic
function easeOutCubic(t) {
    return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}
// Ease-in-out sine
function easeInOutSine(t) {
    return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
}
function vec(x, y) {
    return { x, y };
}
function vecAdd(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
}
function vecSub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
}
function vecScale(a, s) {
    return { x: a.x * s, y: a.y * s };
}
function vecLen(a) {
    return Math.sqrt(a.x * a.x + a.y * a.y);
}
function vecNorm(a) {
    const l = vecLen(a) || 1;
    return { x: a.x / l, y: a.y / l };
}
function vecFromAngle(angle, mag) {
    return { x: Math.cos(angle) * mag, y: Math.sin(angle) * mag };
}
// ------------------------------------------------------------
// Grid / tile helpers
// ------------------------------------------------------------
// Bresenham line between two grid points; returns list of [x, y]
function gridLine(x0, y0, x1, y1) {
    const points = [];
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    while (true) {
        points.push([x, y]);
        if (x === x1 && y === y1)
            break;
        const e2 = 2 * err;
        if (e2 > -dy) {
            err -= dy;
            x += sx;
        }
        if (e2 < dx) {
            err += dx;
            y += sy;
        }
    }
    return points;
}
// Line of sight check using a tile-blocking callback.
// Returns true if the line is unobstructed.
function hasLineOfSight(x0, y0, x1, y1, isBlocked) {
    const line = gridLine(x0, y0, x1, y1);
    // Skip the first and last points (the entities' own tiles)
    for (let i = 1; i < line.length - 1; i++) {
        if (isBlocked(line[i][0], line[i][1]))
            return false;
    }
    return true;
}
// Breadth-first search pathfinding on a tile grid.
// isWalkable(tx, ty) -> boolean. Returns array of [x, y] waypoints
// (excluding start, including goal), or empty array if unreachable.
function findPath(sx, sy, gx, gy, isWalkable, maxNodes = 4000) {
    if (sx === gx && sy === gy)
        return [];
    if (!isWalkable(gx, gy))
        return [];
    const key = (x, y) => x + ',' + y;
    const visited = new Map();
    const queue = [[sx, sy]];
    visited.set(key(sx, sy), null);
    let head = 0;
    let nodes = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length && nodes < maxNodes) {
        const [cx, cy] = queue[head++];
        nodes++;
        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            const k = key(nx, ny);
            if (visited.has(k))
                continue;
            if (!isWalkable(nx, ny))
                continue;
            visited.set(k, [cx, cy]);
            if (nx === gx && ny === gy) {
                // Reconstruct path
                const path = [];
                let cur = [nx, ny];
                while (cur) {
                    path.unshift(cur);
                    cur = visited.get(key(cur[0], cur[1]));
                }
                path.shift(); // remove start
                return path;
            }
            queue.push([nx, ny]);
        }
    }
    return [];
}
// Flood fill from a start point; returns Set of "x,y" reachable tiles.
function floodFill(sx, sy, isWalkable, maxTiles = 20000) {
    const seen = new Set();
    const queue = [[sx, sy]];
    seen.add(sx + ',' + sy);
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length && seen.size < maxTiles) {
        const [cx, cy] = queue[head++];
        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            const k = nx + ',' + ny;
            if (seen.has(k))
                continue;
            if (!isWalkable(nx, ny))
                continue;
            seen.add(k);
            queue.push([nx, ny]);
        }
    }
    return seen;
}
// ------------------------------------------------------------
// Color helpers
// ------------------------------------------------------------
function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgbToHex(r, g, b) {
    const to = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + to(r) + to(g) + to(b);
}
// Lighten/darken a hex color by amount (-1..1)
function shade(hex, amount) {
    const { r, g, b } = hexToRgb(hex);
    const t = amount < 0 ? 0 : 255;
    const p = Math.abs(amount);
    return rgbToHex(lerp(r, t, p), lerp(g, t, p), lerp(b, t, p));
}
function rgba(hex, alpha) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${alpha})`;
}
function mixColor(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex(lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t));
}
// ------------------------------------------------------------
// Object helpers
// ------------------------------------------------------------
function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}
function formatNumber(n) {
    if (n >= 1000000)
        return (n / 1000000).toFixed(1) + 'M';
    if (n >= 10000)
        return (n / 1000).toFixed(1) + 'K';
    return Math.floor(n).toString();
}
function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
}
// Capitalize first letter
function cap(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
}
// ------------------------------------------------------------
// Simple event bus
// ------------------------------------------------------------
class EventBus {
    constructor() {
        this.handlers = new Map();
    }
    on(event, fn) {
        if (!this.handlers.has(event))
            this.handlers.set(event, []);
        this.handlers.get(event).push(fn);
    }
    off(event, fn) {
        const list = this.handlers.get(event);
        if (!list)
            return;
        const i = list.indexOf(fn);
        if (i >= 0)
            list.splice(i, 1);
    }
    emit(event, data) {
        const list = this.handlers.get(event);
        if (!list)
            return;
        for (const fn of list.slice()) {
            try {
                fn(data);
            }
            catch (e) {
                console.error('EventBus error', event, e);
            }
        }
    }
}
const Bus = new EventBus();
// ------------------------------------------------------------
// Cooldown / timer helper
// ------------------------------------------------------------
class Cooldown {
    constructor() {
        this.remaining = 0;
        this.duration = 0;
    }
    start(duration) {
        this.duration = duration;
        this.remaining = duration;
    }
    update(dt) {
        if (this.remaining > 0)
            this.remaining -= dt;
    }
    get ready() {
        return this.remaining <= 0;
    }
    get fraction() {
        if (this.duration <= 0)
            return 1;
        return clamp(1 - this.remaining / this.duration, 0, 1);
    }
    get timeLeft() {
        return Math.max(0, this.remaining);
    }
}
function makeStatus(id, name, icon, duration, magnitude, color, tickRate = 1) {
    return {
        id, name, icon, duration, remaining: duration,
        tickRate, tickTimer: 0, magnitude, stackable: false, color
    };
}
// ------------------------------------------------------------
// Weighted random table helper for loot
// ------------------------------------------------------------
function rollTable(table) {
    let total = 0;
    for (const e of table)
        total += e.weight;
    let roll = Math.random() * total;
    for (const e of table) {
        roll -= e.weight;
        if (roll <= 0)
            return e.item;
    }
    return table[table.length - 1].item;
}
// ------------------------------------------------------------
// DOM helpers
// ------------------------------------------------------------
function el(id) {
    const e = document.getElementById(id);
    if (!e)
        throw new Error('Element not found: ' + id);
    return e;
}
function elOrNull(id) {
    return document.getElementById(id);
}
function createEl(tag, className, html) {
    const e = document.createElement(tag);
    if (className)
        e.className = className;
    if (html !== undefined)
        e.innerHTML = html;
    return e;
}
// Escape HTML to prevent breaking markup with item names
function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
