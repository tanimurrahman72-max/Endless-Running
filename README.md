# NEON DASH — Endless Runner
### Production-Ready HTML5 Game | Phaser 3 | Mobile + WebView + Facebook Instant Games

---

## 📁 Project Structure

```
endless-runner/
├── index.html        ← Main HTML entry point
├── style.css         ← Boot screen + global styles
├── game.js           ← Complete game (all scenes, logic, audio)
└── README.md         ← This file
```

---

## 🚀 Quick Start (Browser)

```bash
# Option A: Python server
python3 -m http.server 8080
# Open http://localhost:8080

# Option B: Node.js serve
npx serve .

# Option C: VS Code Live Server extension (right-click index.html → Open with Live Server)
```

> ⚠️ Must run on a local server (not file://) due to CORS on Phaser assets.

---

## 🎮 Controls

| Action     | Mobile Swipe | Keyboard     |
|------------|-------------|--------------|
| Move Left  | Swipe Left  | ← / A        |
| Move Right | Swipe Right | → / D        |
| Jump       | Swipe Up    | ↑ / W / Space|
| Slide      | Swipe Down  | ↓ / S        |
| Pause      | Pause btn   | Escape       |

---

## 📱 Android APK Conversion

### Option 1 — Capacitor (Recommended)

```bash
# 1. Install Capacitor
npm install @capacitor/core @capacitor/cli

# 2. Initialize (run from game folder)
npx cap init "Neon Dash" com.yourstudio.neondash --web-dir .

# 3. Add Android platform
npx cap add android

# 4. Sync files
npx cap sync android

# 5. Open in Android Studio
npx cap open android
# In Android Studio: Build → Generate Signed Bundle/APK
```

**capacitor.config.json** (create this file):
```json
{
  "appId": "com.yourstudio.neondash",
  "appName": "Neon Dash",
  "webDir": ".",
  "bundledWebRuntime": false,
  "android": {
    "backgroundColor": "#05050f",
    "allowMixedContent": true
  },
  "plugins": {
    "SplashScreen": {
      "launchShowDuration": 0
    }
  }
}
```

### Option 2 — Cordova

```bash
npm install -g cordova
cordova create NeonDash com.yourstudio.neondash "Neon Dash"
cd NeonDash
cordova platform add android
# Copy index.html, style.css, game.js into www/
cordova build android --release
```

### Option 3 — PWABuilder (Easiest, No Code)

1. Deploy to GitHub Pages or Netlify (free)
2. Visit [pwabuilder.com](https://pwabuilder.com)
3. Enter your URL → Click Start → Android → Download package
4. Contains APK + Play Store AAB bundle

---

## 🏪 Google Play Store Publishing

### Step 1 — Prepare Assets
- App Icon: **512×512 PNG** (no rounded corners — Play adds them)
- Feature Graphic: **1024×500 PNG**
- Screenshots: **At least 2** (phone: 1080×1920 recommended)
- Short description: Max 80 characters
- Full description: Max 4000 characters

### Step 2 — Sign Your APK
In Android Studio:
```
Build → Generate Signed Bundle / APK
→ Create new keystore (SAVE THE .jks FILE SECURELY)
→ Release build type
→ Generate
```

### Step 3 — Play Console
1. Go to [play.google.com/console](https://play.google.com/console) ($25 one-time developer fee)
2. Create new app → Enter details
3. Upload AAB (preferred) or APK
4. Complete store listing, content rating, pricing
5. Submit for review (1–3 business days)

---

## 💰 AdMob Integration

### 1. Add AdMob to AndroidManifest.xml
```xml
<manifest>
  <application>
    <!-- Replace with your real App ID -->
    <meta-data
      android:name="com.google.android.gms.ads.APPLICATION_ID"
      android:value="ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX"/>
  </application>
</manifest>
```

### 2. Install Capacitor AdMob Plugin
```bash
npm install @capacitor-community/admob
npx cap sync
```

### 3. Replace Placeholder IDs in game.js
```javascript
// Find these lines and replace with real IDs:
ADMOB_BANNER:       'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
ADMOB_INTERSTITIAL: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
ADMOB_REWARDED:     'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX',
```

### 4. Add Ad Calls (in game.js)
```javascript
// Banner (show on Main Menu)
import { AdMob } from '@capacitor-community/admob';
AdMob.showBanner({ adId: CFG.ADMOB_BANNER, position: BannerAdPosition.BOTTOM_CENTER });

// Interstitial (show on Game Over)
await AdMob.prepareInterstitial({ adId: CFG.ADMOB_INTERSTITIAL });
await AdMob.showInterstitial();

// Rewarded (show on Revive button)
await AdMob.prepareRewardVideoAd({ adId: CFG.ADMOB_REWARDED });
const result = await AdMob.showRewardVideoAd();
if (result.type === RewardAdPluginEvents.Rewarded) { /* revive player */ }
```

### Ad Placement Strategy (Non-intrusive)
| Ad Type        | Trigger                        |
|---------------|-------------------------------|
| Banner        | Main Menu bottom               |
| Interstitial  | Every 3rd Game Over           |
| Rewarded      | Revive button on Game Over    |

---

## 📘 Facebook Instant Games

### Setup
1. Create app at [developers.facebook.com](https://developers.facebook.com)
2. Add "Instant Games" product
3. Replace in game.js: `FACEBOOK_APP_ID: 'YOUR_REAL_APP_ID'`
4. Upload game ZIP to FB Developer Console → Instant Games → Web Hosting

### Hosting
```bash
# Zip your game files
zip -r neondash.zip index.html style.css game.js
# Upload to FB Instant Games → Hosting tab
```

---

## 🔔 Push Notifications (Structure)

For Android push notifications via Capacitor:
```bash
npm install @capacitor/push-notifications
```

```javascript
// In your Capacitor app (main.ts or app startup):
import { PushNotifications } from '@capacitor/push-notifications';

// Request permission
await PushNotifications.requestPermissions();
await PushNotifications.register();

// Schedule daily reward reminder
// Use a backend (Firebase/OneSignal) to send:
// "Your daily reward is ready! 🎁" — every 24h
```

Recommended services: **OneSignal** (free tier) or **Firebase Cloud Messaging**.

---

## ⚙️ Customization Guide

### Add New Character
```javascript
// In CHARACTERS array (game.js, top):
{ name: 'NOVA', cost: 5000, color: 0xff8800, glow: 0xff6600, bodyColor: 0x882200 },
```

### Add New Power-Up
```javascript
// In POWERUPS array:
{ key: 'ghost', label: 'GHOST MODE', color: 0xffffff, icon: '👻' },
// Then handle in _activatePowerup() switch statement
```

### Change Game Speed
```javascript
CFG.BASE_SPEED = 4;   // Starting speed
CFG.MAX_SPEED  = 14;  // Max speed cap
CFG.SPEED_INC  = 0.0008; // How fast it accelerates
```

### Add Real Background Images
Replace the procedural city graphics with sprite loading in `preload()`:
```javascript
this.load.image('bg_city', 'assets/images/bg_city.png');
// Then in create(): this.add.image(240, 427, 'bg_city');
```

---

## 🔧 Performance Tips

- Target 60 FPS via Phaser's built-in RAF loop (already optimized)
- Object pooling is implemented for obstacles, coins, and power-ups
- Use `Phaser.Scale.FIT` for responsive scaling (already set)
- On low-end devices, reduce particle count in `_burst()`
- Disable city parallax on very old devices by checking `navigator.hardwareConcurrency`

---

## 📦 Asset Replacement

Replace procedural graphics with real sprites by adding to `BootScene.preload()`:
```javascript
// Sprites
this.load.spritesheet('player', 'assets/images/player.png', { frameWidth:64, frameHeight:96 });
this.load.image('obstacle_barrier', 'assets/images/barrier.png');
this.load.image('coin', 'assets/images/coin.png');
this.load.image('bg_city', 'assets/images/bg_city.png');

// Audio (replace Web Audio synth)
this.load.audio('bgm',    'assets/sounds/bgm.mp3');
this.load.audio('coin',   'assets/sounds/coin.mp3');
this.load.audio('jump',   'assets/sounds/jump.mp3');
this.load.audio('crash',  'assets/sounds/crash.mp3');
```

---

## 📊 Monetization Checklist

- [x] AdMob Banner placeholder
- [x] AdMob Interstitial placeholder  
- [x] AdMob Rewarded Video (Revive button)
- [x] Coin-based character unlock system
- [x] Daily rewards (player retention)
- [x] Daily missions (session length boost)
- [ ] In-App Purchases (add via Play Billing or Capacitor IAP plugin)
- [ ] Coin packs (e.g. 500 coins for $0.99)

---

## 🆘 Troubleshooting

| Issue | Fix |
|-------|-----|
| Black screen | Must run on HTTP server, not file:// |
| No sound on iOS | Add `Audio.resume()` in a user gesture handler |
| Slow on old Android | Reduce `_burst()` particle count to 4 |
| Phaser not loading | Check CDN URL or host Phaser locally |
| Touch not working | Ensure `touch-action: none` on body (already set in style.css) |

---

*NEON DASH — Built with Phaser 3 | MIT License | Ready for commercial publishing*
