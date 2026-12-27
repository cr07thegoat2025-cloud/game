# 🔥 Emberfall Depths

A dark fantasy **roguelike dungeon crawler** — written in **TypeScript** (game engine)
and wrapped in a native **Kotlin** Android app. Descend 10 cursed floors, slay
14 monster types, loot legendary gear, master 10 spells, and destroy the
**Ember Dragon**.

> **~9,400 lines of hand-written code.** No game engine, no assets — every
> sprite is drawn procedurally, every sound is synthesized with the Web Audio
> API, and every dungeon is generated from a seed.

---

## 📱 Get the APK

Grab the latest build from **[Releases](../../releases)** — download
`EmberfallDepths-debug.apk`, install it on your Android device (allow
"install unknown apps" if prompted), and delve.

Or play instantly in any browser by opening `index.html`.

---

## 🎮 The Game

You are the last ember-bearer of a fallen order. The Sun Amulet — the heart
of the old sun — lies at the bottom of the Sunken Realm, guarded by
**Vesskarath, the Ember Dragon**.

### Features

- **10 procedurally generated floors** across 5 biomes (Sunken Crypt,
  Weeping Caverns, Ember Halls, Hollow Dark, Dragon's Maw) — rooms,
  corridors, locked doors, secret walls, traps, lava pools, shrines,
  treasure vaults, and wandering merchants
- **14 enemy types** with distinct AI: slimes that split, charging orcs,
  teleporting dark mages, wall-phasing wraiths, regenerating trolls,
  skeleton-summoning cultists, and 2 multi-phase bosses
- **Deep loot system** — 5 rarities (Common → Legendary), procedural
  affixes (lifesteal, thorns, slow-on-hit, greed...), 30+ item templates
- **10 spells** — fireballs, frost novas, chain lightning, meteors,
  time-slow, blink, poison clouds, arcane shields...
- **Full RPG progression** — XP, levels, 6 stats, level-up boons,
  equipment across 8 slots, potions, keys, and gold
- **Quests & achievements** — 13 quests, 18 achievements, lifetime stats
- **Dynamic lighting** — torch-lit darkness with flickering light radii
- **Procedural audio** — synthesized SFX + adaptive ambient music
  (calm exploration / intense combat)
- **Touch controls** — virtual joystick + action buttons on mobile
- **Save system** — autosave, continue, settings, difficulty (Easy → Nightmare)

### Controls

| Input | Action |
|---|---|
| `WASD` / arrows | Move |
| Mouse | Aim |
| Left click / `J` | Attack |
| Right click / `K` (hold) | Block |
| `Space` / `Shift` | Dodge roll (invincible) |
| `1`–`4` | Cast spell |
| `Q` `R` `F` | Health / mana / stamina potion |
| `E` | Interact (chests, shrines, stairs, merchants) |
| `I` / `C` / `P` | Inventory / Character / Pause |
| `M` | Mute |

On Android: left thumb = joystick, right buttons = attack / dodge / block /
interact.

---

## 🏗️ Architecture

```
index.html                  Web entry point (also the APK's asset)
src/                        TypeScript game engine (~7,900 lines)
  utils.ts                  RNG, math, pathfinding (BFS), colors, events
  audio.ts                  Web Audio synth SFX + procedural music
  data.ts                   Enemies, items, spells, floors, quests
  dungeon.ts                Procedural dungeon generation
  entities.ts               Player, enemy AI, item drops
  combat.ts                 Damage, spells, projectiles, explosions
  effects.ts                Particles, floating text, ambience
  render.ts                 Canvas renderer, sprites, lighting, minimap
  ui.ts                     HUD, inventory, shop, quests, touch UI
  save.ts                   localStorage persistence
  main.ts                   Game loop, input, floor management
js/                         Compiled output (tsc)
android/                    Kotlin WebView shell + Gradle build
  app/src/main/java/.../MainActivity.kt   Native Android host
.github/workflows/          CI: compile TS → build APK → release
```

### Why TypeScript + Kotlin?

- **TypeScript** for the game: type safety across ~8,000 lines of game logic,
  compiles to plain JS that runs in any browser *and* inside the Android
  WebView — one codebase, two platforms.
- **Kotlin** for the Android shell: the modern, official language for
  Android — immersive mode, wake lock, haptics bridge, back-button handling.

### Build the APK yourself

```bash
npm install && npx tsc          # compile the game
cd android
gradle wrapper --gradle-version 8.7
./gradlew assembleDebug         # → app/build/outputs/apk/debug/*.apk
```

CI (`.github/workflows/build-apk.yml`) does exactly this on every push and
publishes a GitHub Release on version tags (`v*`).

---

## 🧪 Tests

```bash
node test-harness.js   # 205 assertions: dungeon gen, combat, loot, save/load
```

---

*Forged in the deep. The ember still burns.*
