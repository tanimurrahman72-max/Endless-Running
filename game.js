/* ============================================================
   NEON DASH — game.js
   Endless Runner | Phaser 3 | Mobile + WebView + Facebook IG
   ============================================================
   
   SETUP INSTRUCTIONS:
   1. Host on any static web server (Apache, Nginx, GitHub Pages)
   2. For Android APK: use Capacitor or Cordova to wrap index.html
   3. Replace ADMOB_* placeholders with real Ad Unit IDs
   4. Replace FACEBOOK_APP_ID with your FB Instant Games ID
   
   APK CONVERSION (Capacitor):
     npm install -g @capacitor/cli
     npx cap init "Neon Dash" com.yourdomain.neondash
     npx cap add android
     npx cap sync
     npx cap open android  (then build APK in Android Studio)
   ============================================================ */

'use strict';

// ─────────────────────────────────────────────
// GLOBAL CONFIG
// ─────────────────────────────────────────────
const CFG = {
  WIDTH:  480,
  HEIGHT: 854,
  LANES:  [-120, 0, 120],   // x offsets from center
  BASE_SPEED:    4,
  MAX_SPEED:     14,
  SPEED_INC:     0.0008,
  JUMP_VEL:     -18,
  GRAVITY:       0.7,
  COIN_VAL:      1,
  POWERUP_DUR:   5000,       // ms
  COMBO_TIMEOUT: 3000,       // ms

  // AdMob IDs (replace with real ones)
  ADMOB_BANNER:       'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  ADMOB_INTERSTITIAL: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
  ADMOB_REWARDED:     'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',

  // Facebook Instant Games App ID
  FACEBOOK_APP_ID: 'XXXXXXXXXXXXXXXX',

  COLORS: {
    BG_TOP:    0x05050f,
    BG_BOT:    0x0a0a2a,
    LANE:      0x1a1a3a,
    LANE_EDGE: 0x00f5ff,
    NEON_C:    0x00f5ff,
    NEON_P:    0xff0080,
    NEON_Y:    0xffe600,
    NEON_G:    0x00ff88,
    NEON_PU:   0xb400ff,
    COIN:      0xffe600,
    DANGER:    0xff3300,
    SHIELD:    0x00f5ff,
    WHITE:     0xffffff,
    DARK:      0x111122,
  }
};

// ─────────────────────────────────────────────
// LOCAL STORAGE HELPERS
// ─────────────────────────────────────────────
const Store = {
  get(k, def) {
    try { const v = localStorage.getItem('nd_' + k); return v !== null ? JSON.parse(v) : def; }
    catch { return def; }
  },
  set(k, v) {
    try { localStorage.setItem('nd_' + k, JSON.stringify(v)); } catch {}
  },
  getCoins()    { return this.get('coins', 0); },
  addCoins(n)   { this.set('coins', this.getCoins() + n); },
  spendCoins(n) { const c = this.getCoins(); if (c >= n) { this.set('coins', c - n); return true; } return false; },
  getHiScore()  { return this.get('hiscore', 0); },
  setHiScore(n) { if (n > this.getHiScore()) this.set('hiscore', n); },
  getCharacter(){ return this.get('char', 0); },
  setCharacter(i){ this.set('char', i); },
  getUnlocked() { return this.get('unlocked', [0]); },
  unlockChar(i) { const u = this.getUnlocked(); if (!u.includes(i)) { u.push(i); this.set('unlocked', u); } },
  getDailyTs()  { return this.get('daily_ts', 0); },
  setDailyTs()  { this.set('daily_ts', Date.now()); },
  getMissions() { return this.get('missions', {}); },
  setMissions(m){ this.set('missions', m); },
  getMute()     { return this.get('mute', false); },
  setMute(v)    { this.set('mute', v); },
  getAchievements(){ return this.get('ach', {}); },
  setAchievement(k){ const a = this.getAchievements(); a[k]=true; this.set('ach', a); },
  getLoginStreak(){ return this.get('streak', 0); },
  setLoginStreak(n){ this.set('streak', n); },
  getLastLogin()  { return this.get('last_login', 0); },
  setLastLogin()  { this.set('last_login', Date.now()); },
};

// ─────────────────────────────────────────────
// BOOT SCREEN PROGRESS ANIMATION
// ─────────────────────────────────────────────
let _bootProgress = 0;
function animateBoot(pct) {
  const bar = document.getElementById('boot-bar');
  const txt = document.getElementById('boot-pct');
  if (bar) bar.style.width = pct + '%';
  if (txt) txt.textContent = Math.floor(pct) + '%';
}
function hideBoot() {
  const el = document.getElementById('boot-screen');
  if (el) { el.classList.add('fade-out'); setTimeout(() => el.remove(), 900); }
}

// ─────────────────────────────────────────────
// AUDIO MANAGER (Web Audio API synth — no files needed)
// ─────────────────────────────────────────────
const Audio = {
  ctx: null, muted: false, bgNode: null,
  init() {
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
    this.muted = Store.getMute();
  },
  _osc(freq, type, dur, vol=0.3, start=0) {
    if (!this.ctx || this.muted) return;
    try {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, this.ctx.currentTime + start);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + start + dur);
      g.connect(this.ctx.destination);
      const o = this.ctx.createOscillator();
      o.type = type; o.frequency.value = freq;
      o.connect(g);
      o.start(this.ctx.currentTime + start);
      o.stop(this.ctx.currentTime + start + dur + 0.05);
    } catch {}
  },
  _noise(dur, vol=0.15) {
    if (!this.ctx || this.muted) return;
    try {
      const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain(); g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      src.connect(g); g.connect(this.ctx.destination);
      src.start(); src.stop(this.ctx.currentTime + dur + 0.05);
    } catch {}
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  coin()   { this._osc(880,'sine',0.1,0.2); this._osc(1320,'sine',0.1,0.15,0.06); },
  jump()   { const o=this._osc; this._osc(330,'triangle',0.2,0.25); this._osc(440,'triangle',0.15,0.2,0.1); },
  slide()  { this._osc(200,'sawtooth',0.15,0.2); },
  crash()  { this._noise(0.4,0.3); this._osc(80,'sine',0.4,0.3); },
  powerup(){ [440,550,660,880].forEach((f,i)=>this._osc(f,'triangle',0.12,0.25,i*0.07)); },
  button() { this._osc(440,'sine',0.08,0.15); },
  combo()  { this._osc(660,'triangle',0.05,0.2); this._osc(880,'triangle',0.05,0.2,0.06); },
  startBG() {
    if (!this.ctx || this.muted || this.bgNode) return;
    // Synthesized pulsing bass loop
    const loop = () => {
      if (this.muted) return;
      [60, 60, 67, 65].forEach((note, i) => {
        const freq = 55 * Math.pow(2, note/12);
        this._osc(freq, 'sawtooth', 0.38, 0.08, i * 0.5);
        this._osc(freq*2, 'square', 0.2, 0.04, i * 0.5 + 0.25);
      });
      this.bgNode = setTimeout(loop, 2000);
    };
    loop();
  },
  stopBG() { if (this.bgNode) { clearTimeout(this.bgNode); this.bgNode = null; } },
  toggleMute() { this.muted = !this.muted; Store.setMute(this.muted); if (this.muted) this.stopBG(); else this.startBG(); return this.muted; },
};

// ─────────────────────────────────────────────
// CHARACTERS CONFIG
// ─────────────────────────────────────────────
const CHARACTERS = [
  { name: 'CYPHER',  cost: 0,    color: 0x00f5ff, glow: 0x00f5ff, bodyColor: 0x0066ff },
  { name: 'VIPER',   cost: 500,  color: 0xff0080, glow: 0xff0080, bodyColor: 0x880044 },
  { name: 'BLAZE',   cost: 1000, color: 0xffe600, glow: 0xffaa00, bodyColor: 0xff6600 },
  { name: 'PHANTOM', cost: 2000, color: 0xb400ff, glow: 0x8800cc, bodyColor: 0x440077 },
  { name: 'APEX',    cost: 3500, color: 0x00ff88, glow: 0x00cc66, bodyColor: 0x006644 },
];

// ─────────────────────────────────────────────
// POWER-UPS CONFIG
// ─────────────────────────────────────────────
const POWERUPS = [
  { key: 'magnet',  label: 'MAGNET',       color: 0xff0080, icon: '🧲' },
  { key: 'shield',  label: 'SHIELD',       color: 0x00f5ff, icon: '🛡' },
  { key: 'boost',   label: 'SPEED BOOST',  color: 0xffe600, icon: '⚡' },
  { key: 'x2',      label: 'DOUBLE COINS', color: 0x00ff88, icon: '×2' },
  { key: 'slow',    label: 'SLOW MOTION',  color: 0xb400ff, icon: '⏱' },
];

// ─────────────────────────────────────────────
// DAILY MISSIONS
// ─────────────────────────────────────────────
function generateMissions() {
  const pool = [
    { id:'run500',   desc:'Run 500m',        target:500,  reward:50,  type:'distance' },
    { id:'run1000',  desc:'Run 1000m',       target:1000, reward:100, type:'distance' },
    { id:'coins50',  desc:'Collect 50 coins',target:50,   reward:75,  type:'coins' },
    { id:'coins100', desc:'Collect 100 coins',target:100, reward:150, type:'coins' },
    { id:'nocrash',  desc:'Run without crash',target:1,   reward:200, type:'nocrash' },
    { id:'score5k',  desc:'Score 5000',      target:5000, reward:100, type:'score' },
    { id:'powerup3', desc:'Use 3 power-ups', target:3,    reward:80,  type:'powerup' },
    { id:'jump20',   desc:'Jump 20 times',   target:20,   reward:60,  type:'jumps' },
  ];
  // Pick 3 random missions
  const shuffled = pool.sort(() => Math.random()-0.5).slice(0,3);
  const result = {};
  shuffled.forEach(m => { result[m.id] = { ...m, progress:0, done:false }; });
  return result;
}

// ─────────────────────────────────────────────
// ACHIEVEMENTS
// ─────────────────────────────────────────────
const ACHIEVEMENTS = [
  { key:'first_run',  label:'First Steps',    desc:'Complete your first run',    icon:'🏃' },
  { key:'score10k',   label:'Score Master',   desc:'Reach score 10,000',         icon:'⭐' },
  { key:'score50k',   label:'Neon Legend',    desc:'Reach score 50,000',         icon:'🌟' },
  { key:'coins1000',  label:'Coin Hoarder',   desc:'Collect 1000 total coins',   icon:'💰' },
  { key:'no_hit',     label:'Untouchable',    desc:'Run 1000m without crashing', icon:'🛡' },
  { key:'all_chars',  label:'Collector',      desc:'Unlock all characters',      icon:'👥' },
  { key:'streak7',    label:'Dedicated',      desc:'7-day login streak',         icon:'🔥' },
];

// ─────────────────────────────────────────────
// ░░░ SCENE: BOOT ░░░
// ─────────────────────────────────────────────
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    // Simulate load progress for boot bar
    let p = 0;
    const iv = setInterval(() => {
      p += Math.random() * 15 + 5;
      if (p >= 100) { p = 100; clearInterval(iv); }
      animateBoot(p);
    }, 80);
    this.time.delayedCall(1200, () => {
      hideBoot();
      this.scene.start('MainMenu');
    });
  }
  create() {
    Audio.init();
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: MAIN MENU ░░░
// ─────────────────────────────────────────────
class MainMenuScene extends Phaser.Scene {
  constructor() { super('MainMenu'); }

  create() {
    Audio.resume();
    Audio.startBG();
    this._checkDailyReward();
    this._checkStreak();
    this._buildUI();
    this._startParticles();
  }

  _checkDailyReward() {
    const last = Store.getDailyTs();
    const now  = Date.now();
    if (now - last > 86400000) {  // 24h
      Store.setDailyTs();
      this._showDailyReward();
    }
  }

  _checkStreak() {
    const last = Store.getLastLogin();
    const now  = Date.now();
    let streak = Store.getLoginStreak();
    if (now - last > 86400000 && now - last < 172800000) streak++;
    else if (now - last >= 172800000) streak = 1;
    else if (last === 0) streak = 1;
    Store.setLoginStreak(streak);
    Store.setLastLogin();
    if (streak >= 7) { Store.setAchievement('streak7'); }
  }

  _showDailyReward() {
    // Show popup after short delay
    this.time.delayedCall(600, () => this.scene.launch('DailyReward'));
  }

  _buildUI() {
    const W = CFG.WIDTH, H = CFG.HEIGHT, cx = W/2;

    // Animated background
    this._bg = this.add.graphics();
    this._drawBG();

    // Grid lines
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x00f5ff, 0.07);
    for (let y = 0; y < H; y += 40) grid.lineBetween(0, y, W, y);
    for (let x = 0; x < W; x += 40) grid.lineBetween(x, 0, x, H);

    // Title glow effect
    const glowTxt = this.add.text(cx, 200, 'NEON DASH', {
      fontFamily:'Orbitron', fontSize:'52px', fontStyle:'900',
      color:'#00f5ff', stroke:'#000', strokeThickness:6,
    }).setOrigin(0.5).setAlpha(0.15).setBlendMode(Phaser.BlendModes.ADD);

    const titleTxt = this.add.text(cx, 200, 'NEON DASH', {
      fontFamily:'Orbitron', fontSize:'52px', fontStyle:'900',
      color:'#ffffff', stroke:'#00f5ff', strokeThickness:3,
    }).setOrigin(0.5);

    this.tweens.add({ targets:[titleTxt, glowTxt], y:196, duration:1800, yoyo:true, repeat:-1, ease:'Sine.InOut' });

    const subtitle = this.add.text(cx, 255, 'ENDLESS RUNNER', {
      fontFamily:'Rajdhani', fontSize:'16px', color:'#ff0080',
      letterSpacing:8, fontStyle:'600',
    }).setOrigin(0.5);

    // Stats bar
    const coins = Store.getCoins();
    const hi    = Store.getHiScore();
    const statsBg = this.add.rectangle(cx, 310, 340, 50, 0x0a0a1e, 0.9).setStrokeStyle(1, 0x00f5ff, 0.4);
    this.add.text(cx - 80, 310, `💰 ${coins}`, { fontFamily:'Rajdhani', fontSize:'18px', color:'#ffe600', fontStyle:'700' }).setOrigin(0.5);
    this.add.text(cx + 80, 310, `⭐ ${hi}`,    { fontFamily:'Rajdhani', fontSize:'18px', color:'#00ff88', fontStyle:'700' }).setOrigin(0.5);

    // Buttons
    this._makeBtn(cx, 420, 'PLAY', 0x00f5ff, 0x0066aa, () => {
      Audio.button(); Audio.stopBG();
      this.cameras.main.fadeOut(300, 5, 5, 15);
      this.time.delayedCall(300, () => this.scene.start('Game'));
    }, 200, 56, '28px');

    this._makeBtn(cx, 500, 'CHARACTERS', 0xff0080, 0x550033, () => {
      Audio.button(); this.scene.launch('CharSelect');
    }, 200, 48, '20px');

    this._makeBtn(cx, 565, 'MISSIONS', 0xffe600, 0x554400, () => {
      Audio.button(); this.scene.launch('Missions');
    }, 200, 48, '20px');

    this._makeBtn(cx, 630, 'ACHIEVEMENTS', 0xb400ff, 0x330055, () => {
      Audio.button(); this.scene.launch('Achievements');
    }, 200, 48, '20px');

    // Bottom nav
    this._makeSmallBtn(60,  790, '⚙', 0x444466, () => { Audio.button(); this.scene.launch('Settings'); });
    this._makeSmallBtn(cx,  790, '🏆', 0x554400, () => { Audio.button(); this.scene.launch('Leaderboard'); });
    this._makeSmallBtn(W-60,790, '📤', 0x445566, () => { Audio.button(); this._share(); });

    // Version
    this.add.text(cx, H-16, 'v1.0.0 | NEON DASH', {
      fontFamily:'Rajdhani', fontSize:'11px', color:'rgba(255,255,255,0.2)', letterSpacing:2
    }).setOrigin(0.5);

    this.cameras.main.fadeIn(400, 5, 5, 15);
  }

  _drawBG() {
    const g = this._bg, W = CFG.WIDTH, H = CFG.HEIGHT;
    g.clear();
    // Dark gradient base
    for (let y = 0; y < H; y++) {
      const t = y/H;
      const r = Math.floor(5 + t*10), gb = Math.floor(5 + t*5), b = Math.floor(15 + t*30);
      g.fillStyle(Phaser.Display.Color.GetColor(r,gb,b), 1);
      g.fillRect(0, y, W, 1);
    }
    // Horizon glow
    g.fillStyle(0x00f5ff, 0.04);
    g.fillEllipse(W/2, H*0.6, W*1.5, 200);
    g.fillStyle(0xff0080, 0.03);
    g.fillEllipse(W/2, H*0.65, W, 160);
  }

  _startParticles() {
    // Floating neon particles
    const colors = [0x00f5ff, 0xff0080, 0xffe600, 0x00ff88, 0xb400ff];
    for (let i = 0; i < 20; i++) {
      const x = Phaser.Math.Between(0, CFG.WIDTH);
      const y = Phaser.Math.Between(0, CFG.HEIGHT);
      const c = colors[i % colors.length];
      const sz = Phaser.Math.FloatBetween(1.5, 4);
      const p = this.add.circle(x, y, sz, c, 0.6);
      this.tweens.add({
        targets: p,
        x: x + Phaser.Math.Between(-60, 60),
        y: y - Phaser.Math.Between(40, 120),
        alpha: { from:0.6, to:0 },
        scaleX: 0.2, scaleY: 0.2,
        duration: Phaser.Math.Between(2000, 5000),
        repeat: -1,
        repeatDelay: Phaser.Math.Between(0, 3000),
        ease: 'Sine.InOut',
        onRepeat: (tw, t) => { t.x = Phaser.Math.Between(0, CFG.WIDTH); t.y = Phaser.Math.Between(CFG.HEIGHT/2, CFG.HEIGHT); t.alpha = 0.6; t.scaleX = 1; t.scaleY = 1; }
      });
    }
  }

  _makeBtn(x, y, label, colorBorder, colorFill, cb, w=180, h=50, fs='22px') {
    const bg = this.add.rectangle(x, y, w, h, colorFill, 0.9)
      .setStrokeStyle(2, colorBorder, 1)
      .setInteractive({ useHandCursor:true });
    this.add.text(x, y, label, {
      fontFamily:'Orbitron', fontSize:fs, color:'#ffffff', fontStyle:'700'
    }).setOrigin(0.5);
    bg.on('pointerdown', () => { bg.setScale(0.95); cb(); });
    bg.on('pointerup',   () => bg.setScale(1));
    bg.on('pointerover', () => bg.setFillStyle(colorBorder, 0.3));
    bg.on('pointerout',  () => { bg.setFillStyle(colorFill, 0.9); bg.setScale(1); });
    // Pulse glow
    const glow = this.add.rectangle(x, y, w+4, h+4, colorBorder, 0).setDepth(-1);
    this.tweens.add({ targets:glow, alpha:{ from:0, to:0.15 }, duration:1000, yoyo:true, repeat:-1 });
    return bg;
  }

  _makeSmallBtn(x, y, icon, color, cb) {
    const bg = this.add.circle(x, y, 26, color, 0.85)
      .setStrokeStyle(2, 0x00f5ff, 0.5)
      .setInteractive({ useHandCursor:true });
    this.add.text(x, y, icon, { fontSize:'20px' }).setOrigin(0.5);
    bg.on('pointerdown', () => { bg.setScale(0.9); cb(); });
    bg.on('pointerup',   () => bg.setScale(1));
    return bg;
  }

  _share() {
    const score = Store.getHiScore();
    const text  = `I scored ${score} in NEON DASH! Can you beat me? 🎮`;
    if (navigator.share) {
      navigator.share({ title:'NEON DASH', text, url: location.href });
    } else {
      // Facebook Instant Games share
      if (typeof FBInstant !== 'undefined') {
        FBInstant.shareAsync({ intent:'SHARE', text });
      } else {
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
      }
    }
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: GAME ░░░
// ─────────────────────────────────────────────
class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }

  create() {
    this._reset();
    this._buildWorld();
    this._buildPlayer();
    this._buildUI();
    this._setupInput();
    Audio.resume();
    Audio.startBG();
    this.cameras.main.fadeIn(300);
  }

  _reset() {
    this.speed       = CFG.BASE_SPEED;
    this.distance    = 0;
    this.score       = 0;
    this.sessionCoins= 0;
    this.combo       = 1;
    this.comboTimer  = 0;
    this.lane        = 1;            // 0=left,1=center,2=right
    this.targetX     = CFG.WIDTH/2 + CFG.LANES[1];
    this.isJumping   = false;
    this.isSliding   = false;
    this.isDead      = false;
    this.isShielded  = false;
    this.isMagnet    = false;
    this.isX2        = false;
    this.isSlow      = false;
    this.isBoost      = false;
    this.powerTimers = {};
    this.jumpVel     = 0;
    this.playerY     = 0;  // offset from ground
    this.groundY     = CFG.HEIGHT - 160;
    this.obstaclePool= [];
    this.coinPool    = [];
    this.powerupPool = [];
    this.bgLayers    = [];
    this.spawnTimer  = 0;
    this.coinTimer   = 0;
    this.powerTimer  = 0;
    this.hitFlash    = false;
    this.jumpCount   = 0;
    this.powerupUsed = 0;
    this.nocrash     = true;
    this.missionsData= Store.getMissions();
    if (!Object.keys(this.missionsData).length) {
      this.missionsData = generateMissions();
      Store.setMissions(this.missionsData);
    }
    this.charIdx = Store.getCharacter();
    this.charCfg = CHARACTERS[this.charIdx];
    this.reviveUsed = false;
    this.particles = [];
  }

  _buildWorld() {
    const W = CFG.WIDTH, H = CFG.HEIGHT;

    // Sky gradient
    this.bgGfx = this.add.graphics();
    this._drawSky();

    // Stars
    this.stars = [];
    for (let i = 0; i < 60; i++) {
      const s = this.add.circle(
        Phaser.Math.Between(0,W), Phaser.Math.Between(0, H*0.55),
        Phaser.Math.FloatBetween(0.5,2), 0xffffff, Phaser.Math.FloatBetween(0.2,0.8)
      );
      this.stars.push(s);
      this.tweens.add({ targets:s, alpha:{from:s.alpha*0.3, to:s.alpha}, duration:Phaser.Math.Between(800,2500), yoyo:true, repeat:-1 });
    }

    // City silhouette layers
    this.cityGfx = [];
    for (let layer = 0; layer < 3; layer++) {
      const g = this.add.graphics();
      this.cityGfx.push(g);
      this._drawCity(g, layer);
    }

    // Ground track
    this.trackGfx = this.add.graphics();
    this._drawTrack();

    // Scanline overlay
    const scan = this.add.graphics();
    for (let y = 0; y < H; y += 4) {
      scan.fillStyle(0x000000, 0.04);
      scan.fillRect(0, y, W, 1);
    }
    scan.setDepth(100);
  }

  _drawSky() {
    const g = this.bgGfx, W = CFG.WIDTH, H = CFG.HEIGHT;
    g.clear();
    for (let y = 0; y < H; y++) {
      const t = y/H;
      const r = Math.floor(5  + t * 8),
            gv= Math.floor(2  + t * 4),
            b = Math.floor(20 + t * 30);
      g.fillStyle(Phaser.Display.Color.GetColor(r,gv,b));
      g.fillRect(0, y, W, 1);
    }
    // Horizon glow
    g.fillStyle(0x00f5ff, 0.06); g.fillEllipse(W/2, this.groundY+20, W*2, 120);
    g.fillStyle(0xff0080, 0.04); g.fillEllipse(W/2, this.groundY+30, W, 80);
  }

  _drawCity(g, layer) {
    const W = CFG.WIDTH;
    const baseY = this.groundY - [60,100,150][layer];
    const alpha  = [0.5, 0.35, 0.2][layer];
    const color  = [0x112244, 0x0d1f33, 0x091522][layer];
    g.clear();
    g.fillStyle(color, alpha);
    const seed = layer * 9999;
    for (let x = -20; x < W + 20; x += Phaser.Math.Between(20, 50)) {
      const w = Phaser.Math.Between(18, 40);
      const h = Phaser.Math.Between(40, 120);
      g.fillRect(x, baseY - h, w, h + 10);
      // Windows
      g.fillStyle(0xffeebb, 0.15 + layer * 0.05);
      for (let wy = baseY - h + 8; wy < baseY; wy += 12) {
        for (let wx = x + 4; wx < x + w - 4; wx += 8) {
          if (Math.random() > 0.5) g.fillRect(wx, wy, 4, 6);
        }
      }
      g.fillStyle(color, alpha);
    }
    // Neon signs
    const neonColors = [0x00f5ff, 0xff0080, 0xffe600];
    neonColors.forEach((c, i) => {
      const nx = Phaser.Math.Between(20, W-20);
      g.lineStyle(2, c, 0.6);
      g.strokeRect(nx, baseY - Phaser.Math.Between(20,60), Phaser.Math.Between(20,40), 8);
    });
  }

  _drawTrack() {
    const g = this.trackGfx, W = CFG.WIDTH, H = CFG.HEIGHT;
    g.clear();
    const trackTop = this.groundY;
    // Track base
    g.fillStyle(0x0d0d22, 1);
    g.fillRect(0, trackTop, W, H - trackTop);
    // Lane dividers
    for (let i = 0; i <= 3; i++) {
      const x = W/2 - 180 + i * 120;
      if (i === 0 || i === 3) {
        g.lineStyle(3, 0x00f5ff, 0.8);
      } else {
        g.lineStyle(1, 0x00f5ff, 0.25);
      }
      g.lineBetween(x, trackTop, x, H);
    }
    // Ground glow
    g.lineStyle(4, 0x00f5ff, 0.4);
    g.lineBetween(0, trackTop, W, trackTop);
    // Track pattern
    g.lineStyle(1, 0x00f5ff, 0.08);
    for (let y = trackTop + 20; y < H; y += 30) {
      g.lineBetween(0, y, W, y);
    }
  }

  _buildPlayer() {
    const c = this.charCfg;
    this.playerContainer = this.add.container(CFG.WIDTH/2 + CFG.LANES[1], this.groundY);
    this.playerContainer.setDepth(10);

    // Shadow
    this.playerShadow = this.add.ellipse(0, 8, 50, 12, 0x000000, 0.4);
    this.playerContainer.add(this.playerShadow);

    // Glow
    this.playerGlow = this.add.circle(0, -30, 32, c.glow, 0.15);
    this.playerContainer.add(this.playerGlow);

    // Body (stylized runner)
    this.playerGfx = this.add.graphics();
    this.playerContainer.add(this.playerGfx);
    this._drawPlayer('run');

    // Shield ring
    this.shieldRing = this.add.circle(0, -30, 38, c.color, 0).setStrokeStyle(3, c.color, 0);
    this.playerContainer.add(this.shieldRing);

    // Animate
    this._animTimer = 0;
    this._animFrame = 0;
  }

  _drawPlayer(state, frame=0) {
    const g = this.playerGfx, c = this.charCfg;
    g.clear();

    const bodyColor = c.bodyColor;
    const accentColor = c.color;

    if (state === 'slide') {
      // Crouched
      g.fillStyle(bodyColor);    g.fillRoundedRect(-14,-22,28,22,6);
      g.fillStyle(accentColor,0.9); g.fillRect(-14,-26,28,6);
      g.fillStyle(0xffffff);     g.fillCircle(0,-28,8);
      g.fillStyle(accentColor);  g.fillCircle(3,-26,4);
    } else {
      // Leg animation
      const legSwing = state === 'jump' ? 0 : Math.sin(frame * 0.4) * 10;
      // Legs
      g.fillStyle(bodyColor);
      g.fillRect(-8, 0, 7, 20 + legSwing);
      g.fillRect( 2, 0, 7, 20 - legSwing);
      // Body
      g.fillStyle(bodyColor);    g.fillRoundedRect(-14,-40,28,42,6);
      g.fillStyle(accentColor,0.9); g.fillRect(-14,-44,28,7);
      // Arm swing
      const armSwing = state === 'jump' ? -15 : Math.sin(frame * 0.4 + Math.PI) * 12;
      g.fillStyle(bodyColor);
      g.fillRoundedRect(-20,-35,8,18+armSwing,4);
      g.fillRoundedRect( 12,-35,8,18-armSwing,4);
      // Head
      g.fillStyle(0xffffff);     g.fillCircle(0,-48,12);
      g.fillStyle(accentColor);  g.fillCircle(4,-45,6);
      // Visor
      g.fillStyle(accentColor,0.6); g.fillRect(-10,-53,20,5);
      // Feet
      g.fillStyle(accentColor);
      g.fillRect(-10, 18+legSwing, 12, 6);
      g.fillRect(  2, 18-legSwing, 12, 6);
    }
  }

  _buildUI() {
    const W = CFG.WIDTH, uiDepth = 50;

    // Score
    this.scoreTxt = this.add.text(W/2, 30, '0', {
      fontFamily:'Orbitron', fontSize:'32px', color:'#ffffff', fontStyle:'900',
      stroke:'#00f5ff', strokeThickness:2
    }).setOrigin(0.5).setDepth(uiDepth);

    // Distance
    this.distTxt = this.add.text(W/2, 68, '0m', {
      fontFamily:'Rajdhani', fontSize:'16px', color:'#00f5ff', fontStyle:'700', letterSpacing:2
    }).setOrigin(0.5).setDepth(uiDepth);

    // Coins
    this.coinTxt = this.add.text(16, 30, '💰 0', {
      fontFamily:'Rajdhani', fontSize:'18px', color:'#ffe600', fontStyle:'700'
    }).setOrigin(0,0.5).setDepth(uiDepth);

    // Combo
    this.comboTxt = this.add.text(W-16, 30, '', {
      fontFamily:'Orbitron', fontSize:'18px', color:'#ff0080', fontStyle:'700'
    }).setOrigin(1,0.5).setDepth(uiDepth);

    // Power-up bar
    this.powerBar = this.add.container(0, 90).setDepth(uiDepth);

    // Pause button
    const pauseBtn = this.add.circle(W-30, 30, 20, 0x111133, 0.85)
      .setStrokeStyle(1, 0x00f5ff, 0.5).setInteractive().setDepth(uiDepth);
    this.add.text(W-30, 30, '⏸', { fontSize:'14px' }).setOrigin(0.5).setDepth(uiDepth+1);
    pauseBtn.on('pointerdown', () => { Audio.button(); this._pause(); });

    // Mute button
    const muteBtn = this.add.circle(W-30, 62, 20, 0x111133, 0.85)
      .setStrokeStyle(1, 0x00f5ff, 0.5).setInteractive().setDepth(uiDepth);
    this.muteTxt = this.add.text(W-30, 62, Audio.muted?'🔇':'🔊', { fontSize:'14px' }).setOrigin(0.5).setDepth(uiDepth+1);
    muteBtn.on('pointerdown', () => {
      const m = Audio.toggleMute();
      this.muteTxt.setText(m ? '🔇' : '🔊');
    });

    // Swipe hint (fades out)
    this.hintTxt = this.add.text(W/2, CFG.HEIGHT - 80, 'SWIPE TO MOVE', {
      fontFamily:'Rajdhani', fontSize:'14px', color:'rgba(255,255,255,0.4)', letterSpacing:4
    }).setOrigin(0.5).setDepth(uiDepth);
    this.time.delayedCall(3000, () => { this.tweens.add({ targets:this.hintTxt, alpha:0, duration:800 }); });
  }

  _setupInput() {
    const W = CFG.WIDTH, H = CFG.HEIGHT;

    // Keyboard (desktop)
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D,SPACE');
    this._kDown = {};
    this.input.keyboard.on('keydown', e => {
      if (this._kDown[e.code]) return;
      this._kDown[e.code] = true;
      if ((e.code==='ArrowLeft'||e.code==='KeyA')  && !this.isDead) this._moveLeft();
      if ((e.code==='ArrowRight'||e.code==='KeyD') && !this.isDead) this._moveRight();
      if ((e.code==='ArrowUp'||e.code==='KeyW'||e.code==='Space') && !this.isDead) this._jump();
      if ((e.code==='ArrowDown'||e.code==='KeyS') && !this.isDead) this._slide();
      if (e.code==='Escape') this._pause();
    });
    this.input.keyboard.on('keyup', e => { delete this._kDown[e.code]; });

    // Touch swipe
    let sx=0, sy=0, st=0;
    this.input.on('pointerdown', p => { sx=p.x; sy=p.y; st=Date.now(); });
    this.input.on('pointerup', p => {
      if (this.isDead) return;
      const dx=p.x-sx, dy=p.y-sy, dt=Date.now()-st;
      if (dt > 500) return;  // too slow
      if (Math.abs(dx) < 20 && Math.abs(dy) < 20) return;  // tap, not swipe
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > 0) this._moveRight(); else this._moveLeft();
      } else {
        if (dy < 0) this._jump(); else this._slide();
      }
    });
  }

  _moveLeft()  { if (this.lane > 0) { this.lane--; this._updateTargetX(); } }
  _moveRight() { if (this.lane < 2) { this.lane++; this._updateTargetX(); } }
  _updateTargetX() { this.targetX = CFG.WIDTH/2 + CFG.LANES[this.lane]; }

  _jump() {
    if (this.isSliding) { this._endSlide(); return; }
    if (!this.isJumping) {
      this.isJumping = true;
      this.jumpVel   = CFG.JUMP_VEL;
      this.jumpCount++;
      Audio.jump();
      // Jump particles
      this._burst(this.playerContainer.x, this.groundY, this.charCfg.color, 6);
    }
  }

  _slide() {
    if (this.isJumping) return;
    if (!this.isSliding) {
      this.isSliding = true;
      this._slideTimer = 800;
      Audio.slide();
      this._drawPlayer('slide');
      this.playerContainer.y = this.groundY + 12;
    }
  }

  _endSlide() {
    this.isSliding = false;
    this.playerContainer.y = this.groundY;
    this._drawPlayer('run');
  }

  update(time, delta) {
    if (this.isDead) return;

    const dt  = delta / 16.67;  // normalize to 60fps
    const spd = this.isSlow ? this.speed * 0.4 : (this.isBoost ? this.speed * 1.6 : this.speed);

    // Increase speed over time
    this.speed = Math.min(CFG.MAX_SPEED, this.speed + CFG.SPEED_INC * dt);

    // Score & distance
    this.distance    += spd * dt * 0.05;
    this.score       += Math.floor(spd * dt * (this.combo > 1 ? this.combo : 1));

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) { this.combo = 1; this.comboTxt.setText(''); }
    }

    // Update texts
    this.scoreTxt.setText(Math.floor(this.score).toLocaleString());
    this.distTxt.setText(Math.floor(this.distance) + 'm');
    this.coinTxt.setText('💰 ' + this.sessionCoins);

    // Player horizontal movement (lerp)
    const px = this.playerContainer.x;
    this.playerContainer.x = px + (this.targetX - px) * 0.18 * dt;

    // Jump physics
    if (this.isJumping) {
      this.playerY  += this.jumpVel * dt;
      this.jumpVel  += CFG.GRAVITY * dt;
      if (this.playerY >= 0) {
        this.playerY = 0; this.isJumping = false; this.jumpVel = 0;
        this._burst(this.playerContainer.x, this.groundY, this.charCfg.color, 4);
      }
      this.playerContainer.y = this.groundY + this.playerY;
    }

    // Player animation
    this._animTimer += delta;
    if (this._animTimer > 80) {
      this._animTimer = 0; this._animFrame++;
      if (!this.isDead && !this.isSliding) this._drawPlayer(this.isJumping?'jump':'run', this._animFrame);
    }

    // Shield pulse
    if (this.isShielded) {
      const t = (Date.now() % 1000)/1000;
      this.shieldRing.setStrokeStyle(3, this.charCfg.color, 0.4 + Math.sin(t*Math.PI*2)*0.4);
      this.playerGlow.setAlpha(0.3 + Math.sin(t*Math.PI*2)*0.2);
    }

    // Slide timer
    if (this.isSliding) {
      this._slideTimer -= delta;
      if (this._slideTimer <= 0) this._endSlide();
    }

    // Power-up timers
    this._tickPowerups(delta);

    // Scrolling
    this._scrollWorld(spd * dt);

    // Spawning
    this.spawnTimer -= delta;
    if (this.spawnTimer <= 0) { this._spawnObstacle(); this.spawnTimer = Phaser.Math.Between(900, 2400) / (1 + this.speed/8); }
    this.coinTimer  -= delta;
    if (this.coinTimer  <= 0) { this._spawnCoins();   this.coinTimer  = Phaser.Math.Between(600, 1400); }
    this.powerTimer -= delta;
    if (this.powerTimer <= 0) { this._spawnPowerup(); this.powerTimer = Phaser.Math.Between(5000, 12000); }

    // Collision
    this._checkCollisions();

    // Magnet
    if (this.isMagnet) this._attractCoins();

    // Particle update
    this._updateParticles(delta);

    // Update missions
    this._updateMissions();
  }

  _scrollWorld(spd) {
    // Move city layers at different parallax speeds
    this.cityGfx.forEach((g, i) => {
      g.x -= spd * [0.1, 0.2, 0.4][i];
      if (g.x < -CFG.WIDTH) { g.x = 0; this._drawCity(g, i); }
    });
    // Scroll obstacles, coins, powerups
    [...this.obstaclePool, ...this.coinPool, ...this.powerupPool].forEach(obj => {
      if (obj.active) {
        obj.gfx.x -= spd;
        if (obj.labelGfx) obj.labelGfx.x -= spd;
        if (obj.gfx.x < -80) { obj.active = false; obj.gfx.setVisible(false); if (obj.labelGfx) obj.labelGfx.setVisible(false); }
      }
    });
  }

  // ── Obstacles ──
  _spawnObstacle() {
    const W = CFG.WIDTH;
    const types = ['barrier','laser','wall','spike','gate'];
    const type  = types[Phaser.Math.Between(0, types.length-1)];
    const numLanes = this.speed > 8 ? Phaser.Math.Between(1,2) : 1;
    const blockedLanes = [];
    while (blockedLanes.length < numLanes) {
      const l = Phaser.Math.Between(0,2);
      if (!blockedLanes.includes(l)) blockedLanes.push(l);
    }
    // Ensure at least one lane is free
    if (blockedLanes.length === 3) blockedLanes.pop();

    let obj = this.obstaclePool.find(o => !o.active);
    if (!obj) {
      const g = this.add.graphics().setDepth(8);
      obj = { gfx: g, active:false, type:'', lanes:[], hitbox:null };
      this.obstaclePool.push(obj);
    }
    obj.active = true;
    obj.type   = type;
    obj.lanes  = blockedLanes;
    obj.gfx.setVisible(true).setX(W + 60).setY(0);
    this._drawObstacle(obj);
  }

  _drawObstacle(obj) {
    const g = obj.g = obj.gfx;
    g.clear();
    const colors = { barrier:0xff3300, laser:0xff0080, wall:0x00f5ff, spike:0xffe600, gate:0xb400ff };
    const c = colors[obj.type] || 0xff3300;

    obj.lanes.forEach(lane => {
      const lx = CFG.WIDTH/2 + CFG.LANES[lane] - g.x;
      const groundY = this.groundY;

      switch(obj.type) {
        case 'barrier':
          // Orange barrier
          g.fillStyle(c); g.fillRect(lx-24, groundY-52, 48, 52);
          g.fillStyle(0xff6600,0.4); g.fillRect(lx-28, groundY-56, 56, 8);
          g.lineStyle(2, 0xffffff, 0.4); g.strokeRect(lx-24, groundY-52, 48, 52);
          // Warning stripes
          for (let y = groundY-52; y < groundY; y+=12) {
            g.fillStyle(y%24===0?0xff6600:c,0.7); g.fillRect(lx-24,y,48,6);
          }
          break;
        case 'laser':
          // Laser beam
          g.fillStyle(c, 0.9); g.fillRect(lx-60, groundY-26, 120, 6);
          g.lineStyle(4, c, 0.6); g.lineBetween(lx-60, groundY-23, lx+60, groundY-23);
          g.fillStyle(c, 0.3); g.fillRect(lx-60, groundY-30, 120, 14);
          break;
        case 'wall':
          g.fillStyle(c, 0.7); g.fillRect(lx-22, groundY-90, 44, 90);
          g.lineStyle(2, 0xffffff, 0.3); g.strokeRect(lx-22, groundY-90, 44, 90);
          for (let r=0;r<3;r++) for(let col=0;col<2;col++) {
            g.fillStyle(0x00ffff,0.1); g.fillRect(lx-18+col*22, groundY-80+r*28, 18,22);
          }
          break;
        case 'spike':
          g.fillStyle(c);
          for (let s=-1;s<=1;s++) {
            g.fillTriangle(lx+s*22-12, groundY, lx+s*22+12, groundY, lx+s*22, groundY-45);
          }
          break;
        case 'gate':
          // Gate — jump over arch or slide under
          g.fillStyle(c,0.6); g.fillRect(lx-44, groundY-100, 12, 100);
          g.fillRect(lx+32, groundY-100, 12, 100);
          g.fillRect(lx-44, groundY-110, 88, 14);
          g.lineStyle(2,c,0.8); g.strokeRect(lx-44,groundY-100,88,100);
          break;
      }
    });

    // Hitboxes (per lane)
    obj.hitboxes = obj.lanes.map(lane => ({
      x: CFG.WIDTH/2 + CFG.LANES[lane],
      w: 40, h: obj.type==='laser' ? 14 : (obj.type==='spike' ? 46 : 60),
      yOff: obj.type==='laser' ? -23 : (obj.type==='spike' ? -23 : -30),
      mustJump: obj.type==='laser',
      mustSlide: obj.type==='gate',
    }));
  }

  // ── Coins ──
  _spawnCoins() {
    const W = CFG.WIDTH;
    const pattern = Phaser.Math.Between(0,2);
    const coins = [];
    if (pattern === 0) {
      // Row of coins in one lane
      const lane = Phaser.Math.Between(0,2);
      for (let i=0;i<5;i++) coins.push({ lane, offset: i*55 });
    } else if (pattern === 1) {
      // Arc across lanes
      [0,1,2,1,0].forEach((l,i)=>coins.push({lane:l, offset:i*50}));
    } else {
      // Random scatter
      for (let i=0;i<4;i++) coins.push({ lane:Phaser.Math.Between(0,2), offset:Phaser.Math.Between(0,180) });
    }

    coins.forEach(cd => {
      let obj = this.coinPool.find(o=>!o.active);
      if (!obj) {
        const g = this.add.graphics().setDepth(7);
        obj = { gfx:g, active:false, collected:false };
        this.coinPool.push(obj);
      }
      obj.active=true; obj.collected=false;
      obj.lane = cd.lane;
      const gx = W + 60 + cd.offset;
      const gy = this.groundY - 35;
      obj.gfx.setVisible(true).setX(gx).setY(gy);
      obj.gfx.clear();
      obj.gfx.fillStyle(CFG.COLORS.COIN, 0.95); obj.gfx.fillCircle(0,-2,10);
      obj.gfx.fillStyle(0xffaa00,0.6);            obj.gfx.fillCircle(-2,-4,5);
      obj.gfx.lineStyle(2,0xffd700,0.5);          obj.gfx.strokeCircle(0,-2,10);
      // Spin tween
      obj._tween = this.tweens.add({ targets:obj.gfx, scaleX:{from:1,to:0.15}, duration:400, yoyo:true, repeat:-1 });
    });
  }

  // ── Power-ups ──
  _spawnPowerup() {
    const idx  = Phaser.Math.Between(0, POWERUPS.length-1);
    const pd   = POWERUPS[idx];
    const lane = Phaser.Math.Between(0,2);

    let obj = this.powerupPool.find(o=>!o.active);
    if (!obj) {
      const g = this.add.graphics().setDepth(9);
      const l = this.add.text(0, 0, '', { fontFamily:'Rajdhani', fontSize:'11px', color:'#fff', fontStyle:'700', align:'center' }).setOrigin(0.5).setDepth(9);
      obj = { gfx:g, labelGfx:l, active:false, key:'' };
      this.powerupPool.push(obj);
    }
    obj.active=true; obj.key=pd.key; obj.lane=lane;
    const gx = CFG.WIDTH + 60;
    const gy = this.groundY - 50;
    obj.gfx.setVisible(true).setX(gx).setY(gy);
    obj.labelGfx.setVisible(true).setX(gx).setY(gy+30);
    obj.gfx.clear();
    const c = pd.color;
    obj.gfx.fillStyle(c,0.2); obj.gfx.fillCircle(0,0,22);
    obj.gfx.lineStyle(3,c,0.9); obj.gfx.strokeCircle(0,0,22);
    obj.gfx.fillStyle(c,0.6); obj.gfx.fillCircle(0,0,14);
    obj.labelGfx.setText(pd.icon + '\n' + pd.label).setX(gx).setY(gy+26).setStyle({color:'#'+c.toString(16).padStart(6,'0')});
    // Glow pulse
    this.tweens.add({ targets:obj.gfx, scaleX:{from:1,to:1.15}, scaleY:{from:1,to:1.15}, duration:600, yoyo:true, repeat:-1 });
  }

  // ── Collisions ──
  _checkCollisions() {
    const px = this.playerContainer.x;
    const py = this.playerContainer.y + this.playerY;
    const pw = this.isSliding ? 28 : 22;
    const ph = this.isSliding ? 22 : 58;
    const ptop = py - ph;

    // Obstacles
    this.obstaclePool.forEach(obj => {
      if (!obj.active || !obj.hitboxes) return;
      obj.hitboxes.forEach(hb => {
        const hbX = obj.gfx.x + (hb.x - CFG.WIDTH/2 - CFG.LANES[obj.lanes[0]]) + CFG.LANES[obj.lanes[0]];
        const realHBX = obj.gfx.x + (hb.x - CFG.WIDTH/2);
        if (Math.abs(px - realHBX) < (pw/2 + hb.w/2) - 8 &&
            ptop < this.groundY + hb.yOff + hb.h &&
            py > this.groundY + hb.yOff)
        {
          // Check if safe (jumping over laser, sliding under gate)
          if (hb.mustJump && this.isJumping && this.playerY < -30) return;
          if (hb.mustSlide && this.isSliding) return;
          if (!this.isShielded) this._crash();
          else this._shieldHit();
        }
      });
    });

    // Coins
    this.coinPool.forEach(obj => {
      if (!obj.active || obj.collected) return;
      const cx = obj.gfx.x + CFG.LANES[obj.lane];
      const cy = obj.gfx.y - 2;
      if (Math.abs(px - cx) < 36 && Math.abs(py - cy - (this.playerY)) < 40) {
        obj.collected = true; obj.active = false;
        if (obj._tween) obj._tween.stop();
        obj.gfx.setVisible(false);
        const val = this.isX2 ? CFG.COIN_VAL * 2 : CFG.COIN_VAL;
        this.sessionCoins += val;
        // Combo
        this.combo = Math.min(this.combo + 0.5, 8);
        this.comboTimer = CFG.COMBO_TIMEOUT;
        if (this.combo >= 2) { this.comboTxt.setText('×' + Math.floor(this.combo)); Audio.combo(); }
        this._floatText('+' + val, px, py - 20, 0xffe600);
        Audio.coin();
      }
    });

    // Power-ups
    this.powerupPool.forEach(obj => {
      if (!obj.active) return;
      const lx = CFG.WIDTH/2 + CFG.LANES[obj.lane];
      if (Math.abs(px - obj.gfx.x - (lx - CFG.WIDTH/2)) < 40 && Math.abs(py - obj.gfx.y) < 50) {
        obj.active = false; obj.gfx.setVisible(false); obj.labelGfx.setVisible(false);
        this._activatePowerup(obj.key);
        this.powerupUsed++;
        Audio.powerup();
      }
    });
  }

  _attractCoins() {
    const px = this.playerContainer.x, py = this.playerContainer.y;
    this.coinPool.forEach(obj => {
      if (!obj.active || obj.collected) return;
      const dx = px - obj.gfx.x - CFG.LANES[obj.lane];
      const dy = py - obj.gfx.y;
      const dist = Math.sqrt(dx*dx+dy*dy);
      if (dist < 180) {
        obj.gfx.x += dx * 0.12;
        obj.gfx.y += dy * 0.12;
      }
    });
  }

  _activatePowerup(key) {
    const dur = CFG.POWERUP_DUR;
    if (this.powerTimers[key]) clearTimeout(this.powerTimers[key]);
    switch(key) {
      case 'magnet': this.isMagnet = true;  this.powerTimers.magnet = setTimeout(()=>this.isMagnet=false, dur); break;
      case 'shield': this.isShielded = true; this.shieldRing.setStrokeStyle(3, this.charCfg.color, 0.8); this.powerTimers.shield = setTimeout(()=>{ this.isShielded=false; this.shieldRing.setStrokeStyle(3,0,0); }, dur); break;
      case 'boost':  this.isBoost = true;   this.powerTimers.boost  = setTimeout(()=>this.isBoost=false, dur); break;
      case 'x2':     this.isX2 = true;      this.powerTimers.x2     = setTimeout(()=>this.isX2=false, dur); break;
      case 'slow':   this.isSlow = true;    this.powerTimers.slow   = setTimeout(()=>this.isSlow=false, dur); break;
    }
    this._updatePowerBar();
    this._floatText(POWERUPS.find(p=>p.key===key).label, CFG.WIDTH/2, this.groundY - 80, 0x00ff88);
  }

  _updatePowerBar() {
    this.powerBar.removeAll(true);
    let xi = 0;
    const active = [
      {k:'magnet',c:0xff0080,i:'🧲'},{k:'shield',c:0x00f5ff,i:'🛡'},
      {k:'boost',c:0xffe600,i:'⚡'},{k:'x2',c:0x00ff88,i:'×2'},{k:'slow',c:0xb400ff,i:'⏱'},
    ];
    active.forEach(p => {
      if (this['is'+p.k.charAt(0).toUpperCase()+p.k.slice(1)] ||
          (p.k==='x2'&&this.isX2)||(p.k==='boost'&&this.isBoost)||(p.k==='slow'&&this.isSlow)) {
        const bg = this.add.circle(20 + xi*44, 0, 18, p.c, 0.2).setStrokeStyle(2,p.c,0.8);
        const t  = this.add.text(20+xi*44, 0, p.i, { fontSize:'12px' }).setOrigin(0.5);
        this.powerBar.add([bg, t]);
        xi++;
      }
    });
  }

  _tickPowerups(delta) { /* timers handled by setTimeout */ }

  _crash() {
    if (this.isDead) return;
    this.isDead = true;
    this.nocrash = false;
    Audio.stopBG();
    Audio.crash();
    // Screen shake
    this.cameras.main.shake(400, 0.02);
    this.cameras.main.flash(200, 255, 50, 0);
    // Hit flash
    this._drawPlayer('hit');
    this.playerGfx.setTint(0xff3300);
    this._burst(this.playerContainer.x, this.playerContainer.y, 0xff3300, 12);
    // Save data
    Store.addCoins(this.sessionCoins);
    Store.setHiScore(Math.floor(this.score));
    Store.setAchievement('first_run');
    if (this.score >= 10000) Store.setAchievement('score10k');
    if (this.score >= 50000) Store.setAchievement('score50k');
    if (Store.getCoins() >= 1000) Store.setAchievement('coins1000');
    if (this.distance >= 1000 && this.nocrash) Store.setAchievement('no_hit');
    if (Store.getUnlocked().length >= CHARACTERS.length) Store.setAchievement('all_chars');
    this._saveMissions();
    this.time.delayedCall(1200, () => {
      this.scene.launch('GameOver', {
        score: Math.floor(this.score),
        coins: this.sessionCoins,
        distance: Math.floor(this.distance),
        hi: Store.getHiScore(),
        reviveUsed: this.reviveUsed,
      });
    });
  }

  _shieldHit() {
    this.isShielded = false;
    this.shieldRing.setStrokeStyle(3, 0, 0);
    this.cameras.main.shake(150, 0.008);
    this._burst(this.playerContainer.x, this.playerContainer.y, 0x00f5ff, 8);
    this._floatText('SHIELD!', this.playerContainer.x, this.playerContainer.y - 60, 0x00f5ff);
  }

  _updateMissions() {
    Object.values(this.missionsData).forEach(m => {
      if (m.done) return;
      if (m.type==='distance') m.progress = Math.floor(this.distance);
      if (m.type==='score')    m.progress = Math.floor(this.score);
      if (m.type==='coins')    m.progress = this.sessionCoins;
      if (m.type==='jumps')    m.progress = this.jumpCount;
      if (m.type==='powerup')  m.progress = this.powerupUsed;
      if (m.type==='nocrash')  m.progress = this.nocrash ? 0 : 1;
      if (m.progress >= m.target && !m.done) {
        m.done = true;
        Store.addCoins(m.reward);
        this._floatText('MISSION DONE! +' + m.reward, CFG.WIDTH/2, CFG.HEIGHT/2, 0x00ff88);
      }
    });
  }

  _saveMissions() {
    Store.setMissions(this.missionsData);
  }

  _pause() {
    Audio.stopBG();
    this.scene.launch('Pause');
    this.scene.pause();
  }

  // ── Effects ──
  _burst(x, y, color, count=8) {
    for (let i=0;i<count;i++) {
      const ang = (i/count) * Math.PI * 2;
      const spd = Phaser.Math.FloatBetween(2,5);
      const p = {
        gfx: this.add.circle(x, y, Phaser.Math.FloatBetween(2,5), color, 0.9).setDepth(20),
        vx: Math.cos(ang)*spd, vy: Math.sin(ang)*spd, life:1, decay:0.035,
      };
      this.particles.push(p);
    }
  }

  _floatText(msg, x, y, color) {
    const hex = '#' + color.toString(16).padStart(6,'0');
    const t = this.add.text(x, y, msg, {
      fontFamily:'Orbitron', fontSize:'14px', color:hex, fontStyle:'700',
      stroke:'#000', strokeThickness:2,
    }).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets:t, y:y-50, alpha:0, duration:900, ease:'Power2', onComplete:()=>t.destroy() });
  }

  _updateParticles(delta) {
    const dt = delta/16.67;
    for (let i = this.particles.length-1; i >= 0; i--) {
      const p = this.particles[i];
      p.gfx.x += p.vx * dt; p.gfx.y += p.vy * dt;
      p.vy += 0.2 * dt;
      p.life -= p.decay * dt;
      p.gfx.setAlpha(p.life);
      if (p.life <= 0) { p.gfx.destroy(); this.particles.splice(i,1); }
    }
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: GAME OVER ░░░
// ─────────────────────────────────────────────
class GameOverScene extends Phaser.Scene {
  constructor() { super('GameOver'); }
  init(data) { this.data2 = data; }

  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    const d = this.data2 || {};
    const score = d.score||0, hi=d.hi||0, coins=d.coins||0, dist=d.distance||0;
    const isNewHi = score >= hi;

    // Dim overlay
    this.add.rectangle(cx, H/2, W, H, 0x000000, 0.85).setDepth(0);

    // Panel
    const panel = this.add.rectangle(cx, H/2, 360, 520, 0x0a0a1e, 0.96).setDepth(1)
      .setStrokeStyle(2, 0x00f5ff, 0.6);
    this.tweens.add({ targets:panel, scaleY:{from:0,to:1}, duration:400, ease:'Back.Out' });

    this.add.text(cx, 130, isNewHi ? '🏆 NEW RECORD!' : 'GAME OVER', {
      fontFamily:'Orbitron', fontSize:'26px', color: isNewHi?'#ffe600':'#ff0080', fontStyle:'900'
    }).setOrigin(0.5).setDepth(2);

    // Stats
    const stats = [
      { label:'SCORE',    val: score.toLocaleString(), color:'#ffffff' },
      { label:'BEST',     val: hi.toLocaleString(),    color:'#00ff88' },
      { label:'COINS',    val: coins.toString(),        color:'#ffe600' },
      { label:'DISTANCE', val: dist + 'm',              color:'#00f5ff' },
    ];
    stats.forEach((s,i) => {
      this.add.text(cx-120, 210 + i*54, s.label, { fontFamily:'Rajdhani', fontSize:'14px', color:'rgba(255,255,255,0.5)', letterSpacing:3 }).setDepth(2);
      this.add.text(cx+120, 210 + i*54, s.val, { fontFamily:'Orbitron', fontSize:'18px', color:s.color, fontStyle:'700' }).setOrigin(1,0).setDepth(2);
      this.add.rectangle(cx, 230+i*54, 320, 1, 0x00f5ff, 0.1).setDepth(2);
    });

    // Buttons
    this._btn(cx, 450, 'PLAY AGAIN', 0x00f5ff, 0x003344, () => {
      Audio.button(); this.scene.stop(); this.scene.stop('Game'); this.scene.start('Game');
    });
    this._btn(cx, 510, 'HOME', 0xff0080, 0x330011, () => {
      Audio.button(); this.scene.stop(); this.scene.stop('Game'); this.scene.start('MainMenu');
    });

    // Rewarded ad revive
    if (!d.reviveUsed) {
      this._btn(cx, 565, '▶ REVIVE (AD)', 0xffe600, 0x332200, () => {
        Audio.button();
        // ADMOB REWARDED AD: In production, call AdMob rewarded ad here
        // admob.showRewardedVideo(CFG.ADMOB_REWARDED, () => { /* revive */ });
        this._showAdPlaceholder(() => {
          this.scene.stop('GameOver');
          // Resume game scene with revive
          const gameScene = this.scene.get('Game');
          if (gameScene) {
            gameScene.isDead = false;
            gameScene.reviveUsed = true;
            gameScene.isShielded = true;
            gameScene.scene.resume();
          }
        });
      });
    }

    // Share button
    this._btn(cx-80, 620, '📤 SHARE', 0x4455aa, 0x111133, () => {
      Audio.button();
      const txt = `I scored ${score.toLocaleString()} in NEON DASH! 🎮`;
      if (navigator.share) navigator.share({ title:'NEON DASH', text:txt, url:location.href });
    }, 130, 40, '13px');

    this.cameras.main.fadeIn(300);
  }

  _showAdPlaceholder(cb) {
    // Simulated ad for demo purposes
    const W=CFG.WIDTH, H=CFG.HEIGHT;
    const overlay = this.add.rectangle(W/2, H/2, W, H, 0x000000, 0.9).setDepth(100).setInteractive();
    const adTxt = this.add.text(W/2, H/2-40, '[ AD PLAYING ]\n\nIn production, real\nAdMob Rewarded Ad\nappears here.', {
      fontFamily:'Rajdhani', fontSize:'18px', color:'#ffffff', align:'center'
    }).setOrigin(0.5).setDepth(101);
    let countdown = 5;
    const cntTxt = this.add.text(W/2, H/2+80, 'Closing in ' + countdown + 's...', {
      fontFamily:'Orbitron', fontSize:'14px', color:'#ffe600'
    }).setOrigin(0.5).setDepth(101);
    const iv = setInterval(() => {
      countdown--;
      cntTxt.setText('Closing in ' + countdown + 's...');
      if (countdown <= 0) {
        clearInterval(iv);
        overlay.destroy(); adTxt.destroy(); cntTxt.destroy();
        cb();
      }
    }, 1000);
  }

  _btn(x, y, label, border, fill, cb, w=200, h=46, fs='16px') {
    const bg = this.add.rectangle(x, y, w, h, fill, 0.95)
      .setStrokeStyle(2, border, 1).setInteractive().setDepth(2);
    this.add.text(x, y, label, { fontFamily:'Orbitron', fontSize:fs, color:'#fff' }).setOrigin(0.5).setDepth(3);
    bg.on('pointerdown', () => { bg.setScale(0.95); cb(); });
    bg.on('pointerup',   () => bg.setScale(1));
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: CHARACTER SELECT ░░░
// ─────────────────────────────────────────────
class CharSelectScene extends Phaser.Scene {
  constructor() { super('CharSelect'); }

  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;

    // Overlay
    this.add.rectangle(cx, H/2, W, H, 0x000000, 0.88).setInteractive();
    this.add.rectangle(cx, H/2, 380, H-60, 0x080818, 0.97).setStrokeStyle(2,0x00f5ff,0.5);

    this.add.text(cx, 60, 'SELECT CHARACTER', {
      fontFamily:'Orbitron', fontSize:'22px', color:'#00f5ff', fontStyle:'700', letterSpacing:4
    }).setOrigin(0.5);

    this.coinTxt = this.add.text(cx, 95, '💰 ' + Store.getCoins(), {
      fontFamily:'Rajdhani', fontSize:'18px', color:'#ffe600', fontStyle:'700'
    }).setOrigin(0.5);

    const unlocked = Store.getUnlocked();
    const selected = Store.getCharacter();

    CHARACTERS.forEach((ch, i) => {
      const y = 170 + i * 110;
      const isUnlocked = unlocked.includes(i);
      const isSelected = i === selected;
      const cardBg = this.add.rectangle(cx, y, 320, 95, isSelected?0x001133:0x050510, 0.95)
        .setStrokeStyle(2, isSelected?0x00f5ff:0x222244, isSelected?1:0.5);

      // Character preview
      const g = this.add.graphics();
      this._drawCharMini(g, cx-110, y, ch);

      this.add.text(cx-60, y-18, ch.name, {
        fontFamily:'Orbitron', fontSize:'16px', color:isUnlocked?('#'+ch.color.toString(16).padStart(6,'0')):'#444',
        fontStyle:'700'
      });

      if (!isUnlocked) {
        this.add.text(cx-60, y+6, '🔒 ' + ch.cost + ' COINS', {
          fontFamily:'Rajdhani', fontSize:'14px', color:'#888'
        });
        const unlockBtn = this.add.rectangle(cx+80, y+18, 90, 32, 0x333300, 0.9)
          .setStrokeStyle(1,0xffe600,0.6).setInteractive();
        this.add.text(cx+80, y+18, 'UNLOCK', { fontFamily:'Orbitron', fontSize:'11px', color:'#ffe600' }).setOrigin(0.5);
        unlockBtn.on('pointerdown', () => {
          if (Store.spendCoins(ch.cost)) {
            Store.unlockChar(i);
            Store.setCharacter(i);
            Audio.powerup();
            this.coinTxt.setText('💰 ' + Store.getCoins());
            this.scene.restart();
          } else {
            this._floatMsg('NOT ENOUGH COINS', cx, y, 0xff3300);
          }
        });
      } else if (isSelected) {
        this.add.text(cx+80, y, '✓ SELECTED', { fontFamily:'Orbitron', fontSize:'11px', color:'#00f5ff' }).setOrigin(0.5);
      } else {
        const selBtn = this.add.rectangle(cx+80, y+18, 90, 32, 0x003333, 0.9)
          .setStrokeStyle(1,0x00f5ff,0.6).setInteractive();
        this.add.text(cx+80, y+18, 'SELECT', { fontFamily:'Orbitron', fontSize:'11px', color:'#00f5ff' }).setOrigin(0.5);
        selBtn.on('pointerdown', () => {
          Store.setCharacter(i); Audio.button(); this.scene.restart();
        });
      }
    });

    // Close
    const close = this.add.circle(cx, H-50, 26, 0x220011, 0.95).setStrokeStyle(2,0xff0080,0.6).setInteractive();
    this.add.text(cx, H-50, '✕ CLOSE', { fontFamily:'Orbitron', fontSize:'12px', color:'#ff0080' }).setOrigin(0.5);
    close.on('pointerdown', () => { Audio.button(); this.scene.stop(); });
    this.cameras.main.fadeIn(200);
  }

  _drawCharMini(g, x, y, ch) {
    g.fillStyle(ch.bodyColor); g.fillRoundedRect(x-12,y-22,24,34,4);
    g.fillStyle(ch.color,0.9); g.fillRect(x-12,y-26,24,5);
    g.fillStyle(0xffffff);    g.fillCircle(x,y-30,8);
    g.fillStyle(ch.color);    g.fillCircle(x+3,y-28,4);
    g.lineStyle(2,ch.glow,0.5); g.strokeCircle(x,y-10,18);
  }

  _floatMsg(msg, x, y, color) {
    const hex = '#'+color.toString(16).padStart(6,'0');
    const t = this.add.text(x, y, msg, { fontFamily:'Orbitron', fontSize:'14px', color:hex }).setOrigin(0.5);
    this.tweens.add({ targets:t, y:y-40, alpha:0, duration:1200, onComplete:()=>t.destroy() });
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: PAUSE ░░░
// ─────────────────────────────────────────────
class PauseScene extends Phaser.Scene {
  constructor() { super('Pause'); }
  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    this.add.rectangle(cx,H/2,W,H,0x000000,0.75).setInteractive();
    this.add.rectangle(cx,H/2,320,300,0x080818,0.97).setStrokeStyle(2,0x00f5ff,0.5);
    this.add.text(cx,H/2-100,'PAUSED',{fontFamily:'Orbitron',fontSize:'28px',color:'#00f5ff',fontStyle:'900'}).setOrigin(0.5);
    this._btn(cx,H/2-20,'RESUME',0x00f5ff,0x001133,()=>{
      Audio.button(); Audio.startBG(); this.scene.resume('Game'); this.scene.stop();
    });
    this._btn(cx,H/2+50,'SETTINGS',0xffe600,0x221100,()=>{ Audio.button(); this.scene.launch('Settings'); });
    this._btn(cx,H/2+110,'QUIT',0xff0080,0x220011,()=>{
      Audio.button(); this.scene.stop(); this.scene.stop('Game'); this.scene.start('MainMenu');
    });
  }
  _btn(x,y,label,border,fill,cb){
    const bg=this.add.rectangle(x,y,200,44,fill,0.95).setStrokeStyle(2,border,1).setInteractive();
    this.add.text(x,y,label,{fontFamily:'Orbitron',fontSize:'16px',color:'#fff'}).setOrigin(0.5);
    bg.on('pointerdown',()=>{bg.setScale(0.95);cb()});bg.on('pointerup',()=>bg.setScale(1));
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: SETTINGS ░░░
// ─────────────────────────────────────────────
class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }
  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    this.add.rectangle(cx,H/2,W,H,0x000000,0.88).setInteractive();
    this.add.rectangle(cx,H/2,360,380,0x080818,0.97).setStrokeStyle(2,0x00f5ff,0.5);
    this.add.text(cx,H/2-150,'SETTINGS',{fontFamily:'Orbitron',fontSize:'22px',color:'#00f5ff',letterSpacing:6}).setOrigin(0.5);

    // Mute toggle
    this.add.text(cx-80,H/2-70,'SOUND',{fontFamily:'Rajdhani',fontSize:'18px',color:'#fff',letterSpacing:3});
    const muteBtn = this.add.rectangle(cx+70,H/2-70,80,34,0x001133,0.9).setStrokeStyle(2,0x00f5ff,0.5).setInteractive();
    this.muteTxt = this.add.text(cx+70,H/2-70,Audio.muted?'OFF':'ON',{fontFamily:'Orbitron',fontSize:'14px',color:Audio.muted?'#ff0080':'#00f5ff'}).setOrigin(0.5);
    muteBtn.on('pointerdown',()=>{ const m=Audio.toggleMute(); this.muteTxt.setText(m?'OFF':'ON').setStyle({color:m?'#ff0080':'#00f5ff'}); });

    // Vibration toggle (Android)
    this.add.text(cx-80,H/2-10,'VIBRATION',{fontFamily:'Rajdhani',fontSize:'18px',color:'#fff',letterSpacing:3});
    let vibOn = Store.get('vibrate',true);
    const vibBtn = this.add.rectangle(cx+70,H/2-10,80,34,0x001133,0.9).setStrokeStyle(2,0x00f5ff,0.5).setInteractive();
    const vibTxt = this.add.text(cx+70,H/2-10,vibOn?'ON':'OFF',{fontFamily:'Orbitron',fontSize:'14px',color:vibOn?'#00f5ff':'#ff0080'}).setOrigin(0.5);
    vibBtn.on('pointerdown',()=>{ vibOn=!vibOn; Store.set('vibrate',vibOn); vibTxt.setText(vibOn?'ON':'OFF').setStyle({color:vibOn?'#00f5ff':'#ff0080'}); });

    // Reset progress (with confirmation)
    this.add.text(cx,H/2+70,'RESET ALL PROGRESS',{fontFamily:'Rajdhani',fontSize:'14px',color:'#ff3300',letterSpacing:2}).setOrigin(0.5);
    const resetBtn = this.add.rectangle(cx,H/2+100,200,38,0x220000,0.9).setStrokeStyle(2,0xff3300,0.5).setInteractive();
    this.add.text(cx,H/2+100,'RESET',{fontFamily:'Orbitron',fontSize:'14px',color:'#ff3300'}).setOrigin(0.5);
    let confirm=false;
    resetBtn.on('pointerdown',()=>{
      if (confirm) { localStorage.clear(); this.scene.start('MainMenu'); }
      else { confirm=true; this.add.text(cx,H/2+130,'Tap again to confirm',{fontFamily:'Rajdhani',fontSize:'12px',color:'#ff3300'}).setOrigin(0.5); }
    });

    const close = this.add.circle(cx,H/2+170,26,0x220011,0.95).setStrokeStyle(2,0xff0080,0.6).setInteractive();
    this.add.text(cx,H/2+170,'✕',{fontSize:'18px',color:'#ff0080'}).setOrigin(0.5);
    close.on('pointerdown',()=>{ Audio.button(); this.scene.stop(); });
    this.cameras.main.fadeIn(200);
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: MISSIONS ░░░
// ─────────────────────────────────────────────
class MissionsScene extends Phaser.Scene {
  constructor() { super('Missions'); }
  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    this.add.rectangle(cx,H/2,W,H,0x000000,0.88).setInteractive();
    this.add.rectangle(cx,H/2,380,H-80,0x080818,0.97).setStrokeStyle(2,0xffe600,0.5);
    this.add.text(cx,60,'DAILY MISSIONS',{fontFamily:'Orbitron',fontSize:'20px',color:'#ffe600',letterSpacing:4}).setOrigin(0.5);
    this.add.text(cx,92,'Resets every 24 hours',{fontFamily:'Rajdhani',fontSize:'13px',color:'rgba(255,255,255,0.4)',letterSpacing:2}).setOrigin(0.5);

    const missions = Store.getMissions();
    if (!Object.keys(missions).length) {
      const nm = generateMissions(); Store.setMissions(nm);
      Object.assign(missions, nm);
    }

    let yi = 0;
    Object.values(missions).forEach(m => {
      const y = 170 + yi*130;
      const pct = Math.min(1, m.progress/m.target);
      const color = m.done ? 0x00ff88 : 0xffe600;

      this.add.rectangle(cx,y,320,110,m.done?0x001a00:0x0d0d00,0.9).setStrokeStyle(2,color,m.done?0.8:0.4);
      this.add.text(cx,y-32,m.desc,{fontFamily:'Rajdhani',fontSize:'17px',color:m.done?'#00ff88':'#fff',fontStyle:'700'}).setOrigin(0.5);
      this.add.text(cx-130,y-2,'Progress',{fontFamily:'Rajdhani',fontSize:'12px',color:'rgba(255,255,255,0.4)',letterSpacing:2});
      this.add.text(cx+130,y-2,m.progress+'/'+m.target,{fontFamily:'Orbitron',fontSize:'12px',color:'#'+color.toString(16).padStart(6,'0')}).setOrigin(1,0);

      // Progress bar
      this.add.rectangle(cx,y+22,280,12,0x111122,1).setStrokeStyle(1,0x222244);
      this.add.rectangle(cx-140+pct*140,y+22,pct*280,12,color,0.8).setOrigin(0,0.5);

      this.add.text(cx,y+44,'Reward: 💰 '+m.reward,{fontFamily:'Rajdhani',fontSize:'13px',color:'#ffe600'}).setOrigin(0.5);
      if (m.done) this.add.text(cx+100,y-32,'✓ DONE',{fontFamily:'Orbitron',fontSize:'12px',color:'#00ff88'}).setOrigin(0.5);
      yi++;
    });

    const close = this.add.circle(cx,H-50,26,0x221100,0.95).setStrokeStyle(2,0xffe600,0.6).setInteractive();
    this.add.text(cx,H-50,'✕',{fontSize:'18px',color:'#ffe600'}).setOrigin(0.5);
    close.on('pointerdown',()=>{ Audio.button(); this.scene.stop(); });
    this.cameras.main.fadeIn(200);
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: ACHIEVEMENTS ░░░
// ─────────────────────────────────────────────
class AchievementsScene extends Phaser.Scene {
  constructor() { super('Achievements'); }
  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    this.add.rectangle(cx,H/2,W,H,0x000000,0.88).setInteractive();
    this.add.rectangle(cx,H/2,380,H-80,0x080818,0.97).setStrokeStyle(2,0xb400ff,0.5);
    this.add.text(cx,60,'ACHIEVEMENTS',{fontFamily:'Orbitron',fontSize:'20px',color:'#b400ff',letterSpacing:4}).setOrigin(0.5);

    const ach = Store.getAchievements();

    ACHIEVEMENTS.forEach((a,i) => {
      const y = 140 + i*90;
      const done = !!ach[a.key];
      this.add.rectangle(cx,y,320,75,done?0x0d0020:0x050510,0.9).setStrokeStyle(2,done?0xb400ff:0x222244,done?0.8:0.3);
      this.add.text(cx-130,y-10,a.icon+' '+a.label,{fontFamily:'Orbitron',fontSize:'14px',color:done?'#b400ff':'#444',fontStyle:'700'});
      this.add.text(cx-130,y+12,a.desc,{fontFamily:'Rajdhani',fontSize:'13px',color:done?'rgba(255,255,255,0.7)':'#333',letterSpacing:1});
      if (done) this.add.text(cx+130,y,'✓',{fontFamily:'Orbitron',fontSize:'20px',color:'#b400ff'}).setOrigin(0.5);
    });

    const total = ACHIEVEMENTS.length;
    const done  = Object.keys(ach).length;
    this.add.text(cx,H-80,`${done}/${total} UNLOCKED`,{fontFamily:'Orbitron',fontSize:'14px',color:'rgba(255,255,255,0.3)',letterSpacing:3}).setOrigin(0.5);

    const close = this.add.circle(cx,H-46,26,0x1a0033,0.95).setStrokeStyle(2,0xb400ff,0.6).setInteractive();
    this.add.text(cx,H-46,'✕',{fontSize:'18px',color:'#b400ff'}).setOrigin(0.5);
    close.on('pointerdown',()=>{ Audio.button(); this.scene.stop(); });
    this.cameras.main.fadeIn(200);
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: LEADERBOARD ░░░
// ─────────────────────────────────────────────
class LeaderboardScene extends Phaser.Scene {
  constructor() { super('Leaderboard'); }
  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    this.add.rectangle(cx,H/2,W,H,0x000000,0.88).setInteractive();
    this.add.rectangle(cx,H/2,380,H-80,0x080818,0.97).setStrokeStyle(2,0x00ff88,0.5);
    this.add.text(cx,60,'LEADERBOARD',{fontFamily:'Orbitron',fontSize:'20px',color:'#00ff88',letterSpacing:4}).setOrigin(0.5);
    this.add.text(cx,94,'(Local — Cloud Ready)',{fontFamily:'Rajdhani',fontSize:'12px',color:'rgba(255,255,255,0.3)',letterSpacing:2}).setOrigin(0.5);

    const hi = Store.getHiScore();
    const fakeBoard = [
      { rank:1, name:'PHANTOM_X',  score: Math.max(hi, 88420) },
      { rank:2, name:'NEON_VIPER', score: Math.max(hi, 65200) },
      { rank:3, name:'YOU',        score: hi, isYou:true },
      { rank:4, name:'BLAZE_Z',    score: Math.max(0, hi-5000) },
      { rank:5, name:'CYPHER_01',  score: Math.max(0, hi-12000) },
    ].sort((a,b)=>b.score-a.score).map((e,i)=>({...e,rank:i+1}));

    const rankColors = ['#ffe600','#aaaaaa','#cc6600','#ffffff','#ffffff'];
    fakeBoard.forEach((e,i) => {
      const y = 160 + i*100;
      const bg = this.add.rectangle(cx,y,320,80,e.isYou?0x001a00:0x050510,0.9)
        .setStrokeStyle(2,e.isYou?0x00ff88:0x1a1a44, e.isYou?0.8:0.3);
      this.add.text(cx-130,y,'#'+e.rank,{fontFamily:'Orbitron',fontSize:'24px',color:rankColors[i]||'#fff',fontStyle:'900'}).setOrigin(0,0.5);
      this.add.text(cx-80,y-10,e.name+(e.isYou?' (YOU)':''),{fontFamily:'Orbitron',fontSize:'13px',color:e.isYou?'#00ff88':'#fff',fontStyle:'700'}).setOrigin(0,0.5);
      this.add.text(cx-80,y+12,e.score.toLocaleString(),{fontFamily:'Rajdhani',fontSize:'18px',color:e.isYou?'#00ff88':'#888',fontStyle:'700'}).setOrigin(0,0.5);
    });

    this.add.text(cx,H-90,'Connect online for real rankings',{fontFamily:'Rajdhani',fontSize:'12px',color:'rgba(255,255,255,0.25)',letterSpacing:1}).setOrigin(0.5);
    const close = this.add.circle(cx,H-50,26,0x001a00,0.95).setStrokeStyle(2,0x00ff88,0.6).setInteractive();
    this.add.text(cx,H-50,'✕',{fontSize:'18px',color:'#00ff88'}).setOrigin(0.5);
    close.on('pointerdown',()=>{ Audio.button(); this.scene.stop(); });
    this.cameras.main.fadeIn(200);
  }
}

// ─────────────────────────────────────────────
// ░░░ SCENE: DAILY REWARD ░░░
// ─────────────────────────────────────────────
class DailyRewardScene extends Phaser.Scene {
  constructor() { super('DailyReward'); }
  create() {
    const W=CFG.WIDTH, H=CFG.HEIGHT, cx=W/2;
    const streak = Store.getLoginStreak();
    const reward = 50 + streak * 25;

    this.add.rectangle(cx,H/2,W,H,0x000000,0.85).setInteractive();
    const panel = this.add.rectangle(cx,H/2,340,380,0x090918,0.97).setStrokeStyle(2,0xffe600,0.7);
    this.tweens.add({targets:panel,scaleY:{from:0,to:1},duration:400,ease:'Back.Out'});

    this.add.text(cx,H/2-150,'🎁 DAILY REWARD!',{fontFamily:'Orbitron',fontSize:'20px',color:'#ffe600',fontStyle:'900',letterSpacing:2}).setOrigin(0.5);
    this.add.text(cx,H/2-105,'Login Streak: '+streak+' days',{fontFamily:'Rajdhani',fontSize:'16px',color:'rgba(255,255,255,0.7)',letterSpacing:2}).setOrigin(0.5);

    // Streak dots
    [1,2,3,4,5,6,7].forEach((d,i)=>{
      const x = cx-108+i*36;
      const filled = d <= streak;
      this.add.circle(x,H/2-62,14,filled?0xffe600:0x222244,filled?0.9:0.5).setStrokeStyle(2,0xffe600,filled?0.8:0.2);
      this.add.text(x,H/2-62,d.toString(),{fontFamily:'Orbitron',fontSize:'10px',color:filled?'#000':'#555'}).setOrigin(0.5);
    });

    // Coin graphic
    const coinGfx = this.add.graphics();
    coinGfx.fillStyle(0xffe600,0.9); coinGfx.fillCircle(cx,H/2+10,40);
    coinGfx.fillStyle(0xffaa00,0.5); coinGfx.fillCircle(cx-8,H/2+4,20);
    this.tweens.add({targets:coinGfx,scaleX:{from:1,to:0.15},duration:600,yoyo:true,repeat:-1});

    this.add.text(cx,H/2+75,'+ '+reward+' COINS',{fontFamily:'Orbitron',fontSize:'24px',color:'#ffe600',fontStyle:'900'}).setOrigin(0.5);

    const claimBtn = this.add.rectangle(cx,H/2+130,200,48,0x332200,0.95).setStrokeStyle(2,0xffe600,1).setInteractive();
    this.add.text(cx,H/2+130,'CLAIM!',{fontFamily:'Orbitron',fontSize:'18px',color:'#ffe600',fontStyle:'900'}).setOrigin(0.5);
    claimBtn.on('pointerdown',()=>{
      Store.addCoins(reward);
      Audio.powerup();
      this.scene.stop();
    });
    this.cameras.main.fadeIn(200);
  }
}

// ─────────────────────────────────────────────
// PHASER GAME INIT
// ─────────────────────────────────────────────
const config = {
  type: Phaser.AUTO,
  width:  CFG.WIDTH,
  height: CFG.HEIGHT,
  parent: 'game-container',
  backgroundColor: '#05050f',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    BootScene,
    MainMenuScene,
    GameScene,
    GameOverScene,
    CharSelectScene,
    PauseScene,
    SettingsScene,
    MissionsScene,
    AchievementsScene,
    LeaderboardScene,
    DailyRewardScene,
  ],
};

const game = new Phaser.Game(config);

// ─────────────────────────────────────────────
// ANDROID BACK BUTTON SUPPORT
// ─────────────────────────────────────────────
document.addEventListener('backbutton', () => {
  const active = game.scene.getScenes(true);
  if (active.find(s=>s.scene.key==='Game')) {
    // Pause game on back button
    const gs = game.scene.getScene('Game');
    if (gs && !gs.isDead) gs._pause();
  } else if (active.find(s=>s.scene.key==='MainMenu')) {
    // Exit confirmation
    if (confirm('Exit NEON DASH?')) { navigator.app?.exitApp?.() || window.close(); }
  } else {
    active.forEach(s=>{ if(s.scene.key!=='MainMenu'&&s.scene.key!=='Game') s.scene.stop(); });
  }
}, false);

// ─────────────────────────────────────────────
// FACEBOOK INSTANT GAMES SUPPORT
// ─────────────────────────────────────────────
if (typeof FBInstant !== 'undefined') {
  FBInstant.initializeAsync().then(() => {
    FBInstant.startGameAsync();
    // Load FB player name/photo
    FBInstant.player.getConnectedPlayersAsync().then(players => {
      // Populate leaderboard with FB friends
    });
  });
}

// ─────────────────────────────────────────────
// VISIBILITY CHANGE (pause on tab switch)
// ─────────────────────────────────────────────
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    Audio.stopBG();
    const gs = game.scene.getScene('Game');
    if (gs && !gs.isDead && gs.scene.isActive()) gs._pause?.();
  }
});

/* ============================================================
   APK CONVERSION GUIDE (at end of file for reference):
   
   OPTION 1 — Capacitor (Recommended):
   -------------------------------------
   npm install @capacitor/core @capacitor/cli
   npx cap init "Neon Dash" com.yourstudio.neondash --web-dir .
   npx cap add android
   npx cap sync
   npx cap open android
   → In Android Studio: Build > Generate Signed APK / Bundle
   
   OPTION 2 — Cordova:
   --------------------
   npm install -g cordova
   cordova create NeonDash com.yourstudio.neondash "Neon Dash"
   cd NeonDash && cordova platform add android
   (copy game files to www/) 
   cordova build android
   
   OPTION 3 — PWABuilder (easiest):
   ---------------------------------
   1. Host on GitHub Pages or Netlify
   2. Go to pwabuilder.com
   3. Enter URL → Generate APK → Download
   
   ADMOB SETUP:
   ------------
   1. Add to AndroidManifest.xml:
      <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID"
                 android:value="ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX"/>
   2. In capacitor.config.ts add the AdMob plugin
   3. Replace CFG.ADMOB_* values with real IDs
   4. Call admob.showBanner() / admob.showInterstitial() at appropriate points

   PLAY STORE PUBLISHING:
   ----------------------
   1. Create Google Play Developer account ($25 one-time fee)
   2. Generate signed release APK/AAB in Android Studio
   3. Create store listing: screenshots, icon (512×512), feature graphic (1024×500)
   4. Set content rating, pricing (free + ads), countries
   5. Submit for review (typically 1-3 days)
   ============================================================ */
