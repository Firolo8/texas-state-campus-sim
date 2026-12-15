import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await b.newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto('http://127.0.0.1:5390/', { waitUntil: 'load' });
await page.waitForFunction(() => window.toolkit, { timeout: 180000 });
console.log(await page.evaluate(() => {
  const t = window.toolkit, P = t.player, log = [];
  t.go(-135.4, 367.6); t.look(-2.991, -0.18);
  const s = () => `${P.modes.current} g=${P.state.ground} c=${P.state.charge.toFixed(2)} y=${(P.pos.y - t.heightAt(P.pos.x, P.pos.z)).toFixed(2)} x=${P.pos.x.toFixed(1)} z=${P.pos.z.toFixed(1)}`;
  log.push(s());
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
  for (let i = 0; i < 27; i++) t.step(1); log.push(s());
  dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' }));
  for (let i = 0; i < 50; i++) { t.step(1); if (i % 5 == 0) log.push(s()); }
  return log.join('\n');
}));
await b.close();
