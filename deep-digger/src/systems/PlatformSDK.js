// PlatformSDK.js – Connection to the CrazyGames SDK (ads, gameplay events, storage).
// The rest of the game only calls these functions – the details live here.
//
// The SDK script is in index.html: https://sdk.crazygames.com/crazygames-sdk-v3.js
// - On CrazyGames: real ads, cloud storage (for logged-in players).
// - On localhost (Live Server): the SDK shows test ads.
// - Elsewhere or without the SDK (e.g. an ad blocker blocks the script): the game still
//   runs; rewarded videos then give no reward, just a notice.
//
// The functions:
//   init()                            – start the SDK (once at game start, with await)
//   setGame(game)                     – hand over the Phaser game (to pause during ads)
//   gameplayStart() / gameplayStop()  – the player is actively playing / pause, menu …
//   happyTime()                       – a happy moment (new layer, new world …)
//   showRewardedAd(onSuccess, onFail) – rewarded video; onSuccess = give the reward
//   showMidgameAd(onDone)             – ad in between (e.g. on a world change)
//   storage()                         – CrazyGames data module, or null without SDK

import { DEBUG, BALANCE } from '../config/balance.js';
import { audio } from './AudioManager.js';

let sdk = null; // window.CrazyGames.SDK when ready
let game = null;
let gameplayRunning = false;
let adPlaying = false;
const sessionStart = Date.now();
let lastAdAt = 0; // when the last ad (any kind) ended or a break ad was requested
const adEndListeners = []; // called after every ad (e.g. reset the helpers' clock)

function log(message) {
  if (DEBUG) console.debug(`[PlatformSDK] ${message}`);
}

// Short notice at the bottom of the screen (without Phaser – works in every scene)
function toast(message) {
  const box = document.createElement('div');
  box.textContent = message;
  box.style.cssText =
    'position:fixed;left:50%;bottom:12%;transform:translateX(-50%);background:rgba(36,22,15,0.92);' +
    'color:#fff6e2;font:700 18px Fredoka,sans-serif;padding:10px 18px;border-radius:14px;z-index:1000;' +
    'border:3px solid #24160f;pointer-events:none;transition:opacity 0.4s';
  document.body.appendChild(box);
  setTimeout(() => (box.style.opacity = '0'), 1800);
  setTimeout(() => box.remove(), 2300);
}

// During ads: pause the game and mute it (required by CrazyGames)
function pauseForAd() {
  adPlaying = true;
  audio.setExternalMute('ad', true);
  if (game) game.pause();
}

function resumeAfterAd() {
  adPlaying = false;
  lastAdAt = Date.now();
  audio.setExternalMute('ad', false);
  if (game) game.resume();
  adEndListeners.forEach((fn) => fn());
}

export const PlatformSDK = {
  async init() {
    try {
      if (!window.CrazyGames || !window.CrazyGames.SDK) throw new Error('SDK script not loaded');
      // Wait at most 6 seconds – the game should never hang on the SDK
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000));
      await Promise.race([window.CrazyGames.SDK.init(), timeout]);
      sdk = window.CrazyGames.SDK;
      log(`init – environment: ${sdk.environment}`);
      // CrazyGames can turn the sound off (e.g. site settings) – that takes priority
      const applySettings = (settings) => audio.setExternalMute('platform', Boolean(settings && settings.muteAudio));
      applySettings(sdk.game.settings);
      sdk.game.addSettingsChangeListener(applySettings);
    } catch (error) {
      sdk = null;
      log(`no SDK (${error.message}) – running without it`);
    }
  },

  // No ads and no ad offers in the first minute of a session
  adsAllowed() {
    return Date.now() - sessionStart >= 60000;
  },

  setGame(phaserGame) {
    game = phaserGame;
  },

  onAdEnd(fn) {
    adEndListeners.push(fn);
  },

  // CrazyGames data module (same methods as localStorage), or null without SDK.
  // SaveManager adds the browser copy itself.
  storage() {
    return sdk && sdk.data && sdk.environment !== 'disabled' ? sdk.data : null;
  },

  gameplayStart() {
    if (gameplayRunning || adPlaying) return;
    gameplayRunning = true;
    log('gameplayStart');
    if (sdk) sdk.game.gameplayStart();
  },

  gameplayStop() {
    if (!gameplayRunning) return;
    gameplayRunning = false;
    log('gameplayStop');
    if (sdk) sdk.game.gameplayStop();
  },

  happyTime() {
    log('happyTime');
    if (sdk) sdk.game.happytime();
  },

  // Link to invite friends (null when the SDK cannot make one, e.g. outside CrazyGames)
  inviteLink() {
    try {
      return sdk?.game?.inviteLink?.({ ref: 'deepdigger' }) ?? null;
    } catch (error) {
      log(`inviteLink failed: ${error.message}`);
      return null;
    }
  },

  // CrazyGames' own "Invite" button (shown while playing)
  showInviteButton(show) {
    try {
      if (show) sdk?.game?.showInviteButton?.({ ref: 'deepdigger' });
      else sdk?.game?.hideInviteButton?.();
    } catch (error) {
      log(`invite button failed: ${error.message}`);
    }
  },

  // Rewarded video. Reward ONLY if the video was watched to the end.
  showRewardedAd(onSuccess, onFail) {
    if (adPlaying) return;
    if (sdk) adPlaying = true; // block a second tap before adStarted arrives
    if (!sdk) {
      // No SDK (e.g. testing without internet): still reward while developing,
      // only show a notice in the finished game
      if (DEBUG) {
        log('showRewardedAd → no SDK, rewarded right away (DEBUG)');
        if (onSuccess) onSuccess();
      } else {
        toast('Video not available right now');
        if (onFail) onFail();
      }
      return;
    }
    // gameplayStart after the ad comes from UIScene.update, and only once no pop-up is open
    this.gameplayStop();
    // Watchdog: if the SDK never answers, unblock the ad buttons again
    let started = false;
    const watchdog = setTimeout(() => {
      if (started) return;
      log('rewarded ad: no answer from the SDK – unblocking');
      adPlaying = false;
    }, 10000);
    sdk.ad.requestAd('rewarded', {
      adStarted: () => {
        started = true;
        pauseForAd();
      },
      adFinished: () => {
        clearTimeout(watchdog);
        resumeAfterAd();
        if (onSuccess) onSuccess();
        },
      adError: (error) => {
        clearTimeout(watchdog);
        log(`ad failed: ${error && error.code}`);
        resumeAfterAd();
        toast('Video not available right now');
        if (onFail) onFail(error);
        },
    });
  },

  // Midgame ad at a natural break (new layer). Own pacing on top of the SDK's 3 minutes:
  // nothing in the first minutes of a session, then at most every breakAdEveryMinutes.
  showBreakAd() {
    const now = Date.now();
    if (now - sessionStart < BALANCE.firstBreakAdMinutes * 60000) return;
    if (now - lastAdAt < BALANCE.breakAdEveryMinutes * 60000) return;
    lastAdAt = now; // also when nothing fills – no retry on every layer
    this.showMidgameAd();
  },

  // Ad in between (e.g. on a world change). The game always continues afterwards.
  showMidgameAd(onDone) {
    if (!sdk || adPlaying || !this.adsAllowed()) {
      if (onDone) onDone();
      return;
    }
    this.gameplayStop();
    const done = () => {
      resumeAfterAd();
      if (onDone) onDone();
    };
    sdk.ad.requestAd('midgame', {
      adStarted: () => pauseForAd(),
      adFinished: done,
      adError: done,
    });
  },
};
