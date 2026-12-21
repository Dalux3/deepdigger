// MarketModal.js – The ore market: three "stocks" whose prices wander every few seconds.
// Buy low, sell high. Fills the whole screen: landscape = three wide columns,
// portrait = three rows. Each stock: name, price, change, big chart, owned shares, Buy / Sell.

import { PALETTE, css } from '../art/palette.js';
import { MARKET } from '../config/balance.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { formatNumber, formatPrice } from './format.js';
import { floatText } from './FloatingText.js';
import { showGuide } from './HelpGuide.js';
import { viewSize } from './helpers.js';

const UP = 0x2fa860;
const DOWN = 0xd9473a;
const CHART_BG = 0x2e2a3a;
const TITLE_H = 84;
const FOOTER_H = 110; // (+30 in portrait for the price timer)
const GAP = 16;

export function showMarket(scene) {
  const view = viewSize(scene);
  const portrait = view.height > view.width;
  // As big as the screen (Modal keeps a small margin)
  const W = view.width - 40;
  const H = view.height - 44;
  const modal = openModal(scene, W, H);
  const { panel } = modal;
  const top = -H / 2;
  const left = -W / 2;

  const title = scene.add
    .text(18, top + 46, t('market'), { fontFamily: TITLE_FONT, fontSize: '46px', color: css(PALETTE.textDark) })
    .setOrigin(0.5);
  panel.add([title, scene.add.image(-title.width / 2 - 26, top + 46, 'iconMarket').setScale(0.9)]);

  // One card per stock: side by side in landscape, below each other in portrait
  const count = MARKET.stocks.length;
  const areaW = W - GAP * 2;
  const areaH = H - TITLE_H - FOOTER_H - (portrait ? 30 : 0);
  const cardW = portrait ? areaW : (areaW - GAP * (count - 1)) / count;
  const cardH = portrait ? (areaH - GAP * (count - 1)) / count : areaH;

  const rows = MARKET.stocks.map((stock, i) => {
    const x = left + GAP + (portrait ? 0 : i * (cardW + GAP));
    const y = top + TITLE_H + (portrait ? i * (cardH + GAP) : 0);
    const headH = portrait ? 66 : 92;
    const buttonH = portrait ? 64 : 72;
    // Landscape: Buy/Sell side by side under the chart. Portrait: stacked right of the chart (taller chart).
    const sideW = 150;
    const chart = portrait
      ? { x: x + 14, y: y + headH, w: cardW - 28 - sideW - 12, h: cardH - headH - 14 }
      : { x: x + 14, y: y + headH, w: cardW - 28, h: cardH - headH - buttonH - 26 };

    const bg = scene.add.graphics();
    bg.fillStyle(PALETTE.creamDark, 1).fillRoundedRect(x, y, cardW, cardH, 18);
    const icon = scene.add.image(x + 34, y + (portrait ? 32 : 40), stock.icon);
    icon.setScale((portrait ? 44 : 56) / Math.max(icon.width, icon.height));
    const text = (tx, ty, size, font = TITLE_FONT) =>
      scene.add.text(tx, ty, '', { fontFamily: font, fontSize: `${size}px`, fontStyle: font === FONT_FAMILY ? '700' : '', color: css(PALETTE.textDark) });
    const nameX = x + (portrait ? 64 : 72);
    const name = text(nameX, y + (portrait ? 6 : 10), portrait ? 22 : 28).setText(t(`stock_${stock.id}`));
    const price = text(nameX, y + (portrait ? 30 : 44), portrait ? 28 : 34);
    const change = text(nameX, y + (portrait ? 34 : 50), portrait ? 20 : 22, FONT_FAMILY);
    const owned = text(x + cardW - 16, y + (portrait ? 8 : 12), portrait ? 18 : 22, FONT_FAMILY).setOrigin(1, 0).setColor(css(PALETTE.neutralDark));
    const profit = text(x + cardW - 16, y + (portrait ? 34 : 46), portrait ? 20 : 24, FONT_FAMILY).setOrigin(1, 0);
    const graph = scene.add.graphics();
    const high = text(chart.x + 8, chart.y + 4, 16, FONT_FAMILY).setColor('#c8c0d8');
    const low = text(chart.x + 8, chart.y + chart.h - 20, 15, FONT_FAMILY).setColor('#c8c0d8');

    const bw = portrait ? sideW : (cardW - 28 - 12) / 2;
    const by = y + cardH - buttonH / 2 - 14;
    const buyPos = portrait ? [x + cardW - 14 - sideW / 2, chart.y + buttonH / 2] : [x + 14 + bw / 2, by];
    const sellPos = portrait ? [buyPos[0], chart.y + chart.h - buttonH / 2] : [x + cardW - 14 - bw / 2, by];
    const style = { width: bw, height: buttonH, fontSize: portrait ? 26 : 30 };
    const buy = new Button(scene, buyPos[0], buyPos[1], '', () => {
      if (economy.buyShares(stock.id) > 0) audio.buy();
      refresh();
    }, { ...style, color: PALETTE.settings, colorDark: PALETTE.settingsDark });
    const sell = new Button(scene, sellPos[0], sellPos[1], t('marketSell'), () => {
      const paid = economy.market[stock.id].paid;
      const coins = economy.sellShares(stock.id);
      if (coins > 0) {
        const gain = coins - paid;
        floatText(scene, panel.x + sell.x * panel.scale, panel.y + (sell.y - 60) * panel.scale, `${gain >= 0 ? '+' : '-'}${formatNumber(Math.abs(gain))}`, {
          size: 36,
          color: gain >= 0 ? UP : DOWN,
          icon: 'coin',
          rise: 70,
          duration: 900,
        }).setDepth(2100); // above the window
      }
      refresh();
    }, { ...style, color: PALETTE.prestige, colorDark: PALETTE.prestigeDark });

    panel.add([bg, icon, name, price, change, owned, profit, graph, high, low, buy, sell]);
    return { stock, price, change, owned, profit, graph, high, low, chart, buy, sell };
  });

  // Footer: storage upgrade (left) and Close (right); "new prices in …" in the title row (landscape)
  // or above the buttons (portrait)
  const next = scene.add
    .text(portrait ? 0 : W / 2 - 28, portrait ? H / 2 - FOOTER_H + 4 : top + 46, '', {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      fontStyle: '700',
      color: css(PALETTE.neutralDark),
    })
    .setOrigin(portrait ? 0.5 : 1, 0.5);
  const footerY = H / 2 - 50;
  const storageW = portrait ? 280 : 340;
  const storage = new Button(scene, left + GAP + storageW / 2, footerY, '', () => {
    if (economy.buyStorageUpgrade()) {
      audio.buy();
      saveGame();
    }
    refresh();
  }, { width: storageW, height: 70, fontSize: 28, icon: 'coin', iconSize: 30, color: PALETTE.shop, colorDark: PALETTE.shopDark });
  const closeW = portrait ? 170 : 240;
  const close = new Button(scene, W / 2 - GAP - closeW / 2, footerY, t('close'), () => modal.close(), {
    width: closeW,
    height: 70,
    fontSize: 32,
    ...CLOSE_STYLE,
  });
  panel.add([next, storage, close]);

  function refresh() {
    for (const row of rows) {
      const id = row.stock.id;
      const entry = economy.market[id];
      const history = entry.history;
      const previous = history.length > 1 ? history[history.length - 2] : entry.factor;
      const delta = entry.factor / previous - 1;
      const unit = economy.sharePrice(id) / entry.factor; // coins per factor 1
      row.price.setText(formatPrice(economy.sharePrice(id)));
      row.change
        .setText(`${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta * 100).toFixed(1)}%`)
        .setColor(css(delta >= 0 ? UP : DOWN))
        .setX(row.price.x + row.price.width + 10);
      row.owned.setText(t('marketOwned', { n: entry.shares, max: economy.maxShares }));
      const gain = entry.shares * economy.sharePrice(id) - entry.paid;
      row.profit
        .setText(entry.shares > 0 ? `${gain >= 0 ? '+' : '-'}${formatNumber(Math.abs(gain))}` : '')
        .setColor(css(gain >= 0 ? UP : DOWN));
      const buyable = economy.sharesBuyable(id);
      row.buy.setLabel(t('marketBuy', { n: buyable || economy.shareBuyStep }));
      row.buy.setColors(buyable > 0 ? PALETTE.settings : PALETTE.neutral, buyable > 0 ? PALETTE.settingsDark : PALETTE.neutralDark);
      row.sell.setColors(entry.shares > 0 ? PALETTE.prestige : PALETTE.neutral, entry.shares > 0 ? PALETTE.prestigeDark : PALETTE.neutralDark);
      const { min, max } = drawChart(row.graph, row.chart, history);
      row.high.setText(formatNumber(Math.ceil(max * unit)));
      row.low.setText(formatNumber(Math.ceil(min * unit)));
    }
    next.setText(t('marketNext', { s: Math.max(1, Math.ceil(MARKET.tickSeconds - economy.marketTimer)) }));
    const cost = economy.storageUpgradeCost;
    storage.setIconVisible(cost !== null);
    storage.setLabel(cost === null ? t('marketStorageMax') : `${t('marketStorage', { n: MARKET.sharesPerLevel })}  ${formatPrice(cost)}`);
    const affordable = cost !== null && economy.coins >= cost;
    storage.setColors(affordable ? PALETTE.shop : PALETTE.neutral, affordable ? PALETTE.shopDark : PALETTE.neutralDark);
  }

  refresh();
  if (!economy.marketGuideSeen) {
    economy.marketGuideSeen = true;
    saveGame();
    showGuide(scene, { pages: ['market'] }); // on top of the market window
  }
  const timer = scene.time.addEvent({ delay: 250, loop: true, callback: refresh });
  modal.root.once('destroy', () => timer.remove());
  return modal;
}

// Big line chart: dark box, 3 grid lines, soft fill under the line, dot on the latest price.
// Green if the price is above where the chart starts, red if below. Returns the visible range.
function drawChart(g, { x, y, w, h }, history) {
  g.clear();
  g.fillStyle(CHART_BG, 1).fillRoundedRect(x, y, w, h, 12);
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(0.02, max - min);
  const padY = h < 160 ? 20 : 26; // room for the high/low labels
  const innerH = h - padY * 2;
  g.lineStyle(1, 0xffffff, 0.12);
  for (let i = 0; i <= 2; i++) g.lineBetween(x + 8, y + padY + (innerH * i) / 2, x + w - 8, y + padY + (innerH * i) / 2);
  if (history.length < 2) return { min, max };

  const step = (w - 24) / (history.length - 1);
  const points = history.map((value, i) => ({ x: x + 12 + i * step, y: y + padY + innerH - ((value - min) / span) * innerH }));
  const rising = history[history.length - 1] >= history[0];
  const color = rising ? 0x4fe08a : 0xff6a5a;

  g.fillStyle(color, 0.16);
  g.beginPath();
  g.moveTo(points[0].x, y + h - 6);
  for (const p of points) g.lineTo(p.x, p.y);
  g.lineTo(points[points.length - 1].x, y + h - 6);
  g.closePath();
  g.fillPath();

  g.lineStyle(4, color, 1);
  g.beginPath();
  points.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
  g.strokePath();

  const last = points[points.length - 1];
  g.fillStyle(0xffffff, 1).fillCircle(last.x, last.y, 7);
  g.fillStyle(color, 1).fillCircle(last.x, last.y, 4.5);
  return { min, max };
}
