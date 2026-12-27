// ============================================================
// EMBERFALL DEPTHS — Procedural Audio Engine
// All sound effects and music are synthesized with the Web
// Audio API — no external audio files needed.
// ============================================================

interface AudioSettings {
    music: boolean;
    sfx: boolean;
    shake: boolean;
    dmgNumbers: boolean;
    difficulty: string;
}

const AudioSys = {
    ctx: null as AudioContext | null,
    masterGain: null as GainNode | null,
    sfxGain: null as GainNode | null,
    musicGain: null as GainNode | null,
    muted: false,
    initialized: false,
    musicTimer: null as number | null,
    musicStep: 0,
    musicIntensity: 0, // 0 = calm explore, 1 = combat
    lastPlay: {} as Record<string, number>,

    settings: {
        music: true,
        sfx: true,
        shake: true,
        dmgNumbers: true,
        difficulty: 'Normal'
    } as AudioSettings,

    // --------------------------------------------------------
    // Initialization (must be called after a user gesture)
    // --------------------------------------------------------
    init(): void {
        if (this.initialized) return;
        try {
            const AC = window.AudioContext || (window as any).webkitAudioContext;
            if (!AC) return;
            this.ctx = new AC();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = 0.55;
            this.masterGain.connect(this.ctx.destination);

            this.sfxGain = this.ctx.createGain();
            this.sfxGain.gain.value = 0.9;
            this.sfxGain.connect(this.masterGain);

            this.musicGain = this.ctx.createGain();
            this.musicGain.gain.value = 0.32;
            this.musicGain.connect(this.masterGain);

            this.initialized = true;
            this.startMusic();
        } catch (e) {
            console.warn('Audio unavailable:', e);
        }
    },

    resume(): void {
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    },

    toggleMute(): boolean {
        this.muted = !this.muted;
        if (this.masterGain) {
            this.masterGain.gain.value = this.muted ? 0 : 0.55;
        }
        return this.muted;
    },

    setMusicEnabled(on: boolean): void {
        this.settings.music = on;
        if (this.musicGain) {
            this.musicGain.gain.value = on ? 0.32 : 0;
        }
    },

    setSfxEnabled(on: boolean): void {
        this.settings.sfx = on;
        if (this.sfxGain) {
            this.sfxGain.gain.value = on ? 0.9 : 0;
        }
    },

    // --------------------------------------------------------
    // Low-level synth primitives
    // --------------------------------------------------------
    osc(type: OscillatorType, freq: number, dur: number, vol: number, when: number = 0, freqEnd?: number, dest?: AudioNode): OscillatorNode | null {
        if (!this.ctx || !this.sfxGain) return null;
        const t = this.ctx.currentTime + when;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (freqEnd !== undefined) {
            o.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t + dur);
        }
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g);
        g.connect(dest || this.sfxGain);
        o.start(t);
        o.stop(t + dur + 0.02);
        return o;
    },

    noise(dur: number, vol: number, filterFreq: number, when: number = 0, type: BiquadFilterType = 'lowpass', freqEnd?: number): void {
        if (!this.ctx || !this.sfxGain) return;
        const t = this.ctx.currentTime + when;
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.setValueAtTime(filterFreq, t);
        if (freqEnd !== undefined) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), t + dur);
        }
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.sfxGain);
        src.start(t);
    },

    // Throttle identical sounds to avoid stacking noise
    throttle(name: string, ms: number): boolean {
        const now = performance.now();
        if (this.lastPlay[name] && now - this.lastPlay[name] < ms) return true;
        this.lastPlay[name] = now;
        return false;
    },

    // --------------------------------------------------------
    // Public SFX API — play('swing'), play('hit'), etc.
    // --------------------------------------------------------
    play(name: string, opts?: { vol?: number; pitch?: number }): void {
        if (!this.initialized || !this.ctx || this.muted) return;
        if (!this.settings.sfx) return;
        const v = opts?.vol ?? 1;
        const p = opts?.pitch ?? 1;

        switch (name) {
            case 'swing':
                if (this.throttle('swing', 60)) return;
                this.noise(0.12, 0.18 * v, 3000 * p, 0, 'bandpass', 800);
                break;
            case 'swingHeavy':
                if (this.throttle('swingHeavy', 80)) return;
                this.noise(0.2, 0.28 * v, 1800 * p, 0, 'bandpass', 300);
                this.osc('sine', 120 * p, 0.15, 0.15 * v, 0, 60);
                break;
            case 'shoot':
                if (this.throttle('shoot', 70)) return;
                this.osc('square', 700 * p, 0.08, 0.1 * v, 0, 200);
                this.noise(0.06, 0.08 * v, 4000, 0, 'highpass');
                break;
            case 'hit':
                if (this.throttle('hit', 50)) return;
                this.noise(0.09, 0.3 * v, 1200 * p, 0, 'lowpass', 300);
                this.osc('triangle', 180 * p, 0.08, 0.22 * v, 0, 70);
                break;
            case 'crit':
                if (this.throttle('crit', 60)) return;
                this.noise(0.14, 0.4 * v, 2500 * p, 0, 'bandpass', 400);
                this.osc('square', 900 * p, 0.12, 0.2 * v, 0, 150);
                this.osc('sine', 150 * p, 0.2, 0.3 * v, 0.02, 50);
                break;
            case 'hurt':
                if (this.throttle('hurt', 90)) return;
                this.osc('sawtooth', 220 * p, 0.18, 0.22 * v, 0, 90);
                this.noise(0.12, 0.2 * v, 900, 0, 'lowpass', 200);
                break;
            case 'block':
                if (this.throttle('block', 60)) return;
                this.osc('square', 1400 * p, 0.06, 0.14 * v, 0, 900);
                this.noise(0.05, 0.12 * v, 5000, 0, 'highpass');
                break;
            case 'dodge':
                if (this.throttle('dodge', 120)) return;
                this.noise(0.16, 0.16 * v, 2000, 0, 'bandpass', 5000);
                break;
            case 'death':
                if (this.throttle('death', 100)) return;
                this.osc('sawtooth', 300 * p, 0.4, 0.2 * v, 0, 40);
                this.noise(0.35, 0.25 * v, 700, 0, 'lowpass', 100);
                break;
            case 'enemyDeath':
                if (this.throttle('enemyDeath', 70)) return;
                this.osc('triangle', 400 * p, 0.25, 0.18 * v, 0, 60);
                this.noise(0.2, 0.18 * v, 1000, 0, 'lowpass', 150);
                break;
            case 'pickup':
                if (this.throttle('pickup', 50)) return;
                this.osc('sine', 660 * p, 0.09, 0.16 * v, 0);
                this.osc('sine', 990 * p, 0.12, 0.14 * v, 0.06);
                break;
            case 'coin':
                if (this.throttle('coin', 40)) return;
                this.osc('square', 1560 * p, 0.05, 0.08 * v, 0);
                this.osc('square', 2090 * p, 0.09, 0.08 * v, 0.04);
                break;
            case 'potion':
                this.osc('sine', 400 * p, 0.12, 0.16 * v, 0, 800);
                this.osc('sine', 600 * p, 0.16, 0.14 * v, 0.08, 1000);
                break;
            case 'cast':
                if (this.throttle('cast', 60)) return;
                this.osc('sine', 300 * p, 0.25, 0.16 * v, 0, 1200);
                this.noise(0.2, 0.1 * v, 2500, 0, 'bandpass', 4000);
                break;
            case 'fireball':
                if (this.throttle('fireball', 60)) return;
                this.noise(0.3, 0.22 * v, 900, 0, 'lowpass', 2500);
                this.osc('sawtooth', 140 * p, 0.25, 0.14 * v, 0, 60);
                break;
            case 'explosion':
                if (this.throttle('explosion', 80)) return;
                this.noise(0.6, 0.5 * v, 500, 0, 'lowpass', 60);
                this.osc('sine', 90 * p, 0.5, 0.45 * v, 0, 30);
                this.noise(0.25, 0.3 * v, 3000, 0, 'highpass', 500);
                break;
            case 'frost':
                if (this.throttle('frost', 70)) return;
                this.noise(0.3, 0.18 * v, 6000, 0, 'highpass', 2000);
                this.osc('sine', 1800 * p, 0.25, 0.1 * v, 0, 600);
                break;
            case 'lightning':
                if (this.throttle('lightning', 70)) return;
                this.noise(0.18, 0.35 * v, 8000, 0, 'highpass', 1000);
                this.osc('square', 1200 * p, 0.15, 0.16 * v, 0, 100);
                break;
            case 'heal':
                this.osc('sine', 520 * p, 0.3, 0.14 * v, 0, 780);
                this.osc('sine', 780 * p, 0.35, 0.1 * v, 0.1, 1040);
                break;
            case 'teleport':
                if (this.throttle('teleport', 80)) return;
                this.osc('sine', 200 * p, 0.3, 0.18 * v, 0, 1800);
                this.noise(0.25, 0.12 * v, 3000, 0, 'bandpass', 600);
                break;
            case 'shield':
                this.osc('triangle', 440 * p, 0.3, 0.14 * v, 0, 660);
                this.osc('sine', 880 * p, 0.2, 0.08 * v, 0.05);
                break;
            case 'door':
                if (this.throttle('door', 150)) return;
                this.noise(0.25, 0.2 * v, 400, 0, 'lowpass', 150);
                this.osc('sine', 90 * p, 0.2, 0.18 * v, 0, 50);
                break;
            case 'locked':
                this.osc('square', 180 * p, 0.08, 0.14 * v, 0);
                this.osc('square', 140 * p, 0.1, 0.14 * v, 0.09);
                break;
            case 'chest':
                this.osc('triangle', 330 * p, 0.12, 0.16 * v, 0);
                this.osc('triangle', 440 * p, 0.12, 0.16 * v, 0.1);
                this.osc('triangle', 660 * p, 0.2, 0.16 * v, 0.2);
                break;
            case 'levelup':
                [523, 659, 784, 1047].forEach((f, i) => {
                    this.osc('triangle', f * p, 0.35, 0.16 * v, i * 0.1);
                });
                this.noise(0.5, 0.08 * v, 6000, 0.1, 'highpass');
                break;
            case 'quest':
                [392, 523, 659].forEach((f, i) => {
                    this.osc('sine', f * p, 0.25, 0.14 * v, i * 0.09);
                });
                break;
            case 'achievement':
                [523, 659, 784, 1047, 1319].forEach((f, i) => {
                    this.osc('triangle', f * p, 0.4, 0.15 * v, i * 0.08);
                });
                break;
            case 'uiClick':
                if (this.throttle('uiClick', 40)) return;
                this.osc('sine', 800 * p, 0.05, 0.1 * v, 0, 600);
                break;
            case 'uiHover':
                if (this.throttle('uiHover', 80)) return;
                this.osc('sine', 1200 * p, 0.03, 0.04 * v, 0);
                break;
            case 'step':
                if (this.throttle('step', 140)) return;
                this.noise(0.05, 0.05 * v, 500, 0, 'lowpass', 150);
                break;
            case 'trap':
                this.osc('square', 200 * p, 0.06, 0.2 * v, 0, 80);
                this.noise(0.1, 0.2 * v, 2500, 0, 'bandpass', 500);
                break;
            case 'roar':
                this.osc('sawtooth', 80 * p, 0.9, 0.4 * v, 0, 45);
                this.osc('sawtooth', 55 * p, 0.9, 0.3 * v, 0.05, 35);
                this.noise(0.8, 0.25 * v, 600, 0, 'lowpass', 150);
                break;
            case 'slam':
                this.noise(0.3, 0.4 * v, 300, 0, 'lowpass', 60);
                this.osc('sine', 70 * p, 0.3, 0.4 * v, 0, 30);
                break;
            case 'summon':
                this.osc('sine', 150 * p, 0.5, 0.18 * v, 0, 600);
                this.osc('sine', 225 * p, 0.5, 0.12 * v, 0.08, 900);
                break;
            case 'shrine':
                [440, 554, 659, 880].forEach((f, i) => {
                    this.osc('sine', f * p, 0.6, 0.1 * v, i * 0.12);
                });
                break;
            case 'barrel':
                this.noise(0.15, 0.25 * v, 800, 0, 'lowpass', 200);
                this.osc('sine', 150 * p, 0.12, 0.2 * v, 0, 60);
                break;
            case 'key':
                this.osc('square', 1200 * p, 0.05, 0.12 * v, 0);
                this.osc('square', 1800 * p, 0.08, 0.12 * v, 0.05);
                break;
            case 'stairs':
                [330, 415, 494, 659].forEach((f, i) => {
                    this.osc('triangle', f * p, 0.3, 0.12 * v, i * 0.09);
                });
                break;
            case 'victory':
                [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
                    this.osc('triangle', f * p, 0.4, 0.16 * v, i * 0.13);
                });
                break;
            case 'gameover':
                [392, 370, 349, 311].forEach((f, i) => {
                    this.osc('sawtooth', f * p, 0.5, 0.12 * v, i * 0.22);
                });
                break;
            case 'poison':
                if (this.throttle('poison', 100)) return;
                this.noise(0.2, 0.1 * v, 1500, 0, 'bandpass', 600);
                break;
            case 'freeze':
                if (this.throttle('freeze', 100)) return;
                this.noise(0.15, 0.14 * v, 7000, 0, 'highpass', 3000);
                break;
            case 'stun':
                this.osc('square', 300 * p, 0.1, 0.16 * v, 0, 150);
                this.osc('square', 300 * p, 0.1, 0.16 * v, 0.15, 150);
                break;
            case 'splash':
                if (this.throttle('splash', 90)) return;
                this.noise(0.2, 0.18 * v, 1200, 0, 'bandpass', 400);
                break;
            case 'eat':
                this.noise(0.08, 0.14 * v, 900, 0, 'lowpass', 300);
                this.noise(0.08, 0.12 * v, 900, 0.12, 'lowpass', 300);
                break;
            case 'error':
                this.osc('square', 160 * p, 0.12, 0.12 * v, 0);
                break;
            case 'buy':
                this.osc('square', 1320 * p, 0.06, 0.1 * v, 0);
                this.osc('square', 1760 * p, 0.1, 0.1 * v, 0.05);
                break;
            case 'sell':
                this.osc('square', 1760 * p, 0.06, 0.1 * v, 0);
                this.osc('square', 1320 * p, 0.1, 0.1 * v, 0.05);
                break;
            case 'bossHit':
                if (this.throttle('bossHit', 70)) return;
                this.noise(0.12, 0.3 * v, 1500 * p, 0, 'lowpass', 250);
                this.osc('triangle', 140 * p, 0.1, 0.25 * v, 0, 60);
                break;
        }
    },

    // --------------------------------------------------------
    // Procedural ambient music
    // A slow, dark arpeggio in D minor with pad chords.
    // Intensity raises tempo and adds percussion layers.
    // --------------------------------------------------------
    startMusic(): void {
        if (!this.ctx || this.musicTimer !== null) return;
        const tick = () => {
            if (!this.ctx || !this.musicGain) return;
            if (this.muted || !this.settings.music) return;
            this.playMusicStep();
            this.musicStep++;
        };
        // Base step every 240ms; intensity shortens it
        const schedule = () => {
            const interval = this.musicIntensity > 0.5 ? 170 : 240;
            this.musicTimer = window.setTimeout(() => {
                tick();
                schedule();
            }, interval);
        };
        schedule();
    },

    playMusicStep(): void {
        if (!this.ctx || !this.musicGain) return;
        const step = this.musicStep;
        const intensity = this.musicIntensity;

        // D minor scale degrees (Hz): D2, F2, A2, C3, D3, F3, A3, C4, D4...
        const bassNotes = [73.42, 87.31, 110.0, 98.0]; // D2 F2 A2 G2
        const arpNotes = [293.66, 349.23, 440.0, 523.25, 587.33, 698.46, 880.0, 1046.5];
        const padChords = [
            [146.83, 220.0, 293.66],  // Dm
            [116.54, 174.61, 233.08], // Bb
            [130.81, 196.0, 261.63],  // C
            [110.0, 164.81, 220.0]    // Am
        ];

        const t = this.ctx.currentTime;
        const bar = Math.floor(step / 16) % 4;
        const posInBar = step % 16;

        // Bass note at bar start
        if (posInBar === 0) {
            this.musicOsc('sine', bassNotes[bar], 2.8, 0.22, t);
            this.musicOsc('triangle', bassNotes[bar] * 2, 2.8, 0.06, t);
        }

        // Pad chord at bar start (long, quiet)
        if (posInBar === 0) {
            for (const f of padChords[bar]) {
                this.musicOsc('sine', f, 3.6, 0.045, t);
            }
        }

        // Arpeggio pattern — sparse when calm, dense when intense
        const arpPattern = intensity > 0.5
            ? [0, 2, 4, 6, 4, 2, 0, 3, 5, 7, 5, 3, 4, 2, 6, 4]
            : [0, -1, 2, -1, 4, -1, 2, -1, 0, -1, 3, -1, 2, -1, 1, -1];
        const idx = arpPattern[posInBar];
        if (idx >= 0) {
            const f = arpNotes[idx] * (bar === 3 ? 0.89 : 1);
            this.musicOsc('triangle', f, 0.5, 0.07, t);
        }

        // Combat percussion: soft pulse on beats
        if (intensity > 0.5 && posInBar % 4 === 0) {
            this.musicNoise(0.08, 0.05, 300, t);
        }
        if (intensity > 0.5 && posInBar % 8 === 4) {
            this.musicNoise(0.05, 0.03, 5000, t, 'highpass');
        }

        // Occasional distant bell (calm mode)
        if (intensity <= 0.5 && step % 64 === 32) {
            this.musicOsc('sine', 587.33, 1.8, 0.05, t);
            this.musicOsc('sine', 880.0, 1.4, 0.03, t + 0.05);
        }
    },

    musicOsc(type: OscillatorType, freq: number, dur: number, vol: number, when: number): void {
        if (!this.ctx || !this.musicGain) return;
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(vol, when + dur * 0.15);
        g.gain.exponentialRampToValueAtTime(0.001, when + dur);
        o.connect(g);
        g.connect(this.musicGain);
        o.start(when);
        o.stop(when + dur + 0.05);
    },

    musicNoise(dur: number, vol: number, filterFreq: number, when: number, type: BiquadFilterType = 'lowpass'): void {
        if (!this.ctx || !this.musicGain) return;
        const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
        const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = filterFreq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, when);
        g.gain.exponentialRampToValueAtTime(0.001, when + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.musicGain);
        src.start(when);
    },

    setIntensity(v: number): void {
        this.musicIntensity = clamp(v, 0, 1);
    },
};
