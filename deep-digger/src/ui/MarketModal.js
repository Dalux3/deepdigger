// MarketModal.js – The ore market: eight "stocks" whose prices wander every few seconds.
// Buy low, sell high. Fills the whole screen:
//   landscape = stock list on the left, big 3D chart + Buy/Sell for the chosen stock on the right
//   portrait  = chart on top, stock list below
// A news ticker tells when a stock surges or crashes. Footer: storage upgrade, portfolio, Sell all.

import { PALETTE, css } from '../art/palette.js';
import { MARKET } from '../config/balance.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { ScrollList } from './ScrollList.js';
import { formatNumber, formatPrice } from './format.js';
import { floatText } from './FloatingText.js';
import { showGuide } from './HelpGuide.js';
import { bake, viewSize } from './helpers.js';

const UP = 0x2fa860;
const DOWN = 0xd9473a;
const CHART_BG = 0x1f1b2c;
const GAP = 14;
const TITLE_H = 70;
const FOOTER_H = 96; // portrait: 124 (two rows)
const ROW_H = 74;

// Price change since the round before: 0.05 = +5 %
function changeOf(entry) {
  const history = entry.history;
  const previous = history.length > 1 ? history[history.length - 2] : entry.factor;
  return entry.factor / previous - 1;
}

export function showMarket(scene) {
  const view = viewSize(scene);
  const portrait = view.height > view.width;
  const W = view.width - 40;
  const H = view.height - 44;
  const modal = openModal(scene, W, H);
  const { panel } = modal;
  const top = -H / 2;
  const left = -W / 2;
  let selected = 0;
  let hover = -1;
  let drawn = '';

  // --- Title row: title, news ticker, timer ---
  const title = scene.add.text(left + 24, top + 36, t('market'), { fontFamily: TITLE_FONT, fontSize: portrait ? '38px' : '44px', color: css(PALETTE.textDark) }).setOrigin(0, 0.5);
  panel.add([title, scene.add.image(left + 24 + title.width + 34, top + 36, 'iconMarket').setScale(0.8)]);
  const next = scene.add
    .text(W / 2 - 22, top + 36, '', { fontFamily: FONT_FAMILY, fontSize: '19px', fontStyle: '700', color: css(PALETTE.neutralDark) })
    .setOrigin(1, 0.5);
  const tickerW = portrait ? W - 28 : W - title.width - 360;
  const tickerX = portrait ? 0 : left + 24 + title.width + 90 + tickerW / 2;
  const tickerY = portrait ? top + 80 : top + 36;
  const ticker = scene.add.image(0, 0, '__DEFAULT');
  bake(ticker, `mktTicker${Math.round(tickerW)}`, { x: tickerX - tickerW / 2, y: tickerY - 20, w: tickerW, h: 40 }, (g) => {
    g.fillStyle(CHART_BG, 1).fillRoundedRect(tickerX - tickerW / 2, tickerY - 20, tickerW, 40, 14);
  });
  const tickerText = scene.add.text(tickerX, tickerY, '', { fontFamily: FONT_FAMILY, fontSize: '20px', fontStyle: '700', color: '#c8c0d8' }).setOrigin(0.5);
  panel.add([next, ticker, tickerText]);

  // --- Areas ---
  const bodyTop = top + (portrait ? 108 : TITLE_H + 8);
  const footerH = portrait ? 124 : FOOTER_H;
  const bodyH = H - (bodyTop - top) - footerH;
  const listW = portrait ? W - GAP * 2 : 410;
  const detailH = portrait ? Math.round(bodyH * 0.56) : bodyH;
  const detail = portrait
    ? { x: left + GAP, y: bodyTop, w: W - GAP * 2, h: detailH }
    : { x: left + GAP * 2 + listW, y: bodyTop, w: W - listW - GAP * 3, h: bodyH };
  const listArea = portrait
    ? { x: left + GAP, y: bodyTop + detailH + GAP, w: listW, h: bodyH - detailH - GAP }
    : { x: left + GAP, y: bodyTop, w: listW, h: bodyH };

  // --- Detail card ---
  const card = scene.add.image(0, 0, '__DEFAULT');
  bake(card, `mktCard${detail.w}x${detail.h}`, { x: detail.x, y: detail.y, w: detail.w, h: detail.h }, (g) => {
    g.fillStyle(PALETTE.creamDark, 1).fillRoundedRect(detail.x, detail.y, detail.w, detail.h, 18);
  });
  const dIcon = scene.add.image(detail.x + 48, detail.y + 52, 'stock_copper').setDisplaySize(80, 80);
  const dName = scene.add.text(detail.x + 100, detail.y + 12, '', { fontFamily: TITLE_FONT, fontSize: '32px', color: css(PALETTE.textDark) });
  const dPrice = scene.add.text(detail.x + 100, detail.y + 50, '', { fontFamily: TITLE_FONT, fontSize: '38px', color: css(PALETTE.textDark) });
  const dChange = scene.add.text(0, detail.y + 62, '', { fontFamily: TITLE_FONT, fontSize: '22px', color: '#2fa860' });
  const dOwned = scene.add
    .text(detail.x + detail.w - 18, detail.y + 14, '', { fontFamily: FONT_FAMILY, fontSize: '21px', fontStyle: '700', color: css(PALETTE.neutralDark) })
    .setOrigin(1, 0);
  const dProfit = scene.add.text(detail.x + detail.w - 18, detail.y + 46, '', { fontFamily: TITLE_FONT, fontSize: '28px', color: '#2fa860' }).setOrigin(1, 0);
  const buttonH = 66;
  const chart = { x: detail.x + 14, y: detail.y + 100, w: detail.w - 28, h: detail.h - 100 - buttonH - 28 };
  const graph = scene.add.graphics();
  const tip = scene.add
    .text(chart.x + 12, chart.y + 8, '', { fontFamily: FONT_FAMILY, fontSize: '18px', fontStyle: '700', color: '#ffffff', backgroundColor: '#00000066', padding: { x: 6, y: 3 } })
    .setDepth(5);
  const zone = scene.add.zone(chart.x, chart.y, chart.w, chart.h).setOrigin(0).setInteractive();
  const bw = (detail.w - 28 - GAP) / 2;
  const by = detail.y + detail.h - buttonH / 2 - 14;
  const buy = new Button(scene, detail.x + 14 + bw / 2, by, '', () => {
    if (economy.buyShares(MARKET.stocks[selected].id) > 0) audio.buy();
    refresh();
  }, { width: bw, height: buttonH, fontSize: 28, color: PALETTE.settings, colorDark: PALETTE.settingsDark });
  const sell = new Button(scene, detail.x + detail.w - 14 - bw / 2, by, t('marketSell'), () => {
    const id = MARKET.stocks[selected].id;
    const paid = economy.market[id].paid;
    const coins = economy.sellShares(id);
    if (coins > 0) popGain(coins - paid, sell.x, sell.y - 70);
    refresh();
  }, { width: bw, height: buttonH, fontSize: 28, color: PALETTE.prestige, colorDark: PALETTE.prestigeDark });
  panel.add([card, dIcon, dName, dPrice, dChange, dOwned, dProfit, graph, tip, zone, buy, sell]);

  // Gain / loss number above a button (inside the window, so the panel scale does not matter)
  function popGain(gain, x, y) {
    const label = scene.add
      .text(x, y, `${gain >= 0 ? '+' : '-'}${formatNumber(Math.abs(gain))}`, { fontFamily: TITLE_FONT, fontSize: '40px', color: css(gain >= 0 ? UP : DOWN), stroke: css(PALETTE.outline), strokeThickness: 7 })
      .setOrigin(0.5);
    panel.add(label);
    scene.tweens.add({ targets: label, y: y - 70, alpha: 0, duration: 1000, ease: 'Quad.easeOut', onComplete: () => label.destroy() });
  }

  // Hover / touch the chart: which round is this?
  const pick = (pointer) => {
    const history = economy.market[MARKET.stocks[selected].id].history;
    const local = pointer.worldX - (panel.x + chart.x * panel.scale);
    const k = local / (chart.w * panel.scale);
    hover = Math.max(0, Math.min(history.length - 1, Math.floor(k * history.length)));
  };
  zone.on('pointermove', pick);
  zone.on('pointerdown', pick);
  zone.on('pointerout', () => (hover = -1));

  // --- Stock list ---
  const list = new ScrollList(scene, panel, listArea.x + listArea.w / 2, listArea.y, listArea.w, listArea.h);
  const rowW = listArea.w - 24;
  const rows = MARKET.stocks.map((stock, i) => {
    const y = i * (ROW_H + 8);
    const c = list.container;
    const bgOff = scene.add.image(0, 0, '__DEFAULT');
    bake(bgOff, `mktRow${rowW}`, { x: -rowW / 2, y: y, w: rowW, h: ROW_H }, (g) => {
      g.fillStyle(PALETTE.creamShadow, 1).fillRoundedRect(-rowW / 2, y, rowW, ROW_H, 16);
      g.fillStyle(PALETTE.creamDark, 1).fillRoundedRect(-rowW / 2 + 3, y + 3, rowW - 6, ROW_H - 9, 13);
    });
    bgOff.setPosition(-rowW / 2, y);
    const bgOn = scene.add.image(0, 0, '__DEFAULT');
    bake(bgOn, `mktRowOn${rowW}`, { x: -rowW / 2, y: y, w: rowW, h: ROW_H }, (g) => {
      g.fillStyle(PALETTE.goldDark, 1).fillRoundedRect(-rowW / 2, y, rowW, ROW_H, 16);
      g.fillStyle(PALETTE.goldLight, 1).fillRoundedRect(-rowW / 2 + 3, y + 3, rowW - 6, ROW_H - 9, 13);
    });
    bgOn.setPosition(-rowW / 2, y);
    const icon = scene.add.image(-rowW / 2 + 40, y + ROW_H / 2 - 3, stock.icon).setDisplaySize(54, 54);
    const name = scene.add.text(-rowW / 2 + 78, y + 10, t(`stock_${stock.id}`), { fontFamily: TITLE_FONT, fontSize: '23px', color: css(PALETTE.textDark) });
    const price = scene.add.text(-rowW / 2 + 78, y + 38, '', { fontFamily: FONT_FAMILY, fontSize: '19px', fontStyle: '700', color: css(PALETTE.textDark) });
    const change = scene.add.text(rowW / 2 - 14, y + 10, '', { fontFamily: TITLE_FONT, fontSize: '21px', color: '#2fa860' }).setOrigin(1, 0);
    const owned = scene.add.text(rowW / 2 - 14, y + 40, '', { fontFamily: FONT_FAMILY, fontSize: '17px', fontStyle: '700', color: css(PALETTE.neutralDark) }).setOrigin(1, 0);
    const spark = scene.add.graphics();
    const hit = scene.add.zone(-rowW / 2, y, rowW, ROW_H).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', (pointer) => {
      if (!list.clickAllowed(pointer)) return;
      selected = i;
      hover = -1;
      audio.click();
      refresh();
    });
    c.add([bgOff, bgOn, icon, name, price, change, owned, spark, hit]);
    return { stock, bgOn, price, change, owned, spark, y };
  });
  list.setContentHeight(rows.length * (ROW_H + 8));

  // --- Footer: storage, portfolio, sell all, close ---
  const footerY = H / 2 - footerH / 2 - 2;
  const storageW = portrait ? 200 : 330;
  const storage = new Button(scene, left + GAP + storageW / 2, footerY + (portrait ? -30 : 0), '', () => {
    if (economy.buyStorageUpgrade()) {
      audio.buy();
      saveGame();
    }
    refresh();
  }, { width: storageW, height: portrait ? 52 : 66, fontSize: portrait ? 20 : 25, icon: 'coin', iconSize: 28, color: PALETTE.shop, colorDark: PALETTE.shopDark });
  const closeW = portrait ? 150 : 210;
  const close = new Button(scene, W / 2 - GAP - closeW / 2, footerY + (portrait ? 30 : 0), t('close'), () => modal.close(), { width: closeW, height: portrait ? 52 : 66, fontSize: 28, ...CLOSE_STYLE });
  const sellAllW = portrait ? 150 : 220;
  const sellAll = new Button(scene, W / 2 - GAP - closeW - GAP - sellAllW / 2 - (portrait ? -closeW - GAP : 0), footerY + (portrait ? -30 : 0), t('marketSellAll'), () => {
    const paid = economy.portfolio.paid;
    const coins = economy.sellAllShares();
    if (coins > 0) {
      audio.coin();
      popGain(coins - paid, sellAll.x, sellAll.y - 70);
    }
    refresh();
  }, { width: sellAllW, height: portrait ? 52 : 66, fontSize: 24, color: PALETTE.prestige, colorDark: PALETTE.prestigeDark });
  const portfolio = scene.add
    .text(left + GAP + (portrait ? 0 : storageW + 28), footerY + (portrait ? 30 : 0), '', { fontFamily: FONT_FAMILY, fontSize: portrait ? '19px' : '22px', fontStyle: '700', color: css(PALETTE.textDark) })
    .setOrigin(0, 0.5);
  panel.add([storage, sellAll, close, portfolio]);

  // --- Updating ---

  function refresh() {
    const stock = MARKET.stocks[selected];
    const entry = economy.market[stock.id];
    const delta = changeOf(entry);
    const color = delta >= 0 ? UP : DOWN;
    dIcon.setTexture(stock.icon).setDisplaySize(80, 80);
    dName.setText(t(`stock_${stock.id}`));
    dPrice.setText(formatPrice(economy.sharePrice(stock.id)));
    dChange.setText(`${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta * 100).toFixed(1)}%`).setColor(css(color)).setX(dPrice.x + dPrice.width + 14);
    dOwned.setText(t('marketOwned', { n: entry.shares, max: economy.maxShares }));
    const gain = entry.shares * economy.sharePrice(stock.id) - entry.paid;
    dProfit.setText(entry.shares > 0 ? `${gain >= 0 ? '+' : '-'}${formatNumber(Math.abs(gain))}` : '').setColor(css(gain >= 0 ? UP : DOWN));
    const buyable = economy.sharesBuyable(stock.id);
    buy.setLabel(t('marketBuy', { n: buyable || economy.shareBuyStep }));
    buy.setColors(buyable > 0 ? PALETTE.settings : PALETTE.neutral, buyable > 0 ? PALETTE.settingsDark : PALETTE.neutralDark);
    sell.setColors(entry.shares > 0 ? PALETTE.prestige : PALETTE.neutral, entry.shares > 0 ? PALETTE.prestigeDark : PALETTE.neutralDark);

    // List rows
    for (const row of rows) {
      const e = economy.market[row.stock.id];
      const d = changeOf(e);
      row.bgOn.setVisible(row.stock.id === stock.id);
      row.price.setText(formatPrice(economy.sharePrice(row.stock.id)));
      row.change.setText(`${d >= 0 ? '▲' : '▼'}${Math.abs(d * 100).toFixed(1)}%`).setColor(css(d >= 0 ? UP : DOWN));
      row.owned.setText(e.shares > 0 ? t('marketOwned', { n: e.shares, max: economy.maxShares }) : '');
    }

    // News ticker
    const news = economy.marketNews;
    if (news) {
      const name = t(`stock_${news.id}`);
      tickerText.setText(`${news.dir > 0 ? '▲' : '▼'} ${t(news.key, { name })}`).setColor(news.dir > 0 ? '#6df0a0' : '#ff8a7a');
    } else tickerText.setText(t('marketNoNews')).setColor('#c8c0d8');
    next.setText(t('marketNext', { s: Math.max(1, Math.ceil(MARKET.tickSeconds - economy.marketTimer)) }));

    // Portfolio and storage
    const { value, paid } = economy.portfolio;
    const profit = value - paid;
    portfolio.setText(`${t('marketPortfolio')}: ${formatNumber(value)}  (${profit >= 0 ? '+' : '-'}${formatNumber(Math.abs(profit))})`).setColor(css(paid > 0 ? (profit >= 0 ? UP : DOWN) : PALETTE.textDark));
    sellAll.setColors(value > 0 ? PALETTE.prestige : PALETTE.neutral, value > 0 ? PALETTE.prestigeDark : PALETTE.neutralDark);
    const cost = economy.storageUpgradeCost;
    storage.setIconVisible(cost !== null);
    storage.setLabel(cost === null ? t('marketStorageMax') : `${t('marketStorage', { n: MARKET.sharesPerLevel })} ${formatPrice(cost)}`);
    const affordable = cost !== null && economy.coins >= cost;
    storage.setColors(affordable ? PALETTE.shop : PALETTE.neutral, affordable ? PALETTE.shopDark : PALETTE.neutralDark);

    // Charts only when something changed
    const signature = `${selected}|${hover}|${entry.history.length}|${entry.factor}|${rows.map((r) => economy.market[r.stock.id].factor).join()}`;
    if (signature === drawn) return;
    drawn = signature;
    drawChart3d(graph, chart, entry.history, stock.color, hover);
    const unit = economy.sharePrice(stock.id) / entry.factor;
    tip.setText(hover >= 0 ? `${formatPrice(entry.history[hover] * unit)}` : `${t('marketHigh')} ${formatNumber(Math.ceil(Math.max(...entry.history) * unit))}   ${t('marketLow')} ${formatNumber(Math.ceil(Math.min(...entry.history) * unit))}`);
    for (const row of rows) {
      const e = economy.market[row.stock.id];
      drawSpark(row.spark, rowW / 2 - 262, row.y + ROW_H / 2 - 14, 80, 28, e.history, delta0(e) >= 0 ? UP : DOWN);
    }
  }
  const delta0 = (e) => e.history[e.history.length - 1] - e.history[0];

  refresh();
  if (!economy.marketGuideSeen) {
    economy.marketGuideSeen = true;
    saveGame();
    showGuide(scene, { pages: ['market'] }); // on top of the market window
  }
  const timer = scene.time.addEvent({ delay: 250, loop: true, callback: refresh });
  modal.root.once('destroy', () => {
    timer.remove();
    list.destroy();
  });
  return modal;
}

// Tiny line chart in a list row
function drawSpark(g, x, y, w, h, history, color) {
  g.clear();
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(0.02, max - min);
  g.lineStyle(3, color, 1);
  g.beginPath();
  history.forEach((value, i) => {
    const px = x + (i / (history.length - 1)) * w;
    const py = y + h - ((value - min) / span) * h;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  });
  g.strokePath();
}

// A "3D" bar chart: every price is a bar with a lit top and a dark side, standing on a floor with
// perspective lines. Green = rose since the round before, red = fell; the newest bar glows in the
// color of the stock. A thin line connects the bar tops.
function drawChart3d(g, { x, y, w, h }, history, accent, hover) {
  g.clear();
  g.fillGradientStyle(0x2c2640, 0x2c2640, CHART_BG, CHART_BG, 1).fillRoundedRect(x, y, w, h, 14);
  const n = history.length;
  const floorH = Math.min(46, h * 0.2);
  const base = y + h - floorH; // where the bars stand
  const innerTop = y + 34;
  const barArea = base - innerTop;
  const step = (w - 40) / n;
  const bw = step * 0.62;
  const dx = Math.min(10, bw * 0.55); // depth of the bars (to the upper right)
  const dy = dx * 0.7;
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(0.05, max - min);
  const low = min - span * 0.35; // bars never start at zero – the differences stay visible
  const heightOf = (value) => Math.max(8, ((value - low) / (max - low)) * (barArea - dy));

  // Floor: perspective lines to a vanishing point above the chart
  const vx = x + w / 2;
  g.fillStyle(0x000000, 0.28).fillRect(x, base, w, y + h - base);
  g.lineStyle(1, 0xffffff, 0.1);
  for (let i = 0; i <= 12; i++) g.lineBetween(x + (w * i) / 12, y + h, vx + (i - 6) * (w / 12) * 0.35, base);
  for (let i = 1; i <= 3; i++) {
    const k = i / 4;
    const ly = base + (y + h - base) * k * k;
    g.lineBetween(x, ly, x + w, ly);
  }
  // Price lines behind the bars
  g.lineStyle(1, 0xffffff, 0.1);
  for (let i = 1; i <= 3; i++) g.lineBetween(x + 10, base - (barArea * i) / 4, x + w - 10, base - (barArea * i) / 4);

  const tops = [];
  history.forEach((value, i) => {
    const prev = i > 0 ? history[i - 1] : value;
    const up = value >= prev;
    const latest = i === n - 1;
    const base3 = latest ? accent : up ? 0x3fcf7a : 0xe0574a;
    const light = shade(base3, 1.35);
    const dark = shade(base3, 0.55);
    const bx = x + 20 + i * step;
    const bh = heightOf(value);
    const top = base - bh;
    const lit = i === hover;
    // Shadow on the floor
    g.fillStyle(0x000000, 0.25).fillPoints([{ x: bx, y: base }, { x: bx + bw, y: base }, { x: bx + bw + dx + 5, y: base - dy + 4 }, { x: bx + dx + 5, y: base - dy + 4 }], true);
    // Side (dark)
    g.fillStyle(dark, 1).fillPoints([{ x: bx + bw, y: top }, { x: bx + bw + dx, y: top - dy }, { x: bx + bw + dx, y: base - dy }, { x: bx + bw, y: base }], true);
    // Front (gradient)
    g.fillGradientStyle(lit ? 0xffffff : light, lit ? 0xffffff : light, base3, base3, 1).fillRect(bx, top, bw, bh);
    // Top (light)
    g.fillStyle(shade(light, 1.15), 1).fillPoints([{ x: bx, y: top }, { x: bx + dx, y: top - dy }, { x: bx + bw + dx, y: top - dy }, { x: bx + bw, y: top }], true);
    if (latest) {
      g.fillStyle(accent, 0.18).fillRect(bx - 4, top - dy - 6, bw + dx + 8, bh + dy + 6);
    }
    tops.push({ x: bx + bw / 2, y: top });
  });

  // Line over the tops with a dot on the newest price
  g.lineStyle(2.5, 0xffffff, 0.85);
  g.beginPath();
  tops.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y - 2) : g.lineTo(p.x, p.y - 2)));
  g.strokePath();
  const last = tops[tops.length - 1];
  g.fillStyle(0xffffff, 1).fillCircle(last.x, last.y - 2, 6);
  g.fillStyle(accent, 1).fillCircle(last.x, last.y - 2, 3.5);
  if (hover >= 0) {
    const p = tops[hover];
    g.lineStyle(1.5, 0xffffff, 0.6).lineBetween(p.x, p.y, p.x, y + 30);
  }
}

// Brighter (k > 1) or darker (k < 1) version of a color
function shade(color, k) {
  const part = (shift) => Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * k))) << shift;
  return part(16) | part(8) | part(0);
}
