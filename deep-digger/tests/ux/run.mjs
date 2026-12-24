// Run: node tests/ux/run.mjs [gameDir] [desk|phone] [prefix] [minutes]
// First-session test in headless Chrome: new save, tapping with pauses, buys, goals, layer 3.
// Screenshots go to tests/ux/<prefix>-<size>-*.jpg, the report to tests/ux-report.md (prefix "after").
// Chrome path: env CHROME, default is the Windows install.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, extname, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.argv[2] ?? join(here, '../..'));
const size = process.argv[3] ?? 'desk';
const prefix = process.argv[4] ?? 'after';
const minutes = Number(process.argv[5] ?? 3);
const [width, height, dpr] = size === 'phone' ? [390, 844, 2] : [1280, 720, 1];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf' };
const server = http.createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(root, normalize(path === '/' ? '/index.html' : path));
    if (!file.startsWith(root)) throw new Error('outside');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const port = 9300 + Math.floor(Math.random() * 600);
const chrome = spawn(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless=new', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', `--remote-debugging-port=${port}`,
  `--user-data-dir=${await mkdtemp(join(tmpdir(), 'ux-'))}`, 'about:blank',
]);
let targets;
for (let i = 0; i < 150; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    if (targets.some((x) => x.type === 'page')) break;
  } catch {}
  await sleep(200);
}
const ws = new WebSocket(targets.find((x) => x.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    const text = m.params.args.map((a) => a.value ?? a.description).join(' ');
    if (!text.includes('call throttled')) errors.push(text); // the local SDK throttles its own events
  }
  if (m.id) pending.get(m.id)?.(m.result ?? m.error);
});
const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
await send('Page.enable');
await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ let P; Object.defineProperty(window, 'Phaser', { configurable: true, get: () => P, set: (v) => { P = v; const step = v.Game.prototype.step; v.Game.prototype.step = function (...a) { window.__game = this; return step.apply(this, a); }; } }); }` });
await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/index.html` });

const run = async (code) => {
  const r = await send('Runtime.evaluate', {
    expression: `(async () => { const e = (await import('/src/systems/Economy.js')).economy; const g = window.__game; const ui = g.scene.getScene('UIScene'); const gs = g.scene.getScene('GameScene');
      const screen = (scene, x, y) => { const c = g.canvas.getBoundingClientRect(); const k = c.width / g.scale.width; const cam = scene.cameras.main; return [c.left + (x - cam.worldView.x) * cam.zoom * k, c.top + (y - cam.worldView.y) * cam.zoom * k, cam.zoom * k]; };
      ${code} })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
};
const click = async ([x, y]) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sleep(40);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
};
const shot = async (name) => writeFile(join(here, `${prefix}-${size}-${name}.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).data, 'base64'));
const clipShot = async (clip) => (await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } })).data;

// Pixel test: with the loop stopped, draw the goal chip area with and without everything that could cover it
// (the digging scene and the swinging pickaxe). Identical pixels = nothing lies over the chip.
const redraw = `g.renderer.preRender(); g.scene.render(g.renderer); g.renderer.postRender();`;
async function chipCovered() {
  const clip = await run(`g.loop.sleep(); ${redraw} const c = ui.goalChip; const [x, y, k] = screen(ui, c.x, c.y); const w = (c.chipWidth - 60) * k, h = 30 * k; return { x: x - w / 2, y: y - h / 2, width: w, height: h };`);
  await sleep(150);
  const full = await clipShot(clip);
  await run(`const chop = ui.effects.chop; window.__hidden = [chop?.pickaxe, chop?.glow, chop?.shadow].filter((o) => o?.visible); window.__hidden.forEach((o) => o.setVisible(false)); gs.sys.setVisible(false); ${redraw}`);
  await sleep(150);
  const bare = await clipShot(clip);
  await run(`window.__hidden.forEach((o) => o.setVisible(true)); gs.sys.setVisible(true); g.loop.wake();`);
  return full !== bare;
}

const problems = [];
const stats = { taps: 0, buys: 0, chipChecks: 0, chipCovered: 0, modalWhileTapping: 0, gaugeChecks: 0 };
try {
  await sleep(10000);
  await shot('1-start');
  const has = await run(`return { chip: Boolean(ui.goalChip), gauge: Boolean(ui.depthGauge) };`);
  const end = Date.now() + minutes * 60000;
  let round = 0;
  let doneSince = null;
  while (Date.now() < end) {
    round++;
    const before = await run(`return (await import('/src/ui/PopupQueue.js')).openModals.length;`);
    for (let i = 0; i < 25; i++) {
      await click(await run(`return screen(gs, gs.rock.x, gs.rock.y);`));
      stats.taps++;
      await sleep(60);
    }
    if (!before && (await run(`return (await import('/src/ui/PopupQueue.js')).openModals.length;`))) stats.modalWhileTapping++;
    if (round === 1) await shot('2-tapping');
    if (has.chip && round % 3 === 1) {
      stats.chipChecks++;
      if (await chipCovered()) stats.chipCovered++;
      // Control: a pickaxe put on top of the chip must be noticed, or the test proves nothing
      if (round === 1) {
        const found = await run(`const p = ui.effects.chop.pickaxe; window.__was = [p.texture.key, p.originX, p.originY, p.scaleX, p.scaleY]; p.setTexture('__WHITE').setOrigin(0.5).setDisplaySize(90, 24).setPosition(ui.goalChip.x, ui.goalChip.y).setAngle(0).setAlpha(1).setDepth(999).setVisible(true); return true;`) && (await chipCovered());
        await run(`const [key, ox, oy, sx, sy] = window.__was; ui.effects.chop.pickaxe.setTexture(key).setOrigin(ox, oy).setScale(sx, sy).setDepth(900).setVisible(false);`);
        if (!found) problems.push('pixel test is blind: a pickaxe on the chip was not detected');
      }
    }
    // Buy what can be paid: the first thing with a visible button
    const buy = await run(`for (const u of ['mole', 'pickaxe', 'drill']) { const p = ui.shop.buttonPosition(u); if (p && e.coins >= e.costOf(u)) return screen(ui, p.x, p.y); } return null;`);
    if (buy) {
      await click(buy);
      stats.buys++;
      if (stats.buys === 1) {
        await sleep(400);
        await shot('3-first-buy');
      }
    }
    const state = await run(`const goal = (await import('/src/systems/Progress.js')).currentGoal(e); const depth = (await import('/src/ui/DepthGauge.js'));
      return { done: goal?.done ? goal.def.id : null, gauge: ui.depthGauge ? [ui.depthGauge.bottom.text, (await import('/src/config/texts.js')).layerName(e.world, e.layer + 1)] : null, layer: e.layer };`);
    if (state.gauge) {
      stats.gaugeChecks++;
      if (!state.gauge[0].includes(state.gauge[1])) problems.push(`gauge says "${state.gauge[0]}" but the next layer is ${state.gauge[1]}`);
    }
    if (state.done) {
      doneSince ??= Date.now();
      if (round === 2) await shot('4-goal-done');
      if (Date.now() - doneSince > 20000) problems.push(`goal ${state.done} stayed unclaimed for 20 s`);
    } else doneSince = null;
    await sleep(round % 4 === 0 ? 9000 : 1500); // pauses like a real player
  }
  await shot('5-end');
  const result = await run(`const goal = (await import('/src/systems/Progress.js')).currentGoal(e); return { layer: e.layer + 1, goals: e.meta.goal, blocks: e.blocksDestroyed, open: goal?.done ? goal.def.id : null, levels: Object.entries(e.levels).filter(([, v]) => v).map(([k, v]) => k + ' ' + v).join(', ') };`);
  Object.assign(stats, result);
  if (stats.chipCovered) problems.push(`goal chip covered in ${stats.chipCovered} of ${stats.chipChecks} checks`);
  if (stats.modalWhileTapping) problems.push(`a window opened during tapping ${stats.modalWhileTapping} time(s)`);
  if (result.layer < 3) problems.push(`layer 3 not reached (layer ${result.layer})`);
} catch (error) {
  problems.push(`script failed: ${error.message}`);
}
if (errors.length) problems.push(...errors.slice(0, 10).map((e) => `console: ${String(e).slice(0, 200)}`));
const report = `# First-session test (${size} ${width}x${height}, ${minutes} min)\n\n${problems.length ? 'PROBLEMS:\n' + [...new Set(problems)].map((p) => `- ${p}`).join('\n') : 'Clean: no problems.'}\n\n\`\`\`json\n${JSON.stringify(stats, null, 2)}\n\`\`\`\n`;
console.log(report);
if (prefix === 'after') await writeFile(join(here, `../ux-report${size === 'phone' ? '-phone' : ''}.md`), report);
chrome.kill();
server.close();
process.exit(0);
