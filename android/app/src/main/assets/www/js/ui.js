// ============================================================
// EMBERFALL DEPTHS — User Interface
// HUD, inventory, character screen, shop, toasts, tooltips,
// level-up choices, and touch controls.
// ============================================================
const UI = {
    selectedItemUid: -1,
    toastCount: 0,
    // --------------------------------------------------------
    // Screen management
    // --------------------------------------------------------
    showScreen(id) {
        const s = elOrNull(id);
        if (s)
            s.classList.add('active');
    },
    hideScreen(id) {
        const s = elOrNull(id);
        if (s)
            s.classList.remove('active');
    },
    hideAllScreens() {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    },
    // --------------------------------------------------------
    // Toasts & messages
    // --------------------------------------------------------
    toast(text, kind = 'info') {
        const container = elOrNull('toasts');
        if (!container)
            return;
        const t = createEl('div', 'toast ' + kind, esc(text));
        container.appendChild(t);
        this.toastCount++;
        setTimeout(() => {
            t.remove();
            this.toastCount--;
        }, 4000);
        // Keep max 4 toasts
        while (container.children.length > 4) {
            container.firstChild?.remove();
        }
    },
    log(text, kind = '') {
        const log = elOrNull('message-log');
        if (!log)
            return;
        const line = createEl('div', 'log-line ' + kind, esc(text));
        log.appendChild(line);
        while (log.children.length > 7) {
            log.firstChild?.remove();
        }
        setTimeout(() => {
            if (line.parentNode)
                line.remove();
        }, 6000);
    },
    // --------------------------------------------------------
    // HUD
    // --------------------------------------------------------
    updateHUD() {
        if (!Player)
            return;
        // HP
        const hpPct = clamp(Player.hp / Player.maxHp * 100, 0, 100);
        const hpFill = elOrNull('hp-fill');
        if (hpFill) {
            hpFill.style.width = hpPct + '%';
            hpFill.classList.toggle('low', hpPct < 25);
        }
        const hpText = elOrNull('hp-text');
        if (hpText)
            hpText.textContent = Math.ceil(Player.hp) + ' / ' + Player.maxHp;
        // MP
        const mpPct = clamp(Player.mp / Player.maxMp * 100, 0, 100);
        const mpFill = elOrNull('mp-fill');
        if (mpFill)
            mpFill.style.width = mpPct + '%';
        const mpText = elOrNull('mp-text');
        if (mpText)
            mpText.textContent = Math.floor(Player.mp) + ' / ' + Player.maxMp;
        // SP
        const spPct = clamp(Player.sp / Player.maxSp * 100, 0, 100);
        const spFill = elOrNull('sp-fill');
        if (spFill)
            spFill.style.width = spPct + '%';
        const spText = elOrNull('sp-text');
        if (spText)
            spText.textContent = String(Math.floor(Player.sp));
        // XP
        const xpPct = clamp(Player.xp / Player.xpNext * 100, 0, 100);
        const xpFill = elOrNull('xp-fill');
        if (xpFill)
            xpFill.style.width = xpPct + '%';
        // Stats
        const lvl = elOrNull('hud-level');
        if (lvl)
            lvl.textContent = 'Lv ' + Player.level;
        const gold = elOrNull('hud-gold');
        if (gold)
            gold.textContent = formatNumber(Player.gold);
        const kills = elOrNull('hud-kills');
        if (kills)
            kills.textContent = formatNumber(Game.stats.totalKills);
        // Floor
        if (Dungeon) {
            const floorEl = elOrNull('hud-floor');
            if (floorEl)
                floorEl.textContent = 'Floor ' + Game.floor + ' — ' + Dungeon.theme.name;
        }
        // Potions
        const setCount = (id, templateId) => {
            const e = elOrNull(id);
            if (e)
                e.textContent = String(Player.countItem(templateId));
        };
        setCount('count-potion-hp', 'health_potion');
        setCount('count-potion-mp', 'mana_potion');
        setCount('count-potion-sp', 'stamina_potion');
        // Spell slots
        for (let i = 0; i < 4; i++) {
            const slot = elOrNull('slot-spell-' + i);
            if (!slot)
                continue;
            const spellId = Player.spellSlots[i];
            const iconEl = slot.querySelector('.slot-icon');
            const cdEl = slot.querySelector('.slot-cd');
            if (!spellId || !SPELLS[spellId]) {
                slot.classList.add('empty');
                if (iconEl)
                    iconEl.textContent = '·';
                if (cdEl)
                    cdEl.style.display = 'none';
                continue;
            }
            slot.classList.remove('empty');
            const spell = SPELLS[spellId];
            if (iconEl)
                iconEl.textContent = spell.icon;
            slot.title = spell.name + ' (' + spell.manaCost + ' mana) — ' + spell.desc;
            const cd = Player.spellCooldowns[spellId] || 0;
            if (cd > 0 && cdEl) {
                cdEl.style.display = 'flex';
                cdEl.textContent = cd.toFixed(1);
            }
            else if (cdEl) {
                cdEl.style.display = 'none';
            }
            slot.classList.toggle('no-mana', Player.mp < spell.manaCost);
        }
        // Buffs
        const buffs = elOrNull('hud-buffs');
        if (buffs) {
            buffs.innerHTML = '';
            for (const s of Player.statuses) {
                const b = createEl('div', 'buff-icon', s.icon);
                b.title = s.name + ' (' + Math.ceil(s.remaining) + 's)';
                const timer = createEl('span', 'buff-timer', String(Math.ceil(s.remaining)));
                b.appendChild(timer);
                buffs.appendChild(b);
            }
            if (Player.shieldHp > 0) {
                const b = createEl('div', 'buff-icon', '🛡️');
                b.title = 'Arcane Shield (' + Math.ceil(Player.shieldHp) + ')';
                buffs.appendChild(b);
            }
        }
        // Quest tracker
        QuestSystem.updateTracker();
    },
    showBossBar(show, name) {
        const c = elOrNull('boss-bar-container');
        if (!c)
            return;
        c.classList.toggle('active', show);
        if (name) {
            const n = elOrNull('boss-name');
            if (n)
                n.textContent = name;
        }
    },
    updateBossBar() {
        if (!Player)
            return;
        // Find active boss
        for (const e of Entities) {
            if (e.isEnemy && e.def.boss && !e.dead && e.hasAggro) {
                this.showBossBar(true, e.def.name);
                const fill = elOrNull('boss-fill');
                if (fill)
                    fill.style.width = clamp(e.hp / e.maxHp * 100, 0, 100) + '%';
                return;
            }
        }
        this.showBossBar(false);
    },
    damageFlash() {
        const v = elOrNull('damage-vignette');
        if (!v)
            return;
        v.style.opacity = '1';
        setTimeout(() => { v.style.opacity = '0'; }, 120);
    },
    healFlash() {
        const v = elOrNull('heal-vignette');
        if (!v)
            return;
        v.style.opacity = '1';
        setTimeout(() => { v.style.opacity = '0'; }, 200);
    },
    // --------------------------------------------------------
    // Level up
    // --------------------------------------------------------
    showLevelUp() {
        if (!Player)
            return;
        const lvlEl = elOrNull('levelup-level');
        if (lvlEl)
            lvlEl.textContent = 'Level ' + Player.level;
        const container = elOrNull('levelup-choices');
        if (!container)
            return;
        container.innerHTML = '';
        const choices = [
            { id: 'might', icon: '💪', name: 'Might', desc: '+2 Strength. Hit harder.' },
            { id: 'agility', icon: '🏃', name: 'Agility', desc: '+2 Dexterity. Faster, crit more.' },
            { id: 'mind', icon: '🧠', name: 'Mind', desc: '+2 Intelligence. Stronger magic.' },
            { id: 'vitality', icon: '❤️', name: 'Vitality', desc: '+2 Vitality. More health.' },
            { id: 'wisdom', icon: '🦉', name: 'Wisdom', desc: '+2 Wisdom. Faster mana regen.' },
            { id: 'luck', icon: '🍀', name: 'Fortune', desc: '+2 Luck. Better loot.' },
            { id: 'heal', icon: '✨', name: 'Restoration', desc: 'Restore 50% HP and all mana.' },
            { id: 'spell', icon: '📖', name: 'New Spell', desc: 'Learn a random new spell.' },
            { id: 'gold', icon: '🪙', name: 'Fortune\'s Gift', desc: 'Find some gold.' }
        ];
        // Pick 3 random
        const picked = shuffleArr(choices.slice()).slice(0, 3);
        for (const c of picked) {
            const div = createEl('div', 'levelup-choice');
            div.innerHTML = `<div class="choice-icon">${c.icon}</div><div class="choice-name">${c.name}</div><div class="choice-desc">${c.desc}</div>`;
            div.addEventListener('click', () => {
                Player.applyLevelUpChoice(c.id);
            });
            container.appendChild(div);
        }
        Game.state = 'levelup';
        this.showScreen('screen-levelup');
    },
    // --------------------------------------------------------
    // Game over / victory
    // --------------------------------------------------------
    showGameOver() {
        Game.state = 'gameover';
        AudioSys.setIntensity(0);
        const flavor = elOrNull('gameover-flavor');
        if (flavor)
            flavor.textContent = randPick(DEATH_FLAVOR);
        const stats = elOrNull('gameover-stats');
        if (stats && Player) {
            stats.innerHTML = this.buildStatsGrid();
        }
        this.hideAllScreens();
        this.showScreen('screen-gameover');
        SaveSystem.clearSave();
    },
    showVictory() {
        Game.state = 'victory';
        Game.victory = true;
        AudioSys.play('victory');
        const stats = elOrNull('victory-stats');
        if (stats && Player) {
            stats.innerHTML = this.buildStatsGrid();
        }
        this.hideAllScreens();
        this.showScreen('screen-victory');
        SaveSystem.save();
    },
    buildStatsGrid() {
        if (!Player)
            return '';
        const rows = [
            ['Level reached', String(Player.level)],
            ['Floor reached', String(Game.floor)],
            ['Monsters slain', formatNumber(Game.stats.totalKills)],
            ['Gold collected', formatNumber(Game.stats.totalGold)],
            ['Chests opened', String(Game.stats.chestsOpened)],
            ['Potions drunk', String(Game.stats.potionsUsed)],
            ['Spells cast', String(Game.stats.spellsCast)],
            ['Barrels exploded', String(Game.stats.barrelsBlown)],
            ['Time delved', formatTime(Game.playTime)]
        ];
        return rows.map(([l, v]) => `<span class="sg-label">${l}</span><span class="sg-value">${v}</span>`).join('');
    },
    // --------------------------------------------------------
    // Inventory
    // --------------------------------------------------------
    renderInventory() {
        if (!Player)
            return;
        const grid = elOrNull('inventory-grid');
        if (!grid)
            return;
        grid.innerHTML = '';
        // Equipment slots shown first (as a row via grid)
        const eqSlots = ['weapon', 'body', 'head', 'feet', 'offhand', 'hands', 'amulet', 'ring'];
        const slotIcons = { weapon: '⚔️', body: '🥋', head: '⛑️', feet: '🥾', offhand: '🛡️', hands: '🧤', amulet: '📿', ring: '💍' };
        for (const slot of eqSlots) {
            const item = Player.equipment[slot];
            const div = createEl('div', 'inv-slot rarity-' + (item ? item.rarity : 0));
            div.innerHTML = item ? esc(item.icon) : `<span style="opacity:0.3;font-size:0.7em;">${slotIcons[slot]}</span>`;
            div.title = item ? item.name : slot;
            if (item) {
                div.addEventListener('mouseenter', (ev) => this.showTooltip(item, ev));
                div.addEventListener('mouseleave', () => this.hideTooltip());
                div.addEventListener('click', () => {
                    this.selectedItemUid = item.uid;
                    this.renderInventoryDetails();
                    this.renderInventory();
                });
            }
            grid.appendChild(div);
        }
        // Inventory items
        for (const item of Player.inventory) {
            const div = createEl('div', 'inv-slot rarity-' + item.rarity + (this.selectedItemUid === item.uid ? ' selected' : ''));
            div.innerHTML = esc(item.icon) + (item.count > 1 ? `<span class="inv-count">${item.count}</span>` : '');
            div.addEventListener('mouseenter', (ev) => this.showTooltip(item, ev));
            div.addEventListener('mouseleave', () => this.hideTooltip());
            div.addEventListener('click', () => {
                this.selectedItemUid = item.uid;
                this.renderInventoryDetails();
                this.renderInventory();
            });
            div.addEventListener('dblclick', () => {
                this.quickUse(item);
            });
            grid.appendChild(div);
        }
        // Empty slots
        const total = eqSlots.length + Player.inventory.length;
        for (let i = total; i < 30; i++) {
            const div = createEl('div', 'inv-slot');
            div.style.opacity = '0.25';
            grid.appendChild(div);
        }
        // Equipment summary
        const summary = elOrNull('equipment-summary');
        if (summary) {
            const d = Player.getDerived();
            summary.innerHTML =
                `<span class="eq-slot">Damage:</span> ${Math.round(Player.meleeDamage)} (melee) / ${Math.round(Player.magicDamage)} (magic)<br>` +
                    `<span class="eq-slot">Armor:</span> ${Math.round(Player.armorValue)} &nbsp; <span class="eq-slot">Crit:</span> ${Math.round(Player.critChance * 100)}%<br>` +
                    `<span class="eq-slot">Speed:</span> ${Math.round(Player.moveSpeed)} &nbsp; <span class="eq-slot">Gold:</span> ${formatNumber(Player.gold)} 🪙`;
        }
        this.renderInventoryDetails();
    },
    renderInventoryDetails() {
        if (!Player)
            return;
        const nameEl = elOrNull('detail-name');
        const typeEl = elOrNull('detail-type');
        const statsEl = elOrNull('detail-stats');
        const actionsEl = elOrNull('detail-actions');
        if (!nameEl || !typeEl || !statsEl || !actionsEl)
            return;
        // Find selected item (equipped or inventory)
        let item = null;
        let equippedSlot = null;
        for (const slot of Object.keys(Player.equipment)) {
            if (Player.equipment[slot] && Player.equipment[slot].uid === this.selectedItemUid) {
                item = Player.equipment[slot];
                equippedSlot = slot;
                break;
            }
        }
        if (!item) {
            item = Player.inventory.find(i => i.uid === this.selectedItemUid) || null;
        }
        if (!item) {
            nameEl.textContent = 'Select an item';
            typeEl.textContent = 'Click an item to see details. Double-click to use/equip.';
            statsEl.innerHTML = '';
            actionsEl.innerHTML = '';
            return;
        }
        const rarity = RARITIES[item.rarity];
        nameEl.textContent = item.name;
        nameEl.style.color = rarity.color;
        typeEl.textContent = rarity.name + ' ' + cap(item.type) + (item.slot ? ' — ' + cap(item.slot) : '') + (item.count > 1 ? ' ×' + item.count : '');
        let statsHtml = '';
        if (item.damage > 0)
            statsHtml += `<div class="detail-stat">⚔️ Damage: <b>${item.damage}</b></div>`;
        if (item.armor > 0)
            statsHtml += `<div class="detail-stat">🛡️ Armor: <b>${item.armor}</b></div>`;
        if (item.range > 0)
            statsHtml += `<div class="detail-stat">🎯 Range: <b>${item.range}</b></div>`;
        if (item.attackSpeed > 0)
            statsHtml += `<div class="detail-stat">⏩ Attack speed: <b>${item.attackSpeed}/s</b></div>`;
        if (item.critChance > 0)
            statsHtml += `<div class="detail-stat">💥 Crit: <b>${Math.round(item.critChance * 100)}%</b></div>`;
        for (const k of Object.keys(item.stats)) {
            const v = item.stats[k];
            const label = this.statLabel(k);
            statsHtml += `<div class="detail-stat">${label}: <b style="color:#7ee2a0">+${v}</b></div>`;
        }
        for (const a of item.affixText) {
            statsHtml += `<div class="detail-stat" style="color:#8ec8e8">✦ ${esc(a)}</div>`;
        }
        if (item.desc)
            statsHtml += `<div class="detail-stat" style="color:var(--text-dim);font-style:italic;margin-top:6px;">${esc(item.desc)}</div>`;
        statsHtml += `<div class="detail-stat" style="color:var(--gold);margin-top:6px;">Sell: ${item.sellPrice} 🪙</div>`;
        statsEl.innerHTML = statsHtml;
        // Actions
        actionsEl.innerHTML = '';
        const addBtn = (label, fn, cls = '') => {
            const b = createEl('button', 'btn small ' + cls, label);
            b.addEventListener('click', fn);
            actionsEl.appendChild(b);
        };
        if (equippedSlot) {
            addBtn('Unequip', () => {
                Player.unequip(equippedSlot);
                this.selectedItemUid = -1;
                this.renderInventory();
                this.updateHUD();
            });
        }
        else {
            if (item.slot) {
                addBtn('Equip', () => {
                    Player.equip(item);
                    this.selectedItemUid = -1;
                    this.renderInventory();
                    this.updateHUD();
                }, 'primary');
            }
            if (item.usable) {
                addBtn('Use', () => {
                    Player.useItem(item);
                    this.renderInventory();
                    this.updateHUD();
                }, 'primary');
            }
            if (item.type !== 'key' && item.type !== 'quest') {
                addBtn('Sell (' + item.sellPrice + ' 🪙)', () => {
                    Player.gold += item.sellPrice;
                    Game.stats.totalGold += item.sellPrice;
                    Player.removeItem(item.uid, 1);
                    AudioSys.play('sell');
                    this.selectedItemUid = -1;
                    this.renderInventory();
                    this.updateHUD();
                });
                addBtn('Drop', () => {
                    dropItemAt(Player.x + 20, Player.y, item);
                    Player.removeItem(item.uid, 1);
                    this.selectedItemUid = -1;
                    this.renderInventory();
                }, 'danger');
            }
        }
    },
    quickUse(item) {
        if (!Player)
            return;
        if (item.slot) {
            Player.equip(item);
        }
        else if (item.usable) {
            Player.useItem(item);
        }
        this.renderInventory();
        this.updateHUD();
    },
    statLabel(k) {
        const map = {
            str: '💪 Strength', dex: '🏃 Dexterity', int: '🧠 Intelligence',
            vit: '❤️ Vitality', wis: '🦉 Wisdom', luck: '🍀 Luck',
            maxHp: '❤️ Max HP', maxMp: '🔮 Max Mana', armor: '🛡️ Armor',
            damage: '⚔️ Damage', speedPct: '💨 Move Speed %', lifesteal: '🩸 Lifesteal %',
            crit: '💥 Crit %', hpRegen: '💚 HP Regen', thorns: '🌵 Thorns',
            goldPct: '🪙 Gold %', slowOnHit: '🐌 Slow on Hit %', burnOnHit: '🔥 Ignite'
        };
        return map[k] || k;
    },
    // --------------------------------------------------------
    // Tooltip
    // --------------------------------------------------------
    showTooltip(item, ev) {
        const tt = elOrNull('tooltip');
        if (!tt)
            return;
        const rarity = RARITIES[item.rarity];
        let html = `<div class="tt-name" style="color:${rarity.color}">${esc(item.name)}</div>`;
        html += `<div class="tt-type">${rarity.name} ${cap(item.type)}${item.slot ? ' — ' + cap(item.slot) : ''}</div>`;
        if (item.damage > 0)
            html += `<div class="tt-stat">⚔️ Damage: <span class="good">${item.damage}</span></div>`;
        if (item.armor > 0)
            html += `<div class="tt-stat">🛡️ Armor: <span class="good">${item.armor}</span></div>`;
        for (const k of Object.keys(item.stats)) {
            html += `<div class="tt-stat">${this.statLabel(k)}: <span class="good">+${item.stats[k]}</span></div>`;
        }
        for (const a of item.affixText) {
            html += `<div class="tt-stat" style="color:#8ec8e8">✦ ${esc(a)}</div>`;
        }
        if (item.desc)
            html += `<div class="tt-desc">${esc(item.desc)}</div>`;
        if (item.type !== 'key' && item.type !== 'quest') {
            html += `<div class="tt-sell">Sell: ${item.sellPrice} 🪙</div>`;
        }
        tt.innerHTML = html;
        tt.style.display = 'block';
        // Position near cursor, clamped
        const pad = 16;
        let x = ev.clientX + pad;
        let y = ev.clientY + pad;
        const rect = tt.getBoundingClientRect();
        if (x + rect.width > window.innerWidth - 8)
            x = ev.clientX - rect.width - pad;
        if (y + rect.height > window.innerHeight - 8)
            y = ev.clientY - rect.height - pad;
        tt.style.left = x + 'px';
        tt.style.top = y + 'px';
    },
    hideTooltip() {
        const tt = elOrNull('tooltip');
        if (tt)
            tt.style.display = 'none';
    },
    // --------------------------------------------------------
    // Character screen
    // --------------------------------------------------------
    renderCharacter() {
        if (!Player)
            return;
        const container = elOrNull('character-stats');
        if (!container)
            return;
        const d = Player.getDerived();
        const rows = [
            ['💪 Strength', String(Player.stats.str) + (d.str !== Player.stats.str ? ` <span class="stat-bonus">(+${d.str - Player.stats.str})</span>` : ''), 'Melee damage, carry weight'],
            ['🏃 Dexterity', String(Player.stats.dex) + (d.dex !== Player.stats.dex ? ` <span class="stat-bonus">(+${d.dex - Player.stats.dex})</span>` : ''), 'Crit chance, move speed, stamina'],
            ['🧠 Intelligence', String(Player.stats.int) + (d.int !== Player.stats.int ? ` <span class="stat-bonus">(+${d.int - Player.stats.int})</span>` : ''), 'Magic damage, max mana'],
            ['❤️ Vitality', String(Player.stats.vit) + (d.vit !== Player.stats.vit ? ` <span class="stat-bonus">(+${d.vit - Player.stats.vit})</span>` : ''), 'Max health, armor, regen'],
            ['🦉 Wisdom', String(Player.stats.wis) + (d.wis !== Player.stats.wis ? ` <span class="stat-bonus">(+${d.wis - Player.stats.wis})</span>` : ''), 'Mana regeneration'],
            ['🍀 Luck', String(Player.stats.luck) + (d.luck !== Player.stats.luck ? ` <span class="stat-bonus">(+${d.luck - Player.stats.luck})</span>` : ''), 'Better loot drops'],
            ['⚔️ Melee Damage', String(Math.round(Player.meleeDamage)), ''],
            ['🔮 Magic Damage', String(Math.round(Player.magicDamage)), ''],
            ['🛡️ Armor', String(Math.round(Player.armorValue)), 'Reduces damage taken'],
            ['💥 Crit Chance', Math.round(Player.critChance * 100) + '%', ''],
            ['💨 Move Speed', String(Math.round(Player.moveSpeed)), 'px/s'],
            ['💚 HP Regen', Player.hpRegen.toFixed(1) + '/s', ''],
            ['🔮 Mana Regen', Player.mpRegen.toFixed(1) + '/s', ''],
            ['🩸 Lifesteal', Math.round(d.lifesteal) + '%', 'Heal on hit'],
            ['🌵 Thorns', String(Math.round(d.thorns)), 'Reflect damage'],
            ['🪙 Gold Bonus', Math.round(d.goldPct) + '%', '']
        ];
        container.innerHTML = rows.map(([name, val, desc]) => `<div class="stat-row"><span class="stat-name">${name}${desc ? ` <span class="stat-desc">— ${desc}</span>` : ''}</span><span class="stat-val">${val}</span></div>`).join('');
        // Spells
        const spellList = elOrNull('spell-list');
        if (spellList) {
            spellList.innerHTML = Player.knownSpells.map(id => {
                const s = SPELLS[id];
                if (!s)
                    return '';
                const slotIdx = Player.spellSlots.indexOf(id);
                return `<div class="spell-list-item"><span>${s.icon} ${s.name}${slotIdx >= 0 ? ` <span class="stat-desc">[${slotIdx + 1}]</span>` : ''}</span><span class="spell-cost">${s.manaCost} mana</span></div>`;
            }).join('') || '<p class="dim">No spells known.</p>';
        }
        // Resistances / info
        const resist = elOrNull('resist-list');
        if (resist) {
            resist.innerHTML =
                `<div class="stat-row"><span class="stat-name">Level</span><span class="stat-val">${Player.level}</span></div>` +
                    `<div class="stat-row"><span class="stat-name">XP</span><span class="stat-val">${Player.xp} / ${Player.xpNext}</span></div>` +
                    `<div class="stat-row"><span class="stat-name">Keys</span><span class="stat-val">${Player.keys} 🗝️</span></div>` +
                    `<div class="stat-row"><span class="stat-name">Gold</span><span class="stat-val">${formatNumber(Player.gold)} 🪙</span></div>` +
                    `<div class="stat-row"><span class="stat-name">Kills</span><span class="stat-val">${formatNumber(Game.stats.totalKills)}</span></div>`;
        }
    },
    // --------------------------------------------------------
    // Shop
    // --------------------------------------------------------
    currentMerchant: null,
    renderShop(prop) {
        this.currentMerchant = prop;
        const greeting = elOrNull('shop-greeting');
        if (greeting)
            greeting.textContent = prop.greeting || '"Fine wares, traveler."';
        const goldEl = elOrNull('shop-gold');
        if (goldEl && Player)
            goldEl.textContent = formatNumber(Player.gold);
        const container = elOrNull('shop-items');
        if (!container || !prop.merchantItems)
            return;
        container.innerHTML = '';
        for (const entry of prop.merchantItems) {
            const item = entry.item;
            const div = createEl('div', 'shop-item' + (entry.sold ? ' sold' : ''));
            const rarity = RARITIES[item.rarity];
            div.innerHTML =
                `<span class="shop-icon">${item.icon}</span>` +
                    `<span class="shop-info"><span class="shop-name" style="color:${rarity.color}">${esc(item.name)}</span><br>` +
                    `<span class="shop-desc">${item.damage > 0 ? '⚔️' + item.damage + ' ' : ''}${item.armor > 0 ? '🛡️' + item.armor + ' ' : ''}${esc(item.desc)}</span></span>` +
                    `<span class="shop-price">${entry.sold ? 'SOLD' : entry.price + ' 🪙'}</span>`;
            if (!entry.sold) {
                div.addEventListener('click', () => this.buyFromMerchant(entry));
            }
            container.appendChild(div);
        }
    },
    buyFromMerchant(entry) {
        if (!Player)
            return;
        if (Player.gold < entry.price) {
            this.toast('Not enough gold!', 'bad');
            AudioSys.play('error');
            return;
        }
        if (!Player.addItem(entry.item)) {
            this.toast('Inventory full!', 'bad');
            AudioSys.play('error');
            return;
        }
        Player.gold -= entry.price;
        entry.sold = true;
        Game.stats.merchantsBought++;
        if (Game.stats.merchantsBought === 5)
            AchievementSystem.unlock('merchant_friend');
        AudioSys.play('buy');
        this.toast('Purchased ' + entry.item.name, 'good');
        if (this.currentMerchant)
            this.renderShop(this.currentMerchant);
        this.updateHUD();
    },
    // --------------------------------------------------------
    // Achievements screen
    // --------------------------------------------------------
    renderAchievements() {
        const container = elOrNull('achievements-list');
        if (!container)
            return;
        const unlocked = AchievementSystem.unlocked;
        container.innerHTML = ACHIEVEMENTS.map(a => {
            const has = unlocked.has(a.id);
            return `<div class="stat-row" style="opacity:${has ? 1 : 0.45}"><span class="stat-name">${a.icon} ${a.name}</span><span class="stat-val">${has ? '✅' : '🔒'} <span class="stat-desc">${a.desc}</span></span></div>`;
        }).join('');
    },
    // --------------------------------------------------------
    // Interact prompt
    // --------------------------------------------------------
    setInteractPrompt(text) {
        const p = elOrNull('interact-prompt');
        if (!p)
            return;
        if (text) {
            p.style.display = 'block';
            const t = elOrNull('interact-text');
            if (t)
                t.textContent = text;
        }
        else {
            p.style.display = 'none';
        }
    }
};
// ------------------------------------------------------------
// Quest system
// ------------------------------------------------------------
const QuestSystem = {
    activeQuests: [],
    completed: new Set(),
    init() {
        this.activeQuests = [];
        this.completed = new Set();
        // Start with first 2 quests
        this.addQuest('first_blood');
        this.addQuest('gold_digger');
    },
    addQuest(id) {
        const def = QUESTS.find(q => q.id === id);
        if (!def || this.completed.has(id))
            return;
        if (this.activeQuests.some(q => q.def.id === id))
            return;
        this.activeQuests.push({ def, progress: 0, done: false });
        UI.toast('New quest: ' + def.name, 'info');
        UI.log('Quest: ' + def.name + ' — ' + def.desc, 'info');
    },
    progress(type, amount) {
        for (const q of this.activeQuests) {
            if (q.done)
                continue;
            if (q.def.type !== type)
                continue;
            q.progress += amount;
            if (q.progress >= q.def.target) {
                q.done = true;
                this.complete(q);
            }
        }
        UI.updateHUD();
    },
    complete(q) {
        this.completed.add(q.def.id);
        AudioSys.play('quest');
        UI.toast('Quest complete: ' + q.def.name + '!', 'good');
        UI.log('Quest complete: ' + q.def.name + ' (+' + q.def.rewardGold + ' gold, +' + q.def.rewardXp + ' XP)', 'gold');
        if (Player) {
            Player.gold += q.def.rewardGold;
            Game.stats.totalGold += q.def.rewardGold;
            Player.gainXP(q.def.rewardXp);
            if (q.def.rewardItem) {
                dropItemAt(Player.x, Player.y, createItem(q.def.rewardItem));
            }
        }
        // Chain next quest
        const chains = {
            first_blood: 'monster_hunter',
            monster_hunter: 'exterminator',
            gold_digger: 'treasure_hoarder',
            delver: 'deep_delver',
            deep_delver: 'abyss_walker'
        };
        if (chains[q.def.id]) {
            setTimeout(() => this.addQuest(chains[q.def.id]), 1500);
        }
    },
    updateTracker() {
        const nameEl = elOrNull('quest-name');
        const progEl = elOrNull('quest-progress');
        const rewEl = elOrNull('quest-reward');
        if (!nameEl || !progEl || !rewEl)
            return;
        const active = this.activeQuests.find(q => !q.done);
        if (!active) {
            nameEl.textContent = 'No active quest';
            progEl.textContent = '';
            rewEl.textContent = '';
            return;
        }
        nameEl.textContent = '📜 ' + active.def.name;
        progEl.textContent = active.def.desc + ' (' + Math.min(active.progress, active.def.target) + '/' + active.def.target + ')';
        rewEl.textContent = 'Reward: ' + active.def.rewardGold + ' 🪙, ' + active.def.rewardXp + ' XP';
    },
    serialize() {
        return {
            active: this.activeQuests.map(q => ({ id: q.def.id, progress: q.progress, done: q.done })),
            completed: Array.from(this.completed)
        };
    },
    deserialize(data) {
        this.activeQuests = [];
        this.completed = new Set(data.completed || []);
        for (const q of data.active || []) {
            const def = QUESTS.find(x => x.id === q.id);
            if (def)
                this.activeQuests.push({ def, progress: q.progress, done: q.done });
        }
        if (this.activeQuests.length === 0) {
            this.addQuest('first_blood');
            this.addQuest('gold_digger');
        }
    }
};
// ------------------------------------------------------------
// Achievement system
// ------------------------------------------------------------
const AchievementSystem = {
    unlocked: new Set(),
    unlock(id) {
        if (this.unlocked.has(id))
            return;
        const def = ACHIEVEMENTS.find(a => a.id === id);
        if (!def)
            return;
        this.unlocked.add(id);
        AudioSys.play('achievement');
        UI.toast('🏆 Achievement: ' + def.name, 'good');
        UI.log('Achievement unlocked: ' + def.name, 'gold');
    },
    serialize() {
        return Array.from(this.unlocked);
    },
    deserialize(arr) {
        this.unlocked = new Set(arr || []);
    }
};
// ------------------------------------------------------------
// Touch controls
// ------------------------------------------------------------
function initTouchControls() {
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    if (!isTouch)
        return;
    Input.touchMode = true;
    // Create touch UI
    const app = elOrNull('app');
    if (!app)
        return;
    const touchUI = createEl('div');
    touchUI.id = 'touch-ui';
    touchUI.innerHTML = `
        <div id="joystick-zone"><div id="joystick-base"><div id="joystick-knob"></div></div></div>
        <div id="touch-buttons">
            <div class="tbtn" id="tbtn-attack">⚔️</div>
            <div class="tbtn" id="tbtn-dodge">💨</div>
            <div class="tbtn" id="tbtn-block">🛡️</div>
            <div class="tbtn" id="tbtn-interact">✋</div>
            <div class="tbtn small" id="tbtn-potion">🧪</div>
            <div class="tbtn small" id="tbtn-inv">🎒</div>
        </div>
    `;
    const style = document.createElement('style');
    style.textContent = `
        #touch-ui { position: fixed; inset: 0; z-index: 80; pointer-events: none; display: none; }
        #touch-ui.active { display: block; }
        #joystick-zone { position: absolute; left: 0; bottom: 0; width: 45%; height: 60%; pointer-events: auto; }
        #joystick-base { position: absolute; width: 110px; height: 110px; border-radius: 50%; border: 2px solid rgba(212,175,55,0.4); background: rgba(0,0,0,0.3); display: none; transform: translate(-50%, -50%); }
        #joystick-knob { position: absolute; width: 48px; height: 48px; border-radius: 50%; background: rgba(212,175,55,0.5); left: 50%; top: 50%; transform: translate(-50%, -50%); }
        #touch-buttons { position: absolute; right: 12px; bottom: 70px; display: grid; grid-template-columns: 64px 64px; gap: 10px; pointer-events: auto; }
        .tbtn { width: 64px; height: 64px; border-radius: 50%; background: rgba(10,10,20,0.6); border: 2px solid rgba(212,175,55,0.5); display: flex; align-items: center; justify-content: center; font-size: 26px; color: #fff; }
        .tbtn:active { background: rgba(212,175,55,0.4); }
        .tbtn.small { width: 52px; height: 52px; font-size: 20px; }
    `;
    document.head.appendChild(style);
    app.appendChild(touchUI);
    const zone = elOrNull('joystick-zone');
    const base = elOrNull('joystick-base');
    const knob = elOrNull('joystick-knob');
    const handleStart = (e) => {
        const t = e.changedTouches[0];
        Input.joyActive = true;
        Input.joyId = t.identifier;
        Input.joyOriginX = t.clientX;
        Input.joyOriginY = t.clientY;
        base.style.display = 'block';
        base.style.left = t.clientX + 'px';
        base.style.top = t.clientY + 'px';
        e.preventDefault();
    };
    const handleMove = (e) => {
        for (const t of Array.from(e.changedTouches)) {
            if (t.identifier !== Input.joyId)
                continue;
            let dx = (t.clientX - Input.joyOriginX) / 45;
            let dy = (t.clientY - Input.joyOriginY) / 45;
            const len = Math.sqrt(dx * dx + dy * dy);
            if (len > 1) {
                dx /= len;
                dy /= len;
            }
            Input.joyDX = dx;
            Input.joyDY = dy;
            knob.style.transform = `translate(calc(-50% + ${dx * 32}px), calc(-50% + ${dy * 32}px))`;
        }
        e.preventDefault();
    };
    const handleEnd = (e) => {
        for (const t of Array.from(e.changedTouches)) {
            if (t.identifier !== Input.joyId)
                continue;
            Input.joyActive = false;
            Input.joyDX = 0;
            Input.joyDY = 0;
            base.style.display = 'none';
            knob.style.transform = 'translate(-50%, -50%)';
        }
    };
    zone.addEventListener('touchstart', handleStart, { passive: false });
    zone.addEventListener('touchmove', handleMove, { passive: false });
    zone.addEventListener('touchend', handleEnd);
    zone.addEventListener('touchcancel', handleEnd);
    const bindBtn = (id, key) => {
        const b = elOrNull(id);
        if (!b)
            return;
        b.addEventListener('touchstart', (e) => {
            e.preventDefault();
            Input.touchButtons[key] = true;
            if (key === 'interact')
                handleInteractKey();
            if (key === 'potion')
                Player?.drinkPotion('hp');
            if (key === 'inv')
                toggleInventory();
            if (key === 'dodge')
                Player?.tryDodge();
        }, { passive: false });
        b.addEventListener('touchend', (e) => {
            e.preventDefault();
            Input.touchButtons[key] = false;
        });
    };
    bindBtn('tbtn-attack', 'attack');
    bindBtn('tbtn-dodge', 'dodge');
    bindBtn('tbtn-block', 'block');
    bindBtn('tbtn-interact', 'interact');
    bindBtn('tbtn-potion', 'potion');
    bindBtn('tbtn-inv', 'inv');
}
