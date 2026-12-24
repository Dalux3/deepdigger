// ProgressModal.js – The "Progress" window: goal chain + quests, awards, album and records.
// One list per tab (ScrollList). Rewards are claimed with a button on the row.

import { PALETTE, css } from '../art/palette.js';
import { t, worldName, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { LAYERS_PER_WORLD } from '../config/worlds.js';
import { COLLECTION_TRAITS, COLLECTION_EVENTS, GOALS, QUEST_BONUS } from '../config/progress.js';
import { economy } from '../systems/Economy.js';
import * as Progress from '../systems/Progress.js';
import { currentEvent } from '../systems/Calendar.js';
import { saveGame } from '../systems/GameState.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { audio } from '../systems/AudioManager.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { ScrollList } from './ScrollList.js';
import { bake } from './helpers.js';
import { formatNumber } from './format.js';
import { playMini } from './MiniGames.js';
import { addRewardIcons } from './RewardIcons.js';
import { MINI } from '../config/active.js';
import { PATHS, TOOLS } from '../systems/MetaData.js';

const WIDTH = 780;
const HEIGHT = 740;
const ROW_W = 700;
const ROW_H = 80;
const ROW_GAP = 8;
const TABS = ['Quests', 'Awards', 'Album', 'Play', 'Style', 'Records'];

export function showProgress(scene, { tab = 0 } = {}) {
  const modal = openModal(scene, WIDTH, HEIGHT);
  const { panel } = modal;
  let tabIndex = tab;
  let list = null;

  const title = scene.add
    .text(0, -HEIGHT / 2 + 44, t('progress'), { fontFamily: TITLE_FONT, fontSize: '44px', color: css(PALETTE.textDark) })
    .setOrigin(0.5);
  const trophy = scene.add.image(-title.width / 2 - 36, -HEIGHT / 2 + 44, 'iconTrophy').setScale(0.9);
  panel.add([title, trophy]);

  // Tabs
  const tabButtons = TABS.map((name, i) => {
    const button = new Button(scene, -310 + i * 124, -HEIGHT / 2 + 104, t(`tab${name}`), () => select(i), { width: 118, height: 50, fontSize: 21 });
    panel.add(button);
    return button;
  });

  const listY = -HEIGHT / 2 + 146;
  const listHeight = HEIGHT - 146 - 96;

  const closeButton = new Button(scene, 0, HEIGHT / 2 - 48, t('close'), () => modal.close(), { width: 220, height: 62, fontSize: 30, ...CLOSE_STYLE });
  const allButton = new Button(scene, 140, HEIGHT / 2 - 48, '', () => {
    const n = Progress.claimAll(economy);
    if (!n) return;
    audio.levelUp();
    saveGame();
    toast(t('claimedAll', { n }));
    select(tabIndex, true);
  }, { width: 320, height: 62, fontSize: 26, color: PALETTE.play, colorDark: PALETTE.playDark });
  panel.add([closeButton, allButton]);

  // "Reward claimed!" rises in the middle of the window
  const toast = (message) => {
    const text = scene.add
      .text(0, 0, message, { fontFamily: TITLE_FONT, fontSize: '40px', color: css(PALETTE.gold), stroke: css(PALETTE.outline), strokeThickness: 8 })
      .setOrigin(0.5);
    panel.add(text);
    scene.tweens.add({ targets: text, y: -90, alpha: 0, duration: 1100, ease: 'Quad.easeOut', onComplete: () => text.destroy() });
  };

  // --- Rows ---

  const header = (y, text, color = PALETTE.neutralDark) => {
    const label = scene.add.text(-ROW_W / 2 + 6, y + 14, text, { fontFamily: TITLE_FONT, fontSize: '26px', color: css(color) }).setOrigin(0, 0.5);
    list.container.add(label);
    return y + 38;
  };

  // spec: { icon, title, sub, value, target, reward, state: 'claim' | 'progress' | 'done', onClaim, tint }
  const row = (y, spec) => {
    const c = list.container;
    const claim = spec.state === 'claim';
    const bg = scene.add.image(0, 0, '__DEFAULT');
    bake(bg, claim ? 'progRowClaim' : 'progRow', { x: -ROW_W / 2 - 4, y: y - 4, w: ROW_W + 8, h: ROW_H + 8 }, (g) => {
      const x = -ROW_W / 2 - 4;
      g.fillStyle(claim ? PALETTE.goldDark : PALETTE.creamShadow, 1).fillRoundedRect(x, y - 4, ROW_W + 8, ROW_H + 8, 20);
      g.fillStyle(claim ? PALETTE.goldLight : PALETTE.creamDark, 1).fillRoundedRect(x + 4, y, ROW_W, ROW_H - 4, 16);
    });
    bg.setPosition(-ROW_W / 2 - 4, y - 4);
    c.add(bg);
    const alpha = spec.state === 'done' ? 0.55 : 1;
    const icon = scene.add.image(-ROW_W / 2 + 44, y + ROW_H / 2 - 2, spec.icon ?? 'iconStar').setDisplaySize(50, 50).setAlpha(alpha);
    if (spec.tint) icon.setTint(spec.tint);
    c.add(icon);
    c.add(scene.add.text(-ROW_W / 2 + 84, y + 12, spec.title, { fontFamily: TITLE_FONT, fontSize: '23px', color: css(PALETTE.textDark) }).setAlpha(alpha));
    if (spec.sub) {
      c.add(scene.add.text(-ROW_W / 2 + 84, y + 37, spec.sub, { fontFamily: FONT_FAMILY, fontSize: '16px', fontStyle: '600', color: css(PALETTE.neutralDark) }).setAlpha(alpha));
    }
    // Progress bar + numbers
    if (spec.target !== undefined && spec.state !== 'done') {
      const barX = -ROW_W / 2 + 84;
      const ratio = Math.min(1, spec.value / spec.target);
      c.add(scene.add.rectangle(barX, y + 62, 230, 10, PALETTE.barBack).setOrigin(0, 0.5));
      if (ratio > 0) c.add(scene.add.rectangle(barX, y + 62, Math.max(8, 230 * ratio), 10, claim ? PALETTE.gold : PALETTE.clover).setOrigin(0, 0.5));
      c.add(
        scene.add
          .text(barX + 240, y + 62, `${formatNumber(Math.floor(spec.value))} / ${formatNumber(spec.target)}`, { fontFamily: FONT_FAMILY, fontSize: '15px', fontStyle: '700', color: css(PALETTE.neutralDark) })
          .setOrigin(0, 0.5)
      );
    }
    // Reward
    if (spec.reward && spec.state !== 'done') {
      addRewardIcons(scene, c, 40, y + 28, Progress.previewReward(economy, spec.reward));
    }
    if (spec.state === 'action') {
      const button = new Button(scene, ROW_W / 2 - 80, y + ROW_H / 2 - 2, spec.actionLabel, () => {
        if (!list.clickAllowed(scene.input.activePointer) || spec.disabled) return;
        spec.onAction();
      }, spec.disabled
        ? { width: 130, height: 52, fontSize: 22, color: PALETTE.neutral, colorDark: PALETTE.neutralDark }
        : { width: 130, height: 52, fontSize: 24, color: PALETTE.settings, colorDark: PALETTE.settingsDark });
      c.add(button);
    }
    if (claim) {
      const button = new Button(scene, ROW_W / 2 - 80, y + ROW_H / 2 - 2, t('claim'), () => {
        if (!list.clickAllowed(scene.input.activePointer)) return;
        const paid = spec.onClaim();
        if (!paid) return;
        audio.levelUp();
        saveGame();
        toast(t('claimedToast'));
        select(tabIndex, true);
      }, { width: 130, height: 52, fontSize: 24, color: PALETTE.play, colorDark: PALETTE.playDark });
      c.add(button);
    } else if (spec.state === 'done') {
      c.add(scene.add.text(ROW_W / 2 - 80, y + ROW_H / 2 - 2, t('claimed'), { fontFamily: TITLE_FONT, fontSize: '22px', color: css(PALETTE.cloverDark) }).setOrigin(0.5));
    }
    return y + ROW_H + ROW_GAP;
  };

  const rewardState = (done, claimed) => (claimed ? 'done' : done ? 'claim' : 'progress');

  // --- Tabs ---

  const buildQuests = (y) => {
    // Weekly event
    const { def, daysLeft } = currentEvent();
    y = row(y, {
      icon: 'iconStar',
      tint: def.color,
      title: t('eventNow', { name: t(`event_${def.id}`) }),
      sub: `${t(`event_${def.id}_desc`)} · ${daysLeft === 1 ? t('eventLeft1') : t('eventLeft', { n: daysLeft })}`,
      state: 'info',
    });
    y = header(y + 4, t('goalNext'));
    const goal = Progress.currentGoal(economy);
    if (goal) {
      y = row(y, {
        icon: 'iconTrophy',
        title: t(`goal_${goal.def.id}`, { n: goal.target }),
        sub: `${goal.index + 1} / ${GOALS.length}`,
        value: goal.value,
        target: goal.target,
        reward: goal.def.reward,
        state: goal.done ? 'claim' : 'progress',
        onClaim: () => Progress.claimGoal(economy),
      });
    } else {
      y = row(y, { icon: 'iconTrophy', title: t('goalAllDone'), state: 'info' });
    }
    for (const kind of ['daily', 'weekly']) {
      y = header(y + 4, t(kind === 'daily' ? 'dailyQuests' : 'weeklyQuests'));
      for (const q of Progress.questList(economy).filter((e) => e.kind === kind)) {
        y = row(y, {
          icon: 'iconStar',
          title: t(`quest_${q.def.id}`, { n: q.target }),
          value: q.value,
          target: q.target,
          reward: q.def.reward,
          state: rewardState(q.done, q.claimed),
          onClaim: () => Progress.claimQuest(economy, kind, q.index),
        });
      }
      const items = kind === 'daily' ? economy.meta.quests.items : economy.meta.quests.weekItems;
      const bonusDone = kind === 'daily' ? economy.meta.quests.dayBonus : economy.meta.quests.weekBonus;
      y = row(y, {
        icon: 'iconGift',
        title: t('questBonus'),
        value: items.filter((i) => i.claimed).length,
        target: Math.max(1, items.length),
        reward: QUEST_BONUS[kind],
        state: rewardState(Progress.bonusReady(economy, kind), bonusDone),
        onClaim: () => Progress.claimQuestBonus(economy, kind),
      });
    }
    return y;
  };

  const buildAwards = (y) => {
    const families = Progress.achievementList(economy).map((f) => {
      const next = f.tiers.find((x) => !x.claimed);
      return { f, next, claimable: next?.done === true };
    });
    // Claimable first, finished last
    families.sort((a, b) => Number(b.claimable) - Number(a.claimable) || Number(!a.next) - Number(!b.next));
    for (const { f, next } of families) {
      const claimedCount = f.tiers.filter((x) => x.claimed).length;
      y = row(y, {
        icon: 'iconTrophy',
        tint: next ? undefined : 0xaaaaaa,
        title: `${t(`ach_${f.def.id}`)}  ${claimedCount}/${f.tiers.length}`,
        sub: t(`ach_${f.def.id}_desc`, { n: formatNumber(next ? next.target : f.tiers[f.tiers.length - 1].target) }),
        value: f.value,
        target: next ? next.target : 1,
        reward: next?.reward,
        state: next ? rewardState(next.done, false) : 'done',
        onClaim: () => Progress.claimAchievement(economy, f.def.id, next.tier),
      });
    }
    return y;
  };

  const buildAlbum = (y) => {
    const c = economy.meta.collection;
    y = row(y, { icon: 'depthIcon', title: `${t('tabAlbum')}: ${Progress.collectionCount(economy)}`, state: 'info' });
    const rewards = Progress.collectionRewards(economy);
    const worlds = Object.keys(c.deepest).map(Number);
    for (const world of worlds) {
      const reward = rewards.find((r) => r.key === `world${world}`);
      y = row(y, {
        icon: 'depthIcon',
        title: worldName(world),
        sub: t('albumWorld', { name: worldName(world), n: Math.min(c.deepest[world], LAYERS_PER_WORLD), total: LAYERS_PER_WORLD }),
        value: Math.min(c.deepest[world], LAYERS_PER_WORLD),
        target: LAYERS_PER_WORLD,
        reward: reward.reward,
        state: rewardState(reward.done, reward.claimed),
        onClaim: () => Progress.claimCollection(economy, reward.key),
      });
    }
    for (const [key, ids, found, prefix, label] of [
      ['traits', COLLECTION_TRAITS, c.traits, 'trait_', 'albumRocks'],
      ['events', COLLECTION_EVENTS, c.events, 'cevent_', 'albumEvents'],
    ]) {
      const reward = rewards.find((r) => r.key === key);
      y = row(y, {
        icon: key === 'traits' ? 'iconGem' : 'iconBat',
        title: t(label),
        sub: ids.map((id) => (found[id] ? t(prefix + id) : t('albumUnknown'))).join(', '),
        value: ids.filter((id) => found[id]).length,
        target: ids.length,
        reward: reward.reward,
        state: rewardState(reward.done, reward.claimed),
        onClaim: () => Progress.claimCollection(economy, key),
      });
    }
    return y;
  };

  const buildRecords = (y) => {
    const meta = economy.meta;
    const deepest = Math.max(0, ...Object.values(meta.collection.deepest));
    const rows = [
      ['recordCombo', `x${meta.records.combo ?? 0}`],
      ['recordHit', formatNumber(meta.records.hit ?? 0)],
      ['recordLayer', String(deepest)],
      ['recordStreak', String(meta.bestStreak)],
      ['recordBlocks', formatNumber(economy.statCount('blocks'))],
      ['recordCoins', formatNumber(economy.lifetimeCoins)],
    ];
    for (const [key, value] of rows) {
      y = row(y, { icon: 'iconStar', title: t(key), sub: value, state: 'info' });
    }
    return y;
  };

  // Mini games: a few plays per day each
  const buildPlay = (y) => {
    // Daily Deep Expedition (needs the unlock; one per day, streak survives one missed day)
    if (Progress.isUnlocked(economy, 'expedition')) {
      const ex = Progress.expeditionState(economy);
      const busy = economy.mod?.id === 'boss' || economy.mod?.id === 'expedition';
      y = row(y, {
        icon: 'chest',
        title: t('expeditionTitle'),
        sub: ex.ready ? t('expeditionHint') : t('expeditionDone') + (ex.streak > 0 ? ` · ${t('expeditionStreak', { n: ex.streak })}` : ''),
        state: ex.ready ? 'action' : 'info',
        actionLabel: t('expeditionGo'),
        disabled: busy,
        onAction: () => {
          modal.close();
          economy.startExpedition();
        },
      });
      if (ex.ready && ex.streak > 0) y = row(y, { icon: 'iconStar', title: t('expeditionStreak', { n: ex.streak }), sub: `+${Math.round(Math.min(1, 0.1 * ex.streak) * 100)}%`, state: 'info' });
    }
    for (const id of MINI.games) {
      const left = Progress.miniLeft(economy, id);
      y = row(y, {
        icon: id === 'sorting' ? 'iconGem' : id === 'hunt' ? 'chest' : 'iconCart',
        title: t(`mini_${id}`),
        sub: left > 0 ? `${t(`mini_${id}_hint`)}  ${t('miniLeft', { n: left })}` : t('miniNone'),
        state: 'action',
        actionLabel: t('play'),
        disabled: left <= 0,
        onAction: () => playMini(scene, id, () => list && select(tabIndex, true)),
      });
    }
    // Invite: copy the CrazyGames invite link
    return row(y, {
      icon: 'iconGift',
      title: t('inviteTitle'),
      sub: t('inviteHint'),
      state: 'action',
      actionLabel: t('inviteCopy'),
      onAction: () => {
        const link = PlatformSDK.inviteLink();
        if (!link) return toast(t('inviteNone'));
        navigator.clipboard?.writeText(link).then(() => toast(t('inviteCopied')), () => toast(link));
      },
    });
  };

  // Playstyle: path (click / idle) and tool
  const buildStyle = (y) => {
    const meta = economy.meta;
    y = header(y, t('stylePath'));
    for (const id of PATHS) {
      const name = id[0].toUpperCase() + id.slice(1);
      y = row(y, {
        icon: id === 'click' ? 'pickaxe' : id === 'idle' ? 'gear' : 'iconStar',
        title: t(`path${name}`),
        sub: t(`path${name}_desc`),
        state: 'action',
        actionLabel: meta.path === id ? t('styleActive') : t('select'),
        disabled: meta.path === id,
        onAction: () => (meta.path = id, economy.emit('change'), saveGame(), select(tabIndex, true)),
      });
    }
    y = header(y + 4, t('styleTool'));
    for (const id of TOOLS) {
      const name = id[0].toUpperCase() + id.slice(1);
      y = row(y, {
        icon: id === 'pickaxe' ? 'pickaxe' : id === 'drill' ? 'iconDrill' : 'iconDynamiteBot',
        title: t(`tool${name}`),
        sub: t(`tool${name}_desc`),
        state: 'action',
        actionLabel: meta.tool === id ? t('styleActive') : t('select'),
        disabled: meta.tool === id,
        onAction: () => (meta.tool = id, economy.emit('change'), saveGame(), select(tabIndex, true)),
      });
    }
    return y;
  };

  const builders = [buildQuests, buildAwards, buildAlbum, buildPlay, buildStyle, buildRecords];

  function select(index, keepScroll = false) {
    const scroll = keepScroll && list ? list.scroll : 0;
    tabIndex = index;
    if (list) list.destroy();
    list = new ScrollList(scene, panel, 0, listY, ROW_W + 24, listHeight);
    // Rows are positioned from y = 0 at the list top
    const end = builders[index](0);
    list.setContentHeight(end + 8);
    list.setScroll(scroll);
    // "Claim all" only when more than one reward waits
    const waiting = Progress.rewardCount(economy);
    allButton.setVisible(waiting > 1).setLabel(t('claimAll', { n: waiting }));
    closeButton.x = waiting > 1 ? -180 : 0;
    tabButtons.forEach((button, i) =>
      i === index ? button.setColors(PALETTE.play, PALETTE.playDark) : button.setColors(PALETTE.neutral, PALETTE.neutralDark)
    );
  }

  modal.root.once('destroy', () => list && list.destroy());
  select(tabIndex);
  return modal;
}
