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
    private state: number;

    constructor(seed: number) {
        this.state = seed >>> 0;
        if (this.state === 0) this.state = 0x9e3779b9;
    }

    reseed(seed: number): void {
        this.state = seed >>> 0;
        if (this.state === 0) this.state = 0x9e3779b9;
    }

    // Returns a float in [0, 1)
    next(): number {
        let t = (this.state += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    // Returns a float in [min, max)
    range(min: number, max: number): number {
        return min + this.next() * (max - min);
    }

    // Returns an integer in [min, max] inclusive
    int(min: number, max: number): number {
        return Math.floor(this.range(min, max + 1));
    }

    // Returns true with the given probability [0..1]
    chance(p: number): boolean {
        return this.next() < p;
    }

    // Picks a random element from an array
    pick<T>(arr: T[]): T {
        if (arr.length === 0) return undefined as unknown as T;
        return arr[Math.floor(this.next() * arr.length)];
    }

    // Picks an element using weighted entries: [{item, weight}, ...]
    weightedPick<T>(entries: { item: T; weight: number }[]): T {
        let total = 0;
        for (const e of entries) total += e.weight;
        let roll = this.next() * total;
        for (const e of entries) {
            roll -= e.weight;
            if (roll <= 0) return e.item;
        }
        return entries[entries.length - 1].item;
    }

    // Fisher-Yates shuffle (in place, returns the array)
    shuffle<T>(arr: T[]): T[] {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(this.next() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    // Gaussian-ish distribution centered on mean
    gaussian(mean: number, spread: number): number {
        return mean + (this.next() + this.next() + this.next() - 1.5) * spread;
    }
}

// Global unseeded RNG for gameplay randomness (non-deterministic)
const Rnd = new RNG((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);

// ------------------------------------------------------------
// Math helpers
// ------------------------------------------------------------
function clamp(v: number, min: number, max: number): number {
    return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
}

function distSq(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
}

function angleTo(x1: number, y1: number, x2: number, y2: number): number {
    return Math.atan2(y2 - y1, x2 - x1);
}

function angleDiff(a: number, b: number): number {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
}

function angleLerp(a: number, b: number, t: number): number {
    return a + angleDiff(b, a) * t;
}

function rand(min: number, max: number): number {
    return Rnd.range(min, max);
}

function randInt(min: number, max: number): number {
    return Rnd.int(min, max);
}

function randChance(p: number): boolean {
    return Rnd.chance(p);
}

function randPick<T>(arr: T[]): T {
    return Rnd.pick(arr);
}

function randWeighted<T>(entries: { item: T; weight: number }[]): T {
    return Rnd.weightedPick(entries);
}

function shuffleArr<T>(arr: T[]): T[] {
    return Rnd.shuffle(arr);
}

function choice<T>(...args: T[]): T {
    return args[Math.floor(Math.random() * args.length)];
}

function coinFlip(): boolean {
    return Math.random() < 0.5;
}

// Smoothstep easing
function smoothstep(t: number): number {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
}

// Ease-out cubic
function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

// Ease-in-out sine
function easeInOutSine(t: number): number {
    return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
}

// ------------------------------------------------------------
// Vector helpers (plain objects {x, y})
// ------------------------------------------------------------
interface Vec2 { x: number; y: number; }

function vec(x: number, y: number): Vec2 {
    return { x, y };
}

function vecAdd(a: Vec2, b: Vec2): Vec2 {
    return { x: a.x + b.x, y: a.y + b.y };
}

function vecSub(a: Vec2, b: Vec2): Vec2 {
    return { x: a.x - b.x, y: a.y - b.y };
}

function vecScale(a: Vec2, s: number): Vec2 {
    return { x: a.x * s, y: a.y * s };
}

function vecLen(a: Vec2): number {
    return Math.sqrt(a.x * a.x + a.y * a.y);
}

function vecNorm(a: Vec2): Vec2 {
    const l = vecLen(a) || 1;
    return { x: a.x / l, y: a.y / l };
}

function vecFromAngle(angle: number, mag: number): Vec2 {
    return { x: Math.cos(angle) * mag, y: Math.sin(angle) * mag };
}

// ------------------------------------------------------------
// Grid / tile helpers
// ------------------------------------------------------------

// Bresenham line between two grid points; returns list of [x, y]
function gridLine(x0: number, y0: number, x1: number, y1: number): [number, number][] {
    const points: [number, number][] = [];
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0;
    let y = y0;
    while (true) {
        points.push([x, y]);
        if (x === x1 && y === y1) break;
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; x += sx; }
        if (e2 < dx) { err += dx; y += sy; }
    }
    return points;
}

// Line of sight check using a tile-blocking callback.
// Returns true if the line is unobstructed.
function hasLineOfSight(
    x0: number, y0: number, x1: number, y1: number,
    isBlocked: (tx: number, ty: number) => boolean
): boolean {
    const line = gridLine(x0, y0, x1, y1);
    // Skip the first and last points (the entities' own tiles)
    for (let i = 1; i < line.length - 1; i++) {
        if (isBlocked(line[i][0], line[i][1])) return false;
    }
    return true;
}

// Breadth-first search pathfinding on a tile grid.
// isWalkable(tx, ty) -> boolean. Returns array of [x, y] waypoints
// (excluding start, including goal), or empty array if unreachable.
function findPath(
    sx: number, sy: number, gx: number, gy: number,
    isWalkable: (tx: number, ty: number) => boolean,
    maxNodes: number = 4000
): [number, number][] {
    if (sx === gx && sy === gy) return [];
    if (!isWalkable(gx, gy)) return [];

    const key = (x: number, y: number) => x + ',' + y;
    const visited = new Map<string, [number, number] | null>();
    const queue: [number, number][] = [[sx, sy]];
    visited.set(key(sx, sy), null);
    let head = 0;
    let nodes = 0;

    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    while (head < queue.length && nodes < maxNodes) {
        const [cx, cy] = queue[head++];
        nodes++;
        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            const k = key(nx, ny);
            if (visited.has(k)) continue;
            if (!isWalkable(nx, ny)) continue;
            visited.set(k, [cx, cy]);
            if (nx === gx && ny === gy) {
                // Reconstruct path
                const path: [number, number][] = [];
                let cur: [number, number] | null | undefined = [nx, ny];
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
function floodFill(
    sx: number, sy: number,
    isWalkable: (tx: number, ty: number) => boolean,
    maxTiles: number = 20000
): Set<string> {
    const seen = new Set<string>();
    const queue: [number, number][] = [[sx, sy]];
    seen.add(sx + ',' + sy);
    let head = 0;
    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length && seen.size < maxTiles) {
        const [cx, cy] = queue[head++];
        for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            const k = nx + ',' + ny;
            if (seen.has(k)) continue;
            if (!isWalkable(nx, ny)) continue;
            seen.add(k);
            queue.push([nx, ny]);
        }
    }
    return seen;
}

// ------------------------------------------------------------
// Color helpers
// ------------------------------------------------------------
function hexToRgb(hex: string): { r: number; g: number; b: number } {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
    const to = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + to(r) + to(g) + to(b);
}

// Lighten/darken a hex color by amount (-1..1)
function shade(hex: string, amount: number): string {
    const { r, g, b } = hexToRgb(hex);
    const t = amount < 0 ? 0 : 255;
    const p = Math.abs(amount);
    return rgbToHex(lerp(r, t, p), lerp(g, t, p), lerp(b, t, p));
}

function rgba(hex: string, alpha: number): string {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${alpha})`;
}

function mixColor(hexA: string, hexB: string, t: number): string {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex(lerp(a.r, b.r, t), lerp(a.g, b.g, t), lerp(a.b, b.b, t));
}

// ------------------------------------------------------------
// Object helpers
// ------------------------------------------------------------
function deepClone<T>(obj: T): T {
    return JSON.parse(JSON.stringify(obj));
}

function formatNumber(n: number): string {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 10000) return (n / 1000).toFixed(1) + 'K';
    return Math.floor(n).toString();
}

function formatTime(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
}

// Capitalize first letter
function cap(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
}

// ------------------------------------------------------------
// Simple event bus
// ------------------------------------------------------------
class EventBus {
    private handlers: Map<string, ((data?: any) => void)[]> = new Map();

    on(event: string, fn: (data?: any) => void): void {
        if (!this.handlers.has(event)) this.handlers.set(event, []);
        this.handlers.get(event)!.push(fn);
    }

    off(event: string, fn: (data?: any) => void): void {
        const list = this.handlers.get(event);
        if (!list) return;
        const i = list.indexOf(fn);
        if (i >= 0) list.splice(i, 1);
    }

    emit(event: string, data?: any): void {
        const list = this.handlers.get(event);
        if (!list) return;
        for (const fn of list.slice()) {
            try { fn(data); } catch (e) { console.error('EventBus error', event, e); }
        }
    }
}

const Bus = new EventBus();

// ------------------------------------------------------------
// Cooldown / timer helper
// ------------------------------------------------------------
class Cooldown {
    private remaining = 0;
    private duration = 0;

    start(duration: number): void {
        this.duration = duration;
        this.remaining = duration;
    }

    update(dt: number): void {
        if (this.remaining > 0) this.remaining -= dt;
    }

    get ready(): boolean {
        return this.remaining <= 0;
    }

    get fraction(): number {
        if (this.duration <= 0) return 1;
        return clamp(1 - this.remaining / this.duration, 0, 1);
    }

    get timeLeft(): number {
        return Math.max(0, this.remaining);
    }
}

// ------------------------------------------------------------
// Status effect container
// ------------------------------------------------------------
interface StatusEffect {
    id: string;
    name: string;
    icon: string;
    duration: number;
    remaining: number;
    tickRate: number;
    tickTimer: number;
    magnitude: number;
    stackable: boolean;
    color: string;
}

function makeStatus(id: string, name: string, icon: string, duration: number, magnitude: number, color: string, tickRate: number = 1): StatusEffect {
    return {
        id, name, icon, duration, remaining: duration,
        tickRate, tickTimer: 0, magnitude, stackable: false, color
    };
}

// ------------------------------------------------------------
// Weighted random table helper for loot
// ------------------------------------------------------------
function rollTable<T>(table: { item: T; weight: number }[]): T {
    let total = 0;
    for (const e of table) total += e.weight;
    let roll = Math.random() * total;
    for (const e of table) {
        roll -= e.weight;
        if (roll <= 0) return e.item;
    }
    return table[table.length - 1].item;
}

// ------------------------------------------------------------
// DOM helpers
// ------------------------------------------------------------
function el<T extends HTMLElement>(id: string): T {
    const e = document.getElementById(id);
    if (!e) throw new Error('Element not found: ' + id);
    return e as T;
}

function elOrNull<T extends HTMLElement>(id: string): T | null {
    return document.getElementById(id) as T | null;
}

function createEl(tag: string, className?: string, html?: string): HTMLElement {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (html !== undefined) e.innerHTML = html;
    return e;
}

// Escape HTML to prevent breaking markup with item names
function esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
