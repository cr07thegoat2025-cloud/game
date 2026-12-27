// ============================================================
// EMBERFALL DEPTHS — Save System
// localStorage persistence for the run, settings, and
// lifetime statistics.
// ============================================================

const SAVE_KEY = 'emberfall_save_v1';
const SETTINGS_KEY = 'emberfall_settings_v1';
const LIFETIME_KEY = 'emberfall_lifetime_v1';

interface LifetimeStats {
    runs: number;
    victories: number;
    bestFloor: number;
    bestLevel: number;
    totalKills: number;
    totalGold: number;
    totalPlayTime: number;
    deaths: number;
}

const SaveSystem = {
    hasSave(): boolean {
        try {
            return !!localStorage.getItem(SAVE_KEY);
        } catch (e) {
            return false;
        }
    },

    save(): void {
        if (!Player) return;
        try {
            const data = {
                version: 1,
                floor: Game.floor,
                endless: Game.endless,
                victory: Game.victory,
                bossDefeated: Game.bossDefeated,
                sunAmuletFound: Game.sunAmuletFound,
                playTime: Game.playTime,
                stats: Game.stats,
                player: {
                    x: Player.x, y: Player.y,
                    hp: Player.hp, mp: Player.mp, sp: Player.sp,
                    level: Player.level, xp: Player.xp, xpNext: Player.xpNext,
                    gold: Player.gold,
                    stats: Player.stats,
                    keys: Player.keys,
                    equipment: Player.equipment,
                    inventory: Player.inventory,
                    knownSpells: Player.knownSpells,
                    spellSlots: Player.spellSlots
                },
                quests: QuestSystem.serialize(),
                achievements: AchievementSystem.serialize(),
                settings: AudioSys.settings,
                savedAt: Date.now()
            };
            localStorage.setItem(SAVE_KEY, JSON.stringify(data));
        } catch (e) {
            console.warn('Save failed:', e);
        }
    },

    load(): boolean {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (!raw) return false;
            const data = JSON.parse(raw);
            if (data.version !== 1) return false;

            Game.floor = data.floor;
            Game.endless = data.endless;
            Game.victory = data.victory;
            Game.bossDefeated = data.bossDefeated;
            Game.sunAmuletFound = data.sunAmuletFound;
            Game.playTime = data.playTime;
            Game.stats = data.stats;
            Game.killsThisFloor = 0;

            // Generate the floor fresh, then restore player
            startFloor(Game.floor, true);

            const p = data.player;
            Player.x = p.x;
            Player.y = p.y;
            Player.hp = p.hp;
            Player.mp = p.mp;
            Player.sp = p.sp;
            Player.level = p.level;
            Player.xp = p.xp;
            Player.xpNext = p.xpNext;
            Player.gold = p.gold;
            Player.stats = p.stats;
            Player.keys = p.keys || 0;
            Player.equipment = p.equipment;
            Player.inventory = p.inventory;
            Player.knownSpells = p.knownSpells;
            Player.spellSlots = p.spellSlots;
            Player.recalcStats();
            Player.hp = Math.min(p.hp, Player.maxHp);
            Player.mp = Math.min(p.mp, Player.maxMp);

            QuestSystem.deserialize(data.quests);
            AchievementSystem.deserialize(data.achievements);
            if (data.settings) {
                AudioSys.settings = { ...AudioSys.settings, ...data.settings };
                applySettingsToUI();
            }

            Camera.x = Player.x - CANVAS_W / 2;
            Camera.y = Player.y - CANVAS_H / 2;
            return true;
        } catch (e) {
            console.warn('Load failed:', e);
            return false;
        }
    },

    clearSave(): void {
        try {
            localStorage.removeItem(SAVE_KEY);
        } catch (e) { /* ignore */ }
    },

    saveSettings(): void {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(AudioSys.settings));
        } catch (e) { /* ignore */ }
    },

    loadSettings(): void {
        try {
            const raw = localStorage.getItem(SETTINGS_KEY);
            if (raw) {
                const s = JSON.parse(raw);
                AudioSys.settings = { ...AudioSys.settings, ...s };
            }
        } catch (e) { /* ignore */ }
        applySettingsToUI();
    },

    getLifetime(): LifetimeStats {
        try {
            const raw = localStorage.getItem(LIFETIME_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) { /* ignore */ }
        return {
            runs: 0, victories: 0, bestFloor: 0, bestLevel: 0,
            totalKills: 0, totalGold: 0, totalPlayTime: 0, deaths: 0
        };
    },

    updateLifetime(victory: boolean): void {
        const lt = this.getLifetime();
        lt.runs++;
        if (victory) lt.victories++;
        lt.bestFloor = Math.max(lt.bestFloor, Game.floor);
        lt.bestLevel = Math.max(lt.bestLevel, Player ? Player.level : 0);
        lt.totalKills += Game.stats.totalKills;
        lt.totalGold += Game.stats.totalGold;
        lt.totalPlayTime += Game.playTime;
        lt.deaths += Game.stats.deaths;
        try {
            localStorage.setItem(LIFETIME_KEY, JSON.stringify(lt));
        } catch (e) { /* ignore */ }
    }
};

function applySettingsToUI(): void {
    const setBtn = (id: string, text: string) => {
        const b = elOrNull(id);
        if (b) b.textContent = text;
    };
    setBtn('btn-toggle-music', AudioSys.settings.music ? 'On' : 'Off');
    setBtn('btn-toggle-sfx', AudioSys.settings.sfx ? 'On' : 'Off');
    setBtn('btn-toggle-shake', AudioSys.settings.shake ? 'On' : 'Off');
    setBtn('btn-toggle-dmgnums', AudioSys.settings.dmgNumbers ? 'On' : 'Off');
    setBtn('btn-cycle-difficulty', AudioSys.settings.difficulty);
    AudioSys.setMusicEnabled(AudioSys.settings.music);
    AudioSys.setSfxEnabled(AudioSys.settings.sfx);
}
