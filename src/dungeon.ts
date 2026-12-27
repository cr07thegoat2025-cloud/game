// ============================================================
// EMBERFALL DEPTHS — Procedural Dungeon Generation
// Room-and-corridor generation with props, traps, doors,
// chests, shrines, and guaranteed connectivity.
// ============================================================

// Tile types
const TILE = {
    WALL: 0,
    FLOOR: 1,
    DOOR: 2,
    LOCKED_DOOR: 3,
    TRAP_SPIKE: 4,
    TRAP_DART: 5,
    STAIRS: 6,
    LAVA: 7,
    SECRET: 8,       // looks like wall, opens when attacked/walked into
    BRIDGE: 9
};

interface Room {
    x: number; y: number; w: number; h: number;
    cx: number; cy: number;
    type: string; // 'normal' | 'treasure' | 'boss' | 'shrine' | 'start' | 'merchant'
    visited: boolean;
}

interface Prop {
    kind: string; // 'chest' | 'barrel' | 'barrelExplosive' | 'torch' | 'pillar' | 'rubble' | 'statue' | 'shrine' | 'stairs' | 'merchant' | 'bed' | 'table' | 'bones'
    tx: number; ty: number;
    x: number; y: number;
    opened?: boolean;
    hp?: number;
    used?: boolean;
    locked?: boolean;
    loot?: ItemInstance[];
    merchantItems?: { item: ItemInstance; price: number; sold: boolean }[];
    greeting?: string;
}

interface DungeonData {
    floor: number;
    theme: FloorTheme;
    w: number; h: number;
    tiles: number[][];
    rooms: Room[];
    props: Prop[];
    playerStart: { tx: number; ty: number };
    stairsPos: { tx: number; ty: number } | null;
    bossRoom: Room | null;
    seed: number;
    explored: boolean[][];
    time: number;
}

const TILE_SIZE = 32;

function generateFloor(floorNum: number, seed?: number): DungeonData {
    const theme = FLOOR_THEMES[Math.min(floorNum - 1, FLOOR_THEMES.length - 1)];
    const rng = new RNG(seed !== undefined ? seed : ((Math.random() * 0xffffffff) >>> 0));
    const W = 64;
    const H = 48;

    // Initialize all walls
    const tiles: number[][] = [];
    for (let y = 0; y < H; y++) {
        const row: number[] = [];
        for (let x = 0; x < W; x++) row.push(TILE.WALL);
        tiles.push(row);
    }

    // ---- Place rooms ----
    const rooms: Room[] = [];
    const targetRooms = rng.int(theme.roomCount[0], theme.roomCount[1]);
    let attempts = 0;
    while (rooms.length < targetRooms && attempts < 300) {
        attempts++;
        const w = rng.int(4, 9);
        const h = rng.int(4, 8);
        const x = rng.int(2, W - w - 2);
        const y = rng.int(2, H - h - 2);
        // Check overlap with padding
        let overlaps = false;
        for (const r of rooms) {
            if (x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y) {
                overlaps = true;
                break;
            }
        }
        if (overlaps) continue;
        const room: Room = {
            x, y, w, h,
            cx: x + Math.floor(w / 2),
            cy: y + Math.floor(h / 2),
            type: 'normal',
            visited: false
        };
        rooms.push(room);
        // Carve room
        for (let ry = y; ry < y + h; ry++) {
            for (let rx = x; rx < x + w; rx++) {
                tiles[ry][rx] = TILE.FLOOR;
            }
        }
    }

    // ---- Connect rooms with corridors (chain + extra loops) ----
    const carveCorridor = (x1: number, y1: number, x2: number, y2: number) => {
        let x = x1;
        let y = y1;
        // Horizontal then vertical (or random order)
        const horizontalFirst = rng.chance(0.5);
        const carveH = () => {
            while (x !== x2) {
                tiles[y][x] = TILE.FLOOR;
                x += x < x2 ? 1 : -1;
            }
        };
        const carveV = () => {
            while (y !== y2) {
                tiles[y][x] = TILE.FLOOR;
                y += y < y2 ? 1 : -1;
            }
        };
        if (horizontalFirst) { carveH(); carveV(); } else { carveV(); carveH(); }
        tiles[y][x] = TILE.FLOOR;
    };

    // Connect each room to the previous (guarantees connectivity)
    for (let i = 1; i < rooms.length; i++) {
        carveCorridor(rooms[i - 1].cx, rooms[i - 1].cy, rooms[i].cx, rooms[i].cy);
    }
    // Extra loops for interesting layouts
    const extraLoops = rng.int(2, 4);
    for (let i = 0; i < extraLoops; i++) {
        const a = rng.pick(rooms);
        const b = rng.pick(rooms);
        if (a !== b) carveCorridor(a.cx, a.cy, b.cx, b.cy);
    }

    // ---- Assign room types ----
    // Start room = first room; boss room = farthest from start
    const startRoom = rooms[0];
    startRoom.type = 'start';
    let bossRoom: Room | null = null;
    if (theme.hasBoss && rooms.length > 2) {
        let bestDist = -1;
        for (const r of rooms) {
            if (r === startRoom) continue;
            const d = dist(r.cx, r.cy, startRoom.cx, startRoom.cy);
            if (d > bestDist) { bestDist = d; bossRoom = r; }
        }
        if (bossRoom) bossRoom.type = 'boss';
    }
    // Treasure room: a random non-start non-boss room
    const normalRooms = rooms.filter(r => r.type === 'normal');
    if (normalRooms.length > 0) {
        rng.pick(normalRooms).type = 'treasure';
    }
    // Shrine room
    if (rng.chance(theme.shrineChance) && normalRooms.length > 1) {
        const candidates = normalRooms.filter(r => r.type === 'normal');
        if (candidates.length > 0) rng.pick(candidates).type = 'shrine';
    }

    // ---- Place doors on room boundaries ----
    // Find floor tiles adjacent to walls at room edges and convert some to doors
    const doorCandidates: [number, number][] = [];
    for (const r of rooms) {
        for (let x = r.x; x < r.x + r.w; x++) {
            // Top and bottom edges
            if (tiles[r.y - 1] && tiles[r.y - 1][x] === TILE.WALL && tiles[r.y][x] === TILE.FLOOR && tiles[r.y - 2] && tiles[r.y - 2][x] === TILE.FLOOR) {
                doorCandidates.push([x, r.y - 1]);
            }
            if (tiles[r.y + r.h] && tiles[r.y + r.h][x] === TILE.WALL && tiles[r.y + r.h - 1][x] === TILE.FLOOR && tiles[r.y + r.h + 1] && tiles[r.y + r.h + 1][x] === TILE.FLOOR) {
                doorCandidates.push([x, r.y + r.h]);
            }
        }
        for (let y = r.y; y < r.y + r.h; y++) {
            if (tiles[y][r.x - 1] === TILE.WALL && tiles[y][r.x] === TILE.FLOOR && tiles[y][r.x - 2] === TILE.FLOOR) {
                doorCandidates.push([r.x - 1, y]);
            }
            if (tiles[y][r.x + r.w] === TILE.WALL && tiles[y][r.x + r.w - 1] === TILE.FLOOR && tiles[y][r.x + r.w + 2] === TILE.FLOOR) {
                doorCandidates.push([r.x + r.w, y]);
            }
        }
    }
    rng.shuffle(doorCandidates);
    const numDoors = Math.min(doorCandidates.length, rng.int(3, 6));
    const lockedDoorSet = new Set<string>();
    for (let i = 0; i < numDoors; i++) {
        const [dx, dy] = doorCandidates[i];
        const isLocked = i < theme.lockedDoors;
        tiles[dy][dx] = isLocked ? TILE.LOCKED_DOOR : TILE.DOOR;
        if (isLocked) lockedDoorSet.add(dx + ',' + dy);
    }

    // ---- Place props ----
    const props: Prop[] = [];
    const usedTiles = new Set<string>();
    const markUsed = (tx: number, ty: number) => usedTiles.add(tx + ',' + ty);
    const isFree = (tx: number, ty: number) => {
        if (tx < 1 || ty < 1 || tx >= W - 1 || ty >= H - 1) return false;
        if (tiles[ty][tx] !== TILE.FLOOR) return false;
        if (usedTiles.has(tx + ',' + ty)) return false;
        return true;
    };
    const randomFreeTileInRoom = (room: Room): [number, number] | null => {
        for (let tries = 0; tries < 30; tries++) {
            const tx = rng.int(room.x, room.x + room.w - 1);
            const ty = rng.int(room.y, room.y + room.h - 1);
            if (isFree(tx, ty)) return [tx, ty];
        }
        return null;
    };
    const randomFreeTileAnywhere = (): [number, number] | null => {
        for (let tries = 0; tries < 60; tries++) {
            const tx = rng.int(1, W - 2);
            const ty = rng.int(1, H - 2);
            if (isFree(tx, ty)) return [tx, ty];
        }
        return null;
    };

    // Stairs: farthest room from start (or boss room if boss floor — stairs appear after boss dies)
    let stairsPos: { tx: number; ty: number } | null = null;
    const stairsRoom = bossRoom || rooms[rooms.length - 1];
    if (stairsRoom) {
        const pos = randomFreeTileInRoom(stairsRoom);
        if (pos) {
            stairsPos = { tx: pos[0], ty: pos[1] };
            tiles[pos[1]][pos[0]] = TILE.STAIRS;
            markUsed(pos[0], pos[1]);
            props.push({ kind: 'stairs', tx: pos[0], ty: pos[1], x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2 });
        }
    }

    // Chests
    for (let i = 0; i < theme.chestCount; i++) {
        const room = rng.pick(rooms);
        const pos = randomFreeTileInRoom(room);
        if (!pos) continue;
        markUsed(pos[0], pos[1]);
        const isTreasure = room.type === 'treasure';
        const loot: ItemInstance[] = [];
        const nLoot = isTreasure ? rng.int(2, 3) : rng.int(1, 2);
        for (let j = 0; j < nLoot; j++) {
            loot.push(generateLoot(floorNum, 0, isTreasure && j === 0 ? Math.min(4, rollRarity(2, floorNum)) : undefined));
        }
        if (rng.chance(0.35)) loot.push(createItem('health_potion'));
        if (rng.chance(0.25)) loot.push(createItem('mana_potion'));
        if (rng.chance(0.3)) loot.push(createItem('brass_key'));
        props.push({
            kind: 'chest', tx: pos[0], ty: pos[1],
            x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2,
            opened: false, loot
        });
    }

    // Barrels
    for (let i = 0; i < theme.barrelCount; i++) {
        const pos = randomFreeTileAnywhere();
        if (!pos) continue;
        markUsed(pos[0], pos[1]);
        const explosive = rng.chance(0.3);
        props.push({
            kind: explosive ? 'barrelExplosive' : 'barrel', tx: pos[0], ty: pos[1],
            x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2,
            hp: 10
        });
    }

    // Torches (on walls adjacent to floor)
    let torchesPlaced = 0;
    for (let tries = 0; tries < 200 && torchesPlaced < theme.torchCount; tries++) {
        const tx = rng.int(1, W - 2);
        const ty = rng.int(1, H - 2);
        if (tiles[ty][tx] !== TILE.WALL) continue;
        // Must be adjacent to a floor tile
        let adjFloor = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (tiles[ty + dy] && tiles[ty + dy][tx + dx] === TILE.FLOOR) { adjFloor = true; break; }
        }
        if (!adjFloor) continue;
        if (props.some(p => p.kind === 'torch' && p.tx === tx && p.ty === ty)) continue;
        props.push({ kind: 'torch', tx, ty, x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 });
        torchesPlaced++;
    }

    // Pillars in larger rooms
    for (const room of rooms) {
        if (room.w >= 6 && room.h >= 5 && rng.chance(0.5)) {
            const pos = randomFreeTileInRoom(room);
            if (pos) {
                markUsed(pos[0], pos[1]);
                tiles[pos[1]][pos[0]] = TILE.WALL; // pillar blocks movement
                props.push({ kind: 'pillar', tx: pos[0], ty: pos[1], x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2 });
            }
        }
    }

    // Rubble & bones (decor)
    for (let i = 0; i < 14; i++) {
        const pos = randomFreeTileAnywhere();
        if (!pos) continue;
        props.push({
            kind: rng.chance(0.5) ? 'rubble' : 'bones', tx: pos[0], ty: pos[1],
            x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2
        });
    }

    // Statues in boss rooms
    if (bossRoom) {
        for (let i = 0; i < 2; i++) {
            const pos = randomFreeTileInRoom(bossRoom);
            if (pos) {
                markUsed(pos[0], pos[1]);
                props.push({ kind: 'statue', tx: pos[0], ty: pos[1], x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2 });
            }
        }
    }

    // Shrine
    if (rng.chance(theme.shrineChance)) {
        const shrineRoom = rooms.find(r => r.type === 'shrine') || rng.pick(rooms.filter(r => r !== startRoom));
        if (shrineRoom) {
            const pos = randomFreeTileInRoom(shrineRoom);
            if (pos) {
                markUsed(pos[0], pos[1]);
                props.push({ kind: 'shrine', tx: pos[0], ty: pos[1], x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2, used: false });
            }
        }
    }

    // Traps on floor tiles (not in start room)
    for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
            if (tiles[y][x] !== TILE.FLOOR) continue;
            if (usedTiles.has(x + ',' + y)) continue;
            const room = rooms.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
            if (room && room.type === 'start') continue;
            if (rng.chance(theme.trapChance)) {
                tiles[y][x] = rng.chance(0.6) ? TILE.TRAP_SPIKE : TILE.TRAP_DART;
            }
        }
    }

    // Lava pools on ember floors (decorative blocked tiles)
    if (floorNum >= 6 && floorNum <= 7) {
        for (let i = 0; i < 3; i++) {
            const pos = randomFreeTileAnywhere();
            if (!pos) continue;
            // Make a small 2x2 pool
            for (let dy = 0; dy < 2; dy++) {
                for (let dx = 0; dx < 2; dx++) {
                    const tx = pos[0] + dx, ty = pos[1] + dy;
                    if (tx > 0 && ty > 0 && tx < W - 1 && ty < H - 1 && tiles[ty][tx] === TILE.FLOOR && !usedTiles.has(tx + ',' + ty)) {
                        tiles[ty][tx] = TILE.LAVA;
                    }
                }
            }
        }
    }

    // Secret walls: a few wall tiles adjacent to floor become secret
    let secrets = 0;
    for (let tries = 0; tries < 100 && secrets < 2; tries++) {
        const tx = rng.int(2, W - 3);
        const ty = rng.int(2, H - 3);
        if (tiles[ty][tx] !== TILE.WALL) continue;
        // Adjacent to floor on one side, wall on the other (hides a pocket)
        let floorAdj = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (tiles[ty + dy][tx + dx] === TILE.FLOOR) floorAdj = true;
        }
        if (!floorAdj) continue;
        tiles[ty][tx] = TILE.SECRET;
        secrets++;
    }

    // Merchant
    if (rng.chance(theme.merchantChance)) {
        const mRoom = rng.pick(rooms.filter(r => r !== startRoom && r !== bossRoom));
        if (mRoom) {
            const pos = randomFreeTileInRoom(mRoom);
            if (pos) {
                markUsed(pos[0], pos[1]);
                const merchantItems: { item: ItemInstance; price: number; sold: boolean }[] = [];
                const nItems = rng.int(3, 4);
                for (let i = 0; i < nItems; i++) {
                    const item = generateLoot(floorNum, 1);
                    merchantItems.push({ item, price: item.price, sold: false });
                }
                // Always sell potions
                merchantItems.push({ item: createItem('health_potion'), price: 35, sold: false });
                merchantItems.push({ item: createItem('mana_potion'), price: 35, sold: false });
                props.push({
                    kind: 'merchant', tx: pos[0], ty: pos[1],
                    x: pos[0] * TILE_SIZE + TILE_SIZE / 2, y: pos[1] * TILE_SIZE + TILE_SIZE / 2,
                    merchantItems, greeting: randPick(MERCHANT_GREETINGS)
                });
            }
        }
    }

    // ---- Verify connectivity; if stairs unreachable, carve a direct corridor ----
    const walkable = (tx: number, ty: number) => {
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) return false;
        const t = tiles[ty][tx];
        return t === TILE.FLOOR || t === TILE.DOOR || t === TILE.LOCKED_DOOR || t === TILE.STAIRS || t === TILE.TRAP_SPIKE || t === TILE.TRAP_DART || t === TILE.BRIDGE;
    };
    if (stairsPos) {
        const reachable = floodFill(startRoom.cx, startRoom.cy, walkable);
        if (!reachable.has(stairsPos.tx + ',' + stairsPos.ty)) {
            carveCorridor(startRoom.cx, startRoom.cy, stairsPos.tx, stairsPos.ty);
        }
    }

    const explored: boolean[][] = [];
    for (let y = 0; y < H; y++) {
        explored.push(new Array(W).fill(false));
    }

    return {
        floor: floorNum,
        theme,
        w: W,
        h: H,
        tiles,
        rooms,
        props,
        playerStart: { tx: startRoom.cx, ty: startRoom.cy },
        stairsPos,
        bossRoom,
        seed: rng ? 0 : 0,
        explored,
        time: 0
    };
}

// ------------------------------------------------------------
// Dungeon queries
// ------------------------------------------------------------
function tileAt(d: DungeonData, tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= d.w || ty >= d.h) return TILE.WALL;
    return d.tiles[ty][tx];
}

function setTile(d: DungeonData, tx: number, ty: number, t: number): void {
    if (tx < 0 || ty < 0 || tx >= d.w || ty >= d.h) return;
    d.tiles[ty][tx] = t;
}

function isTileWalkable(d: DungeonData, tx: number, ty: number, forEnemy: boolean = false): boolean {
    const t = tileAt(d, tx, ty);
    switch (t) {
        case TILE.FLOOR:
        case TILE.STAIRS:
        case TILE.TRAP_SPIKE:
        case TILE.TRAP_DART:
        case TILE.BRIDGE:
            return true;
        case TILE.DOOR:
            return true; // doors open when approached
        case TILE.LOCKED_DOOR:
            return false;
        case TILE.LAVA:
            return false;
        case TILE.SECRET:
            return false;
        default:
            return false;
    }
}

function isTileBlockingSight(d: DungeonData, tx: number, ty: number): boolean {
    const t = tileAt(d, tx, ty);
    return t === TILE.WALL || t === TILE.SECRET || t === TILE.LOCKED_DOOR;
}

function worldToTile(x: number, y: number): { tx: number; ty: number } {
    return { tx: Math.floor(x / TILE_SIZE), ty: Math.floor(y / TILE_SIZE) };
}

function tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return { x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 };
}

function getRoomAt(d: DungeonData, tx: number, ty: number): Room | null {
    for (const r of d.rooms) {
        if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return r;
    }
    return null;
}

function getPropAt(d: DungeonData, tx: number, ty: number): Prop | null {
    for (const p of d.props) {
        if (p.tx === tx && p.ty === ty) return p;
    }
    return null;
}

// Find a random walkable tile at least minDist tiles from a point
function findSpawnTile(d: DungeonData, fromTx: number, fromTy: number, minDist: number): { tx: number; ty: number } | null {
    for (let tries = 0; tries < 200; tries++) {
        const tx = randInt(1, d.w - 2);
        const ty = randInt(1, d.h - 2);
        if (!isTileWalkable(d, tx, ty)) continue;
        if (dist(tx, ty, fromTx, fromTy) < minDist) continue;
        // Not inside a prop
        if (getPropAt(d, tx, ty)) continue;
        return { tx, ty };
    }
    return null;
}

// Count enemies per floor based on theme
function enemyCountForFloor(floorNum: number, theme: FloorTheme): number {
    return Math.round(8 + floorNum * 2.2 + rand(0, 4));
}

// Pick an enemy type from the theme pool
function pickEnemyType(theme: FloorTheme): string {
    const entries = theme.enemyPool.map((id, i) => ({ item: id, weight: theme.enemyWeights[i] || 10 }));
    return randWeighted(entries);
}
