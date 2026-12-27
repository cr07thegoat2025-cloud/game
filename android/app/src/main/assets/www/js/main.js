// ============================================================
// EMBERFALL DEPTHS — Main Game Loop & Orchestration
// Input handling, floor management, interaction system,
// game state machine, and the requestAnimationFrame loop.
// ============================================================
// ------------------------------------------------------------
// Floor management
// ------------------------------------------------------------
function startFloor(floorNum, keepPlayer = false) {
    Game.floor = floorNum;
    Game.killsThisFloor = 0;
    Game.bossDefeated = false;
    Dungeon = generateFloor(floorNum);
    Entities = [];
    Projectiles = [];
    Particles = [];
    FloatTexts = [];
    PoisonZones.length = 0;
    const theme = Dungeon.theme;
    // Place player
    const startWorld = tileToWorld(Dungeon.playerStart.tx, Dungeon.playerStart.ty);
    if (!keepPlayer || !Player) {
        Player = new PlayerEntity(startWorld.x, startWorld.y);
    }
    else {
        Player.x = startWorld.x;
        Player.y = startWorld.y;
        Player.dead = false;
        Player.hp = Math.max(Player.hp, Player.maxHp * 0.3); // small mercy heal
    }
    Entities.push(Player);
    Camera.x = Player.x - CANVAS_W / 2;
    Camera.y = Player.y - CANVAS_H / 2;
    // Spawn enemies
    const count = enemyCountForFloor(floorNum, theme);
    for (let i = 0; i < count; i++) {
        const typeId = pickEnemyType(theme);
        const pos = findSpawnTile(Dungeon, Dungeon.playerStart.tx, Dungeon.playerStart.ty, 7);
        if (!pos)
            continue;
        const w = tileToWorld(pos.tx, pos.ty);
        Entities.push(new EnemyEntity(typeId, w.x, w.y, floorNum));
    }
    // Spawn boss
    if (theme.hasBoss && theme.bossId && Dungeon.bossRoom) {
        const w = tileToWorld(Dungeon.bossRoom.cx, Dungeon.bossRoom.cy);
        const boss = new EnemyEntity(theme.bossId, w.x, w.y, floorNum);
        Entities.push(boss);
        // Boss guards
        for (let i = 0; i < 3; i++) {
            const pos = findSpawnTile(Dungeon, Dungeon.bossRoom.cx, Dungeon.bossRoom.cy, 2);
            if (pos) {
                const gw = tileToWorld(pos.tx, pos.ty);
                Entities.push(new EnemyEntity(pickEnemyType(theme), gw.x, gw.y, floorNum));
            }
        }
    }
    // Floor intro
    UI.toast('Floor ' + floorNum + ': ' + theme.name, 'info');
    UI.log(theme.desc, 'info');
    if (FLOOR_ENTER_TEXT[floorNum]) {
        UI.log(FLOOR_ENTER_TEXT[floorNum], '');
    }
    if (theme.hasBoss) {
        UI.log('⚠️ A terrible presence lurks on this floor...', 'bad');
    }
    // Objective
    const obj = elOrNull('hud-objective');
    if (obj) {
        obj.textContent = theme.hasBoss ? 'Slay the boss to open the way down' : 'Find the stairs down ▼';
    }
    QuestSystem.progress('floor', 0); // refresh tracker
    if (floorNum === 3)
        QuestSystem.addQuest('delver');
    if (floorNum === 6)
        QuestSystem.addQuest('deep_delver');
    if (floorNum === 9)
        QuestSystem.addQuest('abyss_walker');
    if (floorNum === 5)
        AchievementSystem.unlock('floor5');
    if (floorNum === 10)
        AchievementSystem.unlock('floor10');
    UI.updateHUD();
    updateMusicIntensity();
}
function descendFloor() {
    if (!Dungeon || !Player)
        return;
    // Boss floor check
    if (Dungeon.theme.hasBoss && !Game.bossDefeated) {
        UI.toast('The way is sealed. Slay the boss first!', 'bad');
        AudioSys.play('locked');
        return;
    }
    AudioSys.play('stairs');
    Game.stats.floorsCleared++;
    // Pacifist achievement
    if (Game.killsThisFloor === 0)
        AchievementSystem.unlock('pacifist_floor');
    // Speedrun check
    if (Game.floor === 10 && Game.playTime < 1200)
        AchievementSystem.unlock('speedrun');
    const nextFloor = Game.floor + 1;
    if (nextFloor > 10 && !Game.endless) {
        // Should have triggered victory already
        return;
    }
    fadeTransition(() => {
        startFloor(nextFloor, true);
        SaveSystem.save();
    });
}
function fadeTransition(midFn) {
    const fade = elOrNull('fade');
    if (!fade) {
        midFn();
        return;
    }
    fade.classList.add('active');
    setTimeout(() => {
        midFn();
        setTimeout(() => fade.classList.remove('active'), 100);
    }, 450);
}
// ------------------------------------------------------------
// Interaction system (E key)
// ------------------------------------------------------------
let currentInteract = null;
function updateInteract() {
    if (!Player || !Dungeon || Player.dead) {
        UI.setInteractPrompt(null);
        currentInteract = null;
        return;
    }
    currentInteract = null;
    const range = 46;
    // Check props
    for (const p of Dungeon.props) {
        const d = dist(Player.x, Player.y, p.x, p.y);
        if (d > range)
            continue;
        switch (p.kind) {
            case 'chest':
                if (!p.opened)
                    currentInteract = { kind: 'chest', prop: p, text: 'Open chest' };
                break;
            case 'shrine':
                if (!p.used)
                    currentInteract = { kind: 'shrine', prop: p, text: 'Pray at shrine' };
                break;
            case 'merchant':
                currentInteract = { kind: 'merchant', prop: p, text: 'Trade with merchant' };
                break;
            case 'stairs':
                if (Dungeon.theme.hasBoss && !Game.bossDefeated) {
                    currentInteract = { kind: 'stairsLocked', prop: p, text: 'Sealed — slay the boss' };
                }
                else {
                    currentInteract = { kind: 'stairs', prop: p, text: 'Descend to floor ' + (Game.floor + 1) };
                }
                break;
            case 'barrel':
            case 'barrelExplosive':
                currentInteract = { kind: 'barrel', prop: p, text: p.kind === 'barrelExplosive' ? '⚠️ Explosive barrel — attack to detonate' : 'Smash barrel' };
                break;
        }
        if (currentInteract)
            break;
    }
    // Locked doors
    if (!currentInteract && Dungeon) {
        const tx = Player.tileX, ty = Player.tileY;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const t = tileAt(Dungeon, tx + dx, ty + dy);
            if (t === TILE.LOCKED_DOOR) {
                currentInteract = { kind: 'lockedDoor', text: Player.keys > 0 ? 'Unlock door (' + Player.keys + ' keys)' : 'Locked — find a key 🗝️' };
                break;
            }
        }
    }
    UI.setInteractPrompt(currentInteract ? currentInteract.text : null);
}
function handleInteractKey() {
    if (!currentInteract || !Player || !Dungeon)
        return;
    const { kind, prop } = currentInteract;
    switch (kind) {
        case 'chest': {
            if (!prop || prop.opened)
                return;
            prop.opened = true;
            AudioSys.play('chest');
            Game.stats.chestsOpened++;
            QuestSystem.progress('chest', 1);
            spawnParticles(prop.x, prop.y, 'sparkle', 16);
            if (prop.loot) {
                for (const item of prop.loot) {
                    dropItemAt(prop.x + rand(-14, 14), prop.y + rand(-10, 10), item);
                }
            }
            UI.toast('Chest opened!', 'good');
            break;
        }
        case 'shrine': {
            if (!prop || prop.used)
                return;
            prop.used = true;
            AudioSys.play('shrine');
            Player.heal(Player.maxHp * 0.6);
            Player.mp = Player.maxMp;
            Player.sp = Player.maxSp;
            spawnParticles(prop.x, prop.y, 'heal', 30);
            UI.healFlash();
            UI.toast(randPick(SHRINE_TEXTS), 'good');
            UI.updateHUD();
            break;
        }
        case 'merchant': {
            if (!prop)
                return;
            Game.state = 'shop';
            UI.renderShop(prop);
            UI.showScreen('screen-shop');
            AudioSys.play('uiClick');
            break;
        }
        case 'stairs': {
            descendFloor();
            break;
        }
        case 'stairsLocked': {
            UI.toast('Sealed by dark magic. Slay the boss!', 'bad');
            AudioSys.play('locked');
            break;
        }
        case 'lockedDoor': {
            if (Player.keys <= 0) {
                UI.toast('You need a brass key.', 'bad');
                AudioSys.play('locked');
                return;
            }
            Player.keys--;
            AudioSys.play('door');
            // Find and open the adjacent locked door
            const tx = Player.tileX, ty = Player.tileY;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                if (tileAt(Dungeon, tx + dx, ty + dy) === TILE.LOCKED_DOOR) {
                    setTile(Dungeon, tx + dx, ty + dy, TILE.DOOR);
                    spawnParticles((tx + dx) * TILE_SIZE + 16, (ty + dy) * TILE_SIZE + 16, 'sparkle', 10);
                    break;
                }
            }
            UI.updateHUD();
            break;
        }
        case 'barrel': {
            if (!prop)
                return;
            // Attack the barrel
            meleeArcAttack(Player, 70, 2.5, Player.meleeDamage, 0);
            break;
        }
    }
}
// ------------------------------------------------------------
// Input handling
// ------------------------------------------------------------
function initInput() {
    const canvasEl = elOrNull('game-canvas');
    if (!canvasEl)
        return;
    window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        Input.keys[key] = true;
        // Prevent default for game keys
        if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(key)) {
            e.preventDefault();
        }
        AudioSys.init();
        AudioSys.resume();
        if (Game.state === 'playing') {
            if (key === ' ') {
                Player?.tryDodge();
            }
            if (key === 'shift') {
                Player?.tryDodge();
            }
            if (key === 'e') {
                handleInteractKey();
            }
            if (key === 'q') {
                Player?.drinkPotion('hp');
            }
            if (key === 'r') {
                Player?.drinkPotion('mp');
            }
            if (key === 'f') {
                Player?.drinkPotion('sp');
            }
            if (key === '1') {
                Player?.tryCast(0);
            }
            if (key === '2') {
                Player?.tryCast(1);
            }
            if (key === '3') {
                Player?.tryCast(2);
            }
            if (key === '4') {
                Player?.tryCast(3);
            }
            if (key === 'i') {
                toggleInventory();
            }
            if (key === 'c') {
                toggleCharacter();
            }
            if (key === 'p' || key === 'escape') {
                togglePause();
            }
            if (key === 'm') {
                const muted = AudioSys.toggleMute();
                UI.toast(muted ? 'Audio muted' : 'Audio on', 'info');
            }
        }
        else if (Game.state === 'inventory') {
            if (key === 'i' || key === 'escape')
                toggleInventory();
        }
        else if (Game.state === 'character') {
            if (key === 'c' || key === 'escape')
                toggleCharacter();
        }
        else if (Game.state === 'paused') {
            if (key === 'p' || key === 'escape')
                togglePause();
        }
        else if (Game.state === 'shop') {
            if (key === 'e' || key === 'escape')
                closeShop();
        }
    });
    window.addEventListener('keyup', (e) => {
        Input.keys[e.key.toLowerCase()] = false;
    });
    // Mouse
    canvasEl.addEventListener('mousemove', (e) => {
        Input.mouseX = e.clientX;
        Input.mouseY = e.clientY;
    });
    canvasEl.addEventListener('mousedown', (e) => {
        AudioSys.init();
        AudioSys.resume();
        if (e.button === 0)
            Input.mouseDown = true;
        if (e.button === 2)
            Input.mouseRightDown = true;
    });
    window.addEventListener('mouseup', (e) => {
        if (e.button === 0)
            Input.mouseDown = false;
        if (e.button === 2)
            Input.mouseRightDown = false;
    });
    canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
    // Touch aim: touch on canvas aims & attacks
    canvasEl.addEventListener('touchstart', (e) => {
        AudioSys.init();
        AudioSys.resume();
        const t = e.changedTouches[0];
        Input.mouseX = t.clientX;
        Input.mouseY = t.clientY;
        // Aim toward touch point
        if (Player) {
            const world = screenToWorld(t.clientX, t.clientY);
            Player.facing = angleTo(Player.x, Player.y, world.x, world.y);
        }
    }, { passive: true });
    canvasEl.addEventListener('touchmove', (e) => {
        const t = e.changedTouches[0];
        Input.mouseX = t.clientX;
        Input.mouseY = t.clientY;
        if (Player) {
            const world = screenToWorld(t.clientX, t.clientY);
            Player.facing = angleTo(Player.x, Player.y, world.x, world.y);
        }
    }, { passive: true });
    // Resize canvas to fit window while keeping aspect
    const resize = () => {
        const scale = Math.min(window.innerWidth / CANVAS_W, window.innerHeight / CANVAS_H);
        canvasEl.style.width = (CANVAS_W * scale) + 'px';
        canvasEl.style.height = (CANVAS_H * scale) + 'px';
    };
    window.addEventListener('resize', resize);
    resize();
    initTouchControls();
}
// ------------------------------------------------------------
// Screen toggles
// ------------------------------------------------------------
function toggleInventory() {
    if (Game.state === 'playing') {
        Game.state = 'inventory';
        UI.selectedItemUid = -1;
        UI.renderInventory();
        UI.showScreen('screen-inventory');
        AudioSys.play('uiClick');
    }
    else if (Game.state === 'inventory') {
        Game.state = 'playing';
        UI.hideScreen('screen-inventory');
        AudioSys.play('uiClick');
    }
}
function toggleCharacter() {
    if (Game.state === 'playing') {
        Game.state = 'character';
        UI.renderCharacter();
        UI.showScreen('screen-character');
        AudioSys.play('uiClick');
    }
    else if (Game.state === 'character') {
        Game.state = 'playing';
        UI.hideScreen('screen-character');
        AudioSys.play('uiClick');
    }
}
function togglePause() {
    if (Game.state === 'playing') {
        Game.state = 'paused';
        UI.showScreen('screen-pause');
        SaveSystem.save();
        AudioSys.play('uiClick');
    }
    else if (Game.state === 'paused') {
        Game.state = 'playing';
        UI.hideScreen('screen-pause');
        AudioSys.play('uiClick');
    }
}
function closeShop() {
    if (Game.state !== 'shop')
        return;
    Game.state = 'playing';
    UI.hideScreen('screen-shop');
    AudioSys.play('uiClick');
}
// ------------------------------------------------------------
// Menu wiring
// ------------------------------------------------------------
function initMenu() {
    const on = (id, fn) => {
        const b = elOrNull(id);
        if (b)
            b.addEventListener('click', () => { AudioSys.init(); AudioSys.resume(); fn(); });
    };
    on('btn-new-game', () => {
        AudioSys.play('uiClick');
        newGame();
    });
    on('btn-continue', () => {
        AudioSys.play('uiClick');
        continueGame();
    });
    on('btn-howto', () => {
        UI.hideScreen('screen-menu');
        UI.showScreen('screen-help');
    });
    on('btn-help-back', () => {
        UI.hideScreen('screen-help');
        if (Game.state === 'playing' || Game.state === 'paused') {
            // back to pause if paused
            if (Game.state === 'paused')
                UI.showScreen('screen-pause');
        }
        else {
            UI.showScreen('screen-menu');
        }
    });
    on('btn-achievements', () => {
        UI.renderAchievements();
        UI.hideScreen('screen-menu');
        UI.showScreen('screen-achievements');
    });
    on('btn-achievements-back', () => {
        UI.hideScreen('screen-achievements');
        UI.showScreen('screen-menu');
    });
    on('btn-settings', () => {
        UI.hideScreen('screen-menu');
        UI.showScreen('screen-settings');
    });
    on('btn-settings-back', () => {
        UI.hideScreen('screen-settings');
        UI.showScreen('screen-menu');
    });
    // Settings toggles
    on('btn-toggle-music', () => {
        AudioSys.settings.music = !AudioSys.settings.music;
        AudioSys.setMusicEnabled(AudioSys.settings.music);
        applySettingsToUI();
        SaveSystem.saveSettings();
    });
    on('btn-toggle-sfx', () => {
        AudioSys.settings.sfx = !AudioSys.settings.sfx;
        AudioSys.setSfxEnabled(AudioSys.settings.sfx);
        applySettingsToUI();
        SaveSystem.saveSettings();
    });
    on('btn-toggle-shake', () => {
        AudioSys.settings.shake = !AudioSys.settings.shake;
        applySettingsToUI();
        SaveSystem.saveSettings();
    });
    on('btn-toggle-dmgnums', () => {
        AudioSys.settings.dmgNumbers = !AudioSys.settings.dmgNumbers;
        applySettingsToUI();
        SaveSystem.saveSettings();
    });
    on('btn-cycle-difficulty', () => {
        const order = ['Easy', 'Normal', 'Hard', 'Nightmare'];
        const idx = order.indexOf(AudioSys.settings.difficulty);
        AudioSys.settings.difficulty = order[(idx + 1) % order.length];
        applySettingsToUI();
        SaveSystem.saveSettings();
        UI.toast('Difficulty: ' + AudioSys.settings.difficulty, 'info');
    });
    // Inventory buttons
    on('btn-inv-close', () => toggleInventory());
    on('btn-inv-sort', () => {
        if (!Player)
            return;
        Player.inventory.sort((a, b) => {
            if (a.type !== b.type)
                return a.type.localeCompare(b.type);
            return b.rarity - a.rarity;
        });
        UI.renderInventory();
    });
    on('btn-char-close', () => toggleCharacter());
    // Pause buttons
    on('btn-resume', () => togglePause());
    on('btn-pause-inventory', () => {
        UI.hideScreen('screen-pause');
        Game.state = 'playing';
        toggleInventory();
    });
    on('btn-pause-character', () => {
        UI.hideScreen('screen-pause');
        Game.state = 'playing';
        toggleCharacter();
    });
    on('btn-pause-save', () => {
        SaveSystem.save();
        UI.toast('Game saved!', 'good');
        AudioSys.play('quest');
    });
    on('btn-pause-help', () => {
        UI.hideScreen('screen-pause');
        UI.showScreen('screen-help');
    });
    on('btn-quit-menu', () => {
        SaveSystem.save();
        SaveSystem.updateLifetime(false);
        toMenu();
    });
    // Shop
    on('btn-shop-close', () => closeShop());
    // Game over
    on('btn-retry', () => {
        SaveSystem.updateLifetime(false);
        newGame();
    });
    on('btn-gameover-menu', () => {
        SaveSystem.updateLifetime(false);
        toMenu();
    });
    // Victory
    on('btn-endless', () => {
        Game.endless = true;
        Game.state = 'playing';
        UI.hideAllScreens();
        elOrNull('hud')?.classList.add('active');
        if (Input.touchMode)
            elOrNull('touch-ui')?.classList.add('active');
        descendFloor();
    });
    on('btn-victory-menu', () => {
        SaveSystem.updateLifetime(true);
        toMenu();
    });
    // HUD slot clicks
    const slotHp = elOrNull('slot-potion-hp');
    if (slotHp)
        slotHp.addEventListener('click', () => Player?.drinkPotion('hp'));
    const slotMp = elOrNull('slot-potion-mp');
    if (slotMp)
        slotMp.addEventListener('click', () => Player?.drinkPotion('mp'));
    const slotSp = elOrNull('slot-potion-sp');
    if (slotSp)
        slotSp.addEventListener('click', () => Player?.drinkPotion('sp'));
    for (let i = 0; i < 4; i++) {
        const s = elOrNull('slot-spell-' + i);
        if (s)
            s.addEventListener('click', () => Player?.tryCast(i));
    }
    // Update continue button state
    const contBtn = elOrNull('btn-continue');
    if (contBtn) {
        contBtn.disabled = !SaveSystem.hasSave();
        if (!SaveSystem.hasSave())
            contBtn.textContent = '📜 Continue (no save)';
    }
}
function toMenu() {
    Game.state = 'menu';
    UI.hideAllScreens();
    elOrNull('hud')?.classList.remove('active');
    elOrNull('touch-ui')?.classList.remove('active');
    UI.showScreen('screen-menu');
    const contBtn = elOrNull('btn-continue');
    if (contBtn) {
        contBtn.disabled = !SaveSystem.hasSave();
        if (!SaveSystem.hasSave())
            contBtn.textContent = '📜 Continue (no save)';
        else
            contBtn.textContent = '📜 Continue';
    }
}
function newGame() {
    SaveSystem.clearSave();
    Game.state = 'playing';
    Game.time = 0;
    Game.playTime = 0;
    Game.endless = false;
    Game.victory = false;
    Game.stats = {
        totalKills: 0, totalGold: 0, chestsOpened: 0, potionsUsed: 0,
        spellsCast: 0, barrelsBlown: 0, merchantsBought: 0, dodges: 0, deaths: 0, floorsCleared: 0
    };
    QuestSystem.init();
    AchievementSystem.unlock('first_steps');
    startFloor(1, false);
    UI.hideAllScreens();
    elOrNull('hud')?.classList.add('active');
    if (Input.touchMode)
        elOrNull('touch-ui')?.classList.add('active');
    UI.toast('Descend, ember-bearer. The deep awaits.', 'info');
    SaveSystem.save();
}
function continueGame() {
    if (!SaveSystem.hasSave()) {
        UI.toast('No save found!', 'bad');
        return;
    }
    if (SaveSystem.load()) {
        Game.state = 'playing';
        UI.hideAllScreens();
        elOrNull('hud')?.classList.add('active');
        if (Input.touchMode)
            elOrNull('touch-ui')?.classList.add('active');
        UI.toast('Welcome back, ember-bearer.', 'good');
    }
    else {
        UI.toast('Save corrupted. Starting fresh.', 'bad');
        newGame();
    }
}
// ------------------------------------------------------------
// Main loop
// ------------------------------------------------------------
let lastTime = 0;
let hudTimer = 0;
let saveTimer = 0;
let musicCheckTimer = 0;
function gameLoop(timestamp) {
    requestAnimationFrame(gameLoop);
    const rawDt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0.016);
    lastTime = timestamp;
    // Hit-stop (brief freeze on crits/boss kills)
    if (Game.hitStop > 0) {
        Game.hitStop -= rawDt;
        return;
    }
    const dt = rawDt * Game.slowmo;
    Game.time += dt;
    if (Game.state === 'playing' && Player && Dungeon) {
        Game.playTime += dt;
        // Update player
        Player.update(dt);
        // Update entities
        for (const e of Entities) {
            if (e === Player)
                continue;
            e.update(dt);
        }
        // Remove dead
        Entities = Entities.filter(e => !e.dead);
        // Update projectiles
        for (const p of Projectiles)
            p.update(dt);
        Projectiles = Projectiles.filter(p => !p.dead);
        // Effects
        updateParticles(dt);
        updateFloatTexts(dt);
        updatePoisonZones(dt);
        updateAmbient(dt, Dungeon.theme);
        // Camera
        updateCamera(dt);
        // Interaction
        updateInteract();
        // Boss bar
        UI.updateBossBar();
        // HUD refresh (throttled)
        hudTimer -= dt;
        if (hudTimer <= 0) {
            hudTimer = 0.1;
            UI.updateHUD();
        }
        // Music intensity
        musicCheckTimer -= dt;
        if (musicCheckTimer <= 0) {
            musicCheckTimer = 0.5;
            updateMusicIntensity();
        }
        // Autosave
        saveTimer -= dt;
        if (saveTimer <= 0) {
            saveTimer = 30;
            SaveSystem.save();
        }
        // Render
        render();
        drawMinimap();
    }
    else if (Game.state === 'menu') {
        // Menu background: slow pan over a generated dungeon
        if (!Dungeon) {
            Dungeon = generateFloor(1);
            // Place a decorative player
            const w = tileToWorld(Dungeon.playerStart.tx, Dungeon.playerStart.ty);
            Player = new PlayerEntity(w.x, w.y);
            Entities = [Player];
            Camera.x = Player.x - CANVAS_W / 2;
            Camera.y = Player.y - CANVAS_H / 2;
        }
        Game.time += dt * 0.5;
        Camera.x += Math.sin(Game.time * 0.1) * 20 * dt;
        Camera.y += Math.cos(Game.time * 0.13) * 15 * dt;
        updateParticles(dt);
        updateAmbient(dt, Dungeon.theme);
        render();
    }
    else {
        // Paused / menus: still render the scene behind
        if (Dungeon && Player) {
            render();
            drawMinimap();
        }
    }
}
// ------------------------------------------------------------
// Boot
// ------------------------------------------------------------
function boot() {
    initRenderer();
    SaveSystem.loadSettings();
    initInput();
    initMenu();
    QuestSystem.init();
    // Hide splash, show menu
    setTimeout(() => {
        const splash = elOrNull('splash');
        if (splash)
            splash.classList.add('hidden');
        UI.showScreen('screen-menu');
    }, 600);
    requestAnimationFrame(gameLoop);
}
document.addEventListener('DOMContentLoaded', boot);
