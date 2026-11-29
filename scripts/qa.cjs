// QA и картинки: node scripts/qa.cjs [shots|assets]
// Поднимает локальный сервер, открывает сайт в Chrome, снимает скриншоты,
// включает звук и проверяет, что в консоли нет ошибок. «assets» рисует иконки и og.png.
const path = require('path');
const fs = require('fs');
const http = require('http');
const root = path.join(__dirname, '..');
const puppeteer = require(process.env.PUPPETEER || path.join(root, '..', 'atelier', 'node_modules', 'puppeteer-core'));
const mode = process.argv[2] || 'shots';
const out = path.join(root, 'qa');
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(4377, r));
  const base = 'http://localhost:4377/';
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const errors = [];
  try {
    if (mode === 'assets') {
      const page = await browser.newPage();
      const svg = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
      for (const [name, size, pad] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['maskable-512', 512, 0.12]]) {
        await page.setViewport({ width: size, height: size });
        const inner = pad ? svg.replace('rx="112"', 'rx="0"') : svg;
        await page.setContent(`<body style="margin:0;background:${pad ? '#B9482A' : 'transparent'}"><div style="width:${size}px;height:${size}px;padding:${size * pad}px;box-sizing:border-box">${inner.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body>`);
        await page.screenshot({ path: path.join(root, 'icons', name + '.png'), omitBackground: !pad });
      }
      // og.png — живой кадр главной
      await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
      await page.goto(base, { waitUntil: 'networkidle0' });
      await page.addStyleTag({ content: '.top{display:none}.hero{padding:40px 0 0}.reveal{opacity:1;transform:none}' });
      await wait(2500);
      await page.screenshot({ path: path.join(root, 'og.png') });
      console.log('иконки и og.png готовы');
      return;
    }
    for (const vp of [
      { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 },
      { name: 'mobile', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    ]) {
      const page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(`${vp.name}: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && errors.push(`${vp.name} console: ${m.text()}`));
      await page.setViewport(vp);
      await page.goto(base, { waitUntil: 'networkidle0' });
      await wait(1500);
      await page.screenshot({ path: path.join(out, `${vp.name}-1-hero.png`) });
      await page.click('#heroPlay');
      await wait(2500);
      const state = await page.evaluate(async () => {
        const { engine } = await import('./js/player.js');
        return { state: engine.ctx?.state, count: engine.count, voices: Object.keys(engine.voices) };
      });
      console.log(vp.name, 'звук:', JSON.stringify(state));
      for (const [i, sel] of [['2-rooms', '#rooms'], ['3-how', '#how'], ['4-for', '#for'], ['5-price', '#price'], ['6-final', '.final']]) {
        await page.evaluate((s) => { document.querySelector(s).scrollIntoView(); document.querySelectorAll('.reveal').forEach((e) => e.classList.add('in')); }, sel);
        await wait(900);
        await page.screenshot({ path: path.join(out, `${vp.name}-${i}.png`) });
      }
      // приложение
      for (const r of ['rain', 'fire', 'forest', 'sea', 'train', 'night']) {
        await page.goto(base + 'app.html?v=' + r + '#r=' + r, { waitUntil: 'networkidle0' });
        await wait(1200);
        if (r === 'train') {
          await page.click('#play'); await wait(2000);
          const s = await page.evaluate(async () => { const { engine } = await import('./js/player.js'); return { state: engine.ctx?.state, voices: Object.keys(engine.voices) }; });
          console.log(vp.name, 'app звук:', JSON.stringify(s));
        }
        await page.screenshot({ path: path.join(out, `${vp.name}-app-${r}.png`), fullPage: vp.name === 'mobile' && r === 'rain' });
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
    console.log(errors.length ? 'ОШИБКИ:\n' + errors.join('\n') : 'ошибок нет');
  }
})();
