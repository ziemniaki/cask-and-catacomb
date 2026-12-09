// Procedural Web Audio sound effects. No sound files are required.
export const SFX = {
  ctx: null,
  muted: false,
  init() {
    try {
      if (!this.ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (Audio) this.ctx = new Audio();
      }
      if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      // Gameplay is available in browsers without Web Audio.
    }
  },
  tone(type, f1, f2, duration, volume = 0.14, delay = 0) {
    if (this.muted || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f1), now);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },
  noise(duration, volume = 0.12, highpass = 500, lowpass = 4000, delay = 0) {
    if (this.muted || this.ctx?.state !== 'running') return;
    const now = this.ctx.currentTime + delay;
    const buffer = this.ctx.createBuffer(1, Math.max(1, Math.floor(this.ctx.sampleRate * duration)), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = highpass;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(hp).connect(lp).connect(gain).connect(this.ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  },
  sword() {
    this.noise(0.11, 0.13, 800, 3200);
    this.tone('triangle', 320, 120, 0.1, 0.09);
  },
  hammer() {
    this.noise(0.2, 0.19, 100, 1400);
    this.tone('triangle', 120, 35, 0.22, 0.19);
  },
  iceHammer() {
    this.noise(0.22, 0.2, 120, 1600);
    this.tone('triangle', 110, 35, 0.24, 0.2);
    this.tone('sine', 1650, 720, 0.28, 0.11, 0.02);
    this.noise(0.18, 0.08, 2800, 6500, 0.03);
  },
  ghostraffe() {
    this.tone('sine', 420, 780, 0.14, 0.09);
    this.tone('triangle', 680, 260, 0.16, 0.1, 0.05);
    this.noise(0.08, 0.1, 1400, 5200, 0.06);
  },
  grassWhip() {
    this.noise(0.09, 0.12, 1600, 6200);
    this.tone('triangle', 640, 1420, 0.08, 0.09);
    this.tone('sine', 1120, 520, 0.1, 0.07, 0.03);
  },
  crossbow() {
    this.noise(0.06, 0.12, 800, 3000);
    this.tone('triangle', 270, 95, 0.12, 0.1);
  },
  frost() {
    this.tone('sine', 1500, 620, 0.2, 0.1);
    this.noise(0.14, 0.06, 2500, 6000);
  },
  katana() {
    this.noise(0.08, 0.12, 1800, 7000);
    this.tone('sine', 1100, 420, 0.09, 0.11);
    this.tone('triangle', 1800, 900, 0.06, 0.06, 0.02);
  },
  flame() {
    this.noise(0.18, 0.15, 300, 1800);
    this.tone('sawtooth', 190, 70, 0.16, 0.1);
  },
  arrow() {
    this.tone('triangle', 740, 1320, 0.09, 0.1);
    this.tone('sine', 520, 980, 0.12, 0.07, 0.02);
  },
  colt() {
    this.noise(0.14, 0.22, 220, 5000);
    this.tone('sawtooth', 180, 42, 0.13, 0.18);
  },
  reload() {
    this.tone('square', 460, 620, 0.05, 0.07);
    this.tone('square', 640, 880, 0.06, 0.07, 0.07);
  },
  laser() {
    this.tone('sawtooth', 1200, 260, 0.14, 0.13);
    this.tone('sine', 1900, 480, 0.12, 0.1, 0.01);
  },
  overheat() {
    this.tone('square', 880, 440, 0.09, 0.14);
    this.tone('sawtooth', 140, 35, 0.35, 0.2, 0.05);
    this.noise(0.32, 0.22, 150, 1900, 0.05);
  },
  coin() {
    this.tone('square', 988, 988, 0.06, 0.08);
    this.tone('square', 1318, 1318, 0.11, 0.08, 0.055);
  },
  pickup() {
    this.tone('triangle', 440, 660, 0.08, 0.11);
    this.tone('triangle', 660, 880, 0.12, 0.11, 0.07);
  },
  catPurr() {
    this.tone('sine', 540, 760, 0.1, 0.09);
    this.tone('sine', 760, 620, 0.12, 0.08, 0.09);
    this.tone('triangle', 110, 95, 0.22, 0.07, 0.04);
  },
  hit() {
    this.noise(0.06, 0.12, 400, 2400);
    this.tone('square', 210, 95, 0.07, 0.1);
  },
  hurt() {
    this.tone('sawtooth', 180, 60, 0.2, 0.17);
    this.noise(0.14, 0.14, 100, 1200);
  },
  dash() {
    this.noise(0.1, 0.1, 900, 3800);
    this.tone('sine', 300, 560, 0.08, 0.07);
  },
  unlock() {
    this.tone('square', 330, 330, 0.09, 0.11);
    this.tone('square', 440, 440, 0.09, 0.11, 0.09);
    this.tone('square', 660, 660, 0.18, 0.12, 0.18);
  },
  stairs() {
    this.tone('triangle', 480, 240, 0.22, 0.12);
    this.tone('triangle', 320, 160, 0.25, 0.1, 0.12);
  },
  horror() {
    this.tone('sawtooth', 62, 44, 0.75, 0.14);
    this.tone('sine', 69, 49, 0.8, 0.13);
    this.tone('sine', 930, 880, 0.45, 0.04, 0.12);
  },
  smash() {
    this.noise(0.12, 0.16, 250, 2000);
    this.tone('square', 150, 60, 0.1, 0.1);
  },
  parry() {
    this.tone('triangle', 1250, 2100, 0.07, 0.11);
    this.noise(0.06, 0.1, 2200, 7500);
  },
  hexBlast() {
    this.noise(0.32, 0.24, 90, 1400);
    this.tone('sawtooth', 145, 34, 0.34, 0.2);
    this.tone('triangle', 90, 28, 0.38, 0.18, 0.03);
  },
  mineDrop() {
    this.tone('square', 340, 210, 0.06, 0.08);
    this.tone('sine', 780, 780, 0.04, 0.06, 0.05);
  },
  steal() {
    this.tone('triangle', 760, 280, 0.12, 0.13);
    this.tone('square', 520, 920, 0.08, 0.09, 0.06);
  },
  glitch() {
    this.noise(0.14, 0.15, 1800, 7200);
    this.tone('sawtooth', 520, 140, 0.12, 0.1);
    this.tone('square', 980, 310, 0.09, 0.08, 0.04);
  },
  grab() {
    this.noise(0.12, 0.16, 200, 1600);
    this.tone('square', 170, 90, 0.15, 0.13);
  },
  gravelordChime() {
    this.tone('sine', 55, 41.2, 1.4, 0.17);
    this.tone('triangle', 65.4, 49, 1.2, 0.10, 0.06);
    this.tone('sine', 82.4, 61.7, 1.4, 0.09, 0.12);
    this.tone('sine', 1568, 784, 0.7, 0.06, 0.15);
  },
  grateSlam(){this.noise(.10,.14,180,900);this.tone('square',110,62,.14,.12);},
  spikeSnap(){this.noise(.05,.09,1400,4200);this.tone('triangle',620,260,.06,.08);},
  aegisShatter(){this.tone('triangle',880,1320,.10,.12);this.tone('sine',660,440,.14,.10,.04);},
  portalWarp(){this.tone('sine',330,660,.14,.10);this.tone('triangle',495,990,.16,.09,.05);},
  plateClick(){this.noise(.03,.09,700,2200);this.tone('square',240,160,.04,.08);},
  dartFire(){this.noise(.05,.08,1200,4000);this.tone('sawtooth',780,320,.07,.08);},
  barkCrack(){this.noise(.08,.12,300,1400);this.tone('triangle',220,110,.12,.11);this.tone('sine',520,740,.10,.08,.06);},
  dewShatter(){this.tone('sine',1040,1560,.09,.11);this.tone('triangle',1320,660,.12,.09,.04);},
  pourSip(){this.tone('sine',280,140,.08,.10);this.tone('triangle',420,660,.12,.09,.07);},
  ratSqueak(){this.tone('sine',1200,1750,.06,.08);this.tone('sine',1650,1100,.05,.07,.05);},
  caskJolt(){this.noise(.05,.08,400,1400);this.tone('square',190,120,.07,.08);},
  grudgeClaim(){this.tone('sawtooth',140,196,.18,.10);this.tone('triangle',520,780,.12,.09,.06);},
  jackpotSave() {
    this.tone('triangle', 660, 880, 0.07, 0.12);
    this.tone('sine', 990, 1320, 0.12, 0.11, 0.06);
  },
  invaderArrival() {
    this.tone('triangle', 660, 165, 0.65, 0.12);
    this.tone('sine', 82, 41, 0.9, 0.12);
    this.tone('sine', 440, 110, 0.55, 0.08, 0.12);
  },
  soulAbsorb() {
    this.tone('sine', 330, 440, 0.38, 0.10);
    this.tone('triangle', 550, 660, 0.42, 0.07, 0.08);
    this.tone('sine', 825, 880, 0.48, 0.06, 0.14);
  },
  cudSpit() { this.tone('sine',240,620,0.09,0.10);this.noise(0.07,0.09,1000,3800); },
  gulp() { this.tone('triangle',520,180,0.09,0.11);this.tone('sawtooth',130,82,0.18,0.09,0.09); },
  tungSummon() {
    this.tone('triangle',460,290,0.055,0.12,0);
    this.tone('triangle',510,310,0.055,0.12,0.07);
    this.tone('triangle',560,330,0.07,0.13,0.14);
  },
  tungBonk() { this.tone('triangle',390,170,0.08,0.11);this.noise(0.05,0.08,900,3400); },
  rollerBounce() { this.tone('triangle', 260, 420, 0.06, 0.08); this.noise(0.04, 0.06, 1200, 4000); },
  achievement() { this.tone('sine', 660, 880, 0.12, 0.035); this.tone('triangle', 990, 1320, 0.14, 0.025, 0.08); },
  gravelordCharge() {
    this.tone('triangle', 52, 180, 0.75, 0.10);
    this.tone('sine', 82, 240, 0.65, 0.07, 0.08);
  },
  gravelordBeam() {
    this.noise(0.45, 0.16, 1100, 5400);
    this.tone('sawtooth', 210, 48, 0.32, 0.10);
  },
  gravelordRoar() {
    this.noise(0.7, 0.23, 45, 1000);
    this.tone('sawtooth', 82, 28, 0.8, 0.17);
  },
  diamond() {
    this.tone('sine', 1760, 2640, 0.13, 0.11);
    this.tone('triangle', 2640, 3520, 0.16, 0.07, 0.04);
  },
  royalChord() {
    for(const [index,note] of [523.25,659.25,783.99,1046.5].entries())this.tone('triangle',note,note,0.3,0.09,index*.045);
    this.tone('sine',1568,2093,0.3,0.06,0.1);
  },
  ventHiss() { this.noise(0.13,0.05,1000,4000); },
  victory() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((note, index) => this.tone('square', note, note, index === 5 ? 0.45 : 0.13, 0.11, index * 0.12));
  }
};
