// Drives the debug app on an emulator, tapping real system dialogs where they appear.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { _android } from 'playwright-core';

/** Stands in for a packet in front of the camera: a moving, soft, grainy barcode as a live video stream. */
const FAKE = `(code=>{const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],F=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'],fl=s=>[...s].map(c=>c==='1'?'0':'1').join(''),d=[...code.slice(1)].map(Number);
const p='101'+d.slice(0,6).map((n,i)=>F[+code[0]][i]==='L'?L[n]:[...fl(L[n])].reverse().join('')).join('')+'01010'+d.slice(6).map(n=>fl(L[n])).join('')+'101';
window.__t=[];navigator.mediaDevices.getUserMedia=async()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');let k=0;const draw=()=>{k++;x.filter='none';x.fillStyle='#5a5a5a';x.fillRect(0,0,640,480);x.save();x.filter=\`blur(\${Math.max(1.2,6-k/4)}px)\`;x.translate(320+12*Math.sin(k/4),240);x.rotate(.07*Math.sin(k/6));x.fillStyle='#e1e1e1';x.fillRect(-185,-90,370,180);x.fillStyle='#282828';[...p].forEach((b,i)=>b==='1'&&x.fillRect((i-47.5)*3,-75,3,150));x.restore();x.filter='none';for(let i=0;i<4000;i++){x.fillStyle=\`rgba(\${Math.random()>.5?255:0},\${Math.random()*255|0},0,.18)\`;x.fillRect(Math.random()*640,Math.random()*480,1,1)}};draw();const id=setInterval(draw,66);const s=c.captureStream(15);const t=s.getTracks()[0];const stop=t.stop.bind(t);t.stop=()=>{clearInterval(id);stop()};window.__t.push(t);return s}})`;

const PKG = 'app.kinetix.training';
const [expected = 'app'] = process.argv.slice(2);
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync('shots', { recursive: true });

const [device] = await _android.devices();
device.setDefaultTimeout(30000);
const sdk = adb('shell', 'getprop', 'ro.build.version.sdk').trim();
let n = 0;
const shot = (name) => device.screenshot({ path: `shots/${sdk}-${String(++n).padStart(2, '0')}-${name}.png` });
const log = [`SDK ${sdk}`, adb('shell', 'dumpsys', 'webviewupdate').split('\n').find((l) => l.includes('Current WebView package')) ?? ''];
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  log.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`);
  console.log(log.at(-1));
};
/**
 * Reads our own window's flags. Only the release build gives a true answer: an attached debugger makes
 * Chromium hold the screen on by itself.
 */
const awake = () => {
  const mine = adb('shell', 'dumpsys', 'window', 'windows').split(/\n(?= {2}Window #)/).filter((w) => w.split('\n')[0].includes(PKG));
  if (!mine.length) throw new Error('No KINETIX window found');
  return mine.some((w) => /\bfl=[^\n]*KEEP_SCREEN_ON/.test(w));
};
const focused = () => /mCurrentFocus=.*app\.kinetix/.test(adb('shell', 'dumpsys', 'window'));
/** Finds text on the real screen, system dialogs included, and returns its center. */
const find = (pattern, top = 0, bottom = 1e4) => {
  try {
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
  } catch {
    return null; // The screen was still moving. Callers try again.
  }
  for (const node of adb('shell', 'cat', '/sdcard/ui.xml').matchAll(/<node [^>]*>/g)) {
    const text = / text="([^"]*)"/.exec(node[0])?.[1] ?? '';
    const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node[0]);
    const y = b ? (+b[2] + +b[4]) / 2 : -1;
    if (y >= top && y <= bottom && pattern.test(text)) return [(+b[1] + +b[3]) / 2, y];
  }
  return null;
};
const tapText = async (pattern) => {
  for (let i = 0; i < 8; i++) {
    const at = find(pattern);
    if (at) return adb('shell', 'input', 'tap', ...at.map((v) => String(Math.round(v))));
    await wait(1000);
  }
  throw new Error(`Nothing on screen matches ${pattern}`);
};
/** Center of a wide white pill in the screen's middle, or null. */
const whiteButton = async () => {
  const { PNG } = await import('pngjs');
  const png = PNG.sync.read(execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 }));
  const white = (y) => { const i = (y * png.width + Math.round(png.width * 0.25)) * 4; return png.data[i] > 250 && png.data[i + 1] > 250 && png.data[i + 2] > 250; };
  for (let y = 400; y < 1950; y++) {
    if (!white(y)) continue;
    let end = y;
    while (white(end) && end < 2000) end++;
    if (end - y > 80 && end - y < 160) return [png.width / 2, (y + end) / 2];
    y = end;
  }
  return null;
};
const back = () => adb('shell', 'input', 'keyevent', '4');
const start = () => adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);

try {
  adb('logcat', '-c');
  // The emulator's own apps can freeze and cover ours with a system box. Freezes of ours are checked at the end.
  adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1');
  if (expected === 'app') {
    // Google Play services restarts itself soon after a fresh boot, and Android closes every app that is using its
    // fonts when it does. Wait until it has been steady for 75 seconds, so that is not mistaken for a crash of ours.
    const services = () => { try { return adb('shell', 'pidof', 'com.google.android.gms.persistent').trim(); } catch { return ''; } };
    let pid = services();
    for (let steady = 0, total = 0; steady < 75 && total < 360; steady += 5, total += 5) {
      await wait(5000);
      if (services() !== pid) { pid = services(); steady = -5; }
    }
    // Update over the last shared version, the way people will on their own phones.
    adb('uninstall', PKG);
    adb('install', '../../out/app-previous.apk');
    start(); await wait(6000);
    const old = await (await device.webView({ pkg: PKG })).page();
    await old.getByRole('link', { name: 'My Week' }).click();
    await old.getByRole('button', { name: 'Full Body 3-Day', exact: true }).click();
    await old.getByRole('button', { name: 'Start workout' }).first().click(); await wait(600);
    await old.getByLabel('Set 1 weight in kg').first().fill('55');
    await old.getByRole('checkbox', { name: 'Set 1 done' }).first().click(); await wait(300);
    await old.getByRole('button', { name: 'Finish workout', exact: true }).click(); await wait(800);
    await old.getByRole('link', { name: 'Meals' }).click(); await wait(800);
    await old.getByLabel('Search foods', { exact: true }).fill('butter chicken');
    await old.getByRole('button', { name: /^Log 1 katori/ }).first().click(); await wait(300);
    const read = (page) => page.evaluate(() => JSON.stringify(['plan', 'sessions', 'foodLog'].map((k) => localStorage.getItem(`kinetix:${k}`))));
    const before = await read(old);
    const version = () => /versionName=(\S+)/.exec(adb('shell', 'dumpsys', 'package', PKG))?.[1];
    const from = version();
    await wait(2000);
    adb('shell', 'am', 'force-stop', PKG);
    adb('install', '-r', '../../out/app-debug.apk');
    start(); await wait(6000);
    const updated = await (await device.webView({ pkg: PKG })).page();
    check('updating over the last version keeps the data', before.includes('55') && (await read(updated)) === before, `${from} to ${version()}`);
    await updated.getByRole('link', { name: 'My Week' }).click();
    await updated.getByRole('button', { name: 'Start workout' }).first().click(); await wait(600);
    check('last session shows as ghost values', (await updated.getByLabel('Set 1 weight in kg').first().getAttribute('placeholder')) === '55', await updated.getByText(/^Last: /).first().innerText());
    await shot('updated');
    adb('shell', 'pm', 'clear', PKG);
  }
  start();
  await wait(6000);
  await shot('launch');
  if (expected === 'notice') {
    const seen = find(/^One update needed$/) !== null;
    check('old WebView shows the update notice', seen);
  } else {
    const page = await (await device.webView({ pkg: PKG })).page();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && !/example\.com|openfoodfacts|Failed to load resource/.test(m.text()) && errors.push(m.text()));
    const btn = (name) => page.getByRole('button', { name, exact: true });
    const saved = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`kinetix:${k}`)), key);

    check('starts on the Atlas', (await page.locator('h1').first().innerText()).startsWith('Chest'));
    check('fonts load', (await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').length; })) >= 2);
    check('no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
    const permissions = [...new Set(adb('shell', 'dumpsys', 'package', PKG).match(/android\.permission\.[A-Z_]+/g) ?? [])];
    check('asks for internet and the camera, and nothing else', permissions.sort().join() === 'android.permission.CAMERA,android.permission.INTERNET', permissions.join());
    const cameraAllowed = () => /android\.permission\.CAMERA: granted=true/.test(adb('shell', 'dumpsys', 'package', PKG));
    check('the camera is off until someone scans', !cameraAllowed());
    check('other addresses are refused', await page.evaluate(() => fetch('https://example.com/').then((r) => r.status === 404, () => true)));

    await btn('Back').click(); await page.locator('[data-muscle="glutes"] path').first().click();
    check('tapping a muscle selects it', (await page.locator('h1').first().innerText()).startsWith('Glutes'));
    await btn('Show the move').click(); await wait(800); await shot('move');
    back(); await wait(800);
    check('back closes the form guide', (await page.locator('.drawer').count()) === 0 && focused());

    await page.getByRole('link', { name: 'My Week' }).click();
    await btn('Full Body 3-Day').click();
    await btn('Start workout').first().click(); await wait(800);
    await page.getByLabel('Set 1 weight in kg').first().click(); await wait(1500); await shot('keyboard');
    const field = await page.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return [document.activeElement.getAttribute('aria-label'), Math.round(r.bottom), innerHeight]; });
    check('keyboard does not cover the field', field[1] < field[2], field.join(', '));
    adb('shell', 'input', 'text', '62.5'); await wait(500);
    if (/mInputShown=true/.test(adb('shell', 'dumpsys', 'input_method'))) back();
    await wait(800);
    await page.evaluate(() => { window.notes = 0; const s = AudioScheduledSourceNode.prototype.start; AudioScheduledSourceNode.prototype.start = function (...a) { window.notes++; window.audioState = this.context.state; return s.apply(this, a); }; });
    await page.getByRole('checkbox', { name: 'Set 1 done' }).first().click(); await btn('60s').click().catch(() => {}); await wait(700); await shot('workout');
    await wait(92000);
    const notes = await page.evaluate(() => [window.notes, window.audioState]);
    check('rest chime plays with no tap', notes[0] === 9 && notes[1] === 'running', notes.join(', '));
    await page.getByRole('button', { name: /^Set 1, row 1/ }).first().click();
    check('a set can be marked as a warm-up', (await saved('live')).exercises[0].sets[0].warmup === true);
    const planned = JSON.stringify(await saved('plan'));
    await page.getByRole('button', { name: /^Swap / }).last().click(); await wait(600); await shot('swap');
    await page.locator('dialog[open] li button').first().click(); await wait(400);
    check('a swap leaves My Week alone', JSON.stringify(await saved('plan')) === planned);
    check('typed weight is kept', (await saved('live')).exercises[0].sets[0].kg === 62.5);

    // Leave, get killed by the system, return.
    adb('shell', 'input', 'keyevent', '3'); await wait(1500);
    adb('shell', 'am', 'force-stop', PKG); start(); await wait(5000);
    const again = await (await device.webView({ pkg: PKG })).page();
    again.on('pageerror', (e) => errors.push(String(e)));
    const b2 = (name) => again.getByRole('button', { name, exact: true });
    log.push(`INFO first paint ${await again.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1))} ms after the page starts loading`);
    await again.getByRole('link', { name: /My Week/ }).click();
    await b2('Resume workout').click(); await wait(600);
    check('workout survives a restart', (await again.getByRole('checkbox', { name: 'Warm-up done' }).first().getAttribute('aria-checked')) === 'true');
    await b2('Finish workout').click(); await wait(800);
    const sessions = () => again.evaluate(() => JSON.parse(localStorage.getItem('kinetix:sessions') ?? '[]').length);
    check('workout is logged', (await sessions()) === 1);
    check('the warm-up mark is saved', await again.evaluate(() => JSON.parse(localStorage.getItem('kinetix:sessions'))[0].entries[0].sets[0].warmup === true));
    await shot('progress');

    // Backup through Android's own file screens.
    await b2('Settings and backup').click(); await wait(600); await shot('settings');
    await b2('Export JSON').click(); await wait(4000); await shot('save-dialog');
    await tapText(/^save$/i); await wait(2500);
    const files = adb('shell', 'find', '/sdcard/Download', '/sdcard/Documents', '-name', 'kinetix-backup*').trim();
    const text = files ? adb('shell', 'cat', files.split('\n')[0].trim()) : '';
    check('export writes a real file', text.includes('"app": "kinetix"'), `${files} ${text.length} bytes`);
    await b2('Erase').click(); await b2('Erase it all').click(); await wait(500);
    check('erase works', (await sessions()) === 0);
    await b2('Settings and backup').click(); await wait(600);
    await b2('Import JSON').click(); await wait(4000); await shot('open-dialog');
    await tapText(/^kinetix-backup/); await wait(3000);
    check('import restores the file', (await sessions()) === 1);

    // Food search: built-in list, then the live brand database.
    await again.getByRole('link', { name: 'Meals' }).click();
    const box = again.getByLabel('Search foods', { exact: true });
    await box.fill('masala dosa'); await wait(1500);
    check('built-in foods are found', (await again.locator('section[aria-label="Indian and everyday"] li').first().innerText()).startsWith('Masala dosa'));
    await again.getByRole('button', { name: /^Log 1 dosa/ }).first().click(); await wait(300);
    await box.fill('muscleblaze whey'); await again.getByRole('button', { name: /^Search online brands/ }).click();
    // Each server on its own, so a pass above cannot hide a broken fallback.
    for (const url of ['https://world.openfoodfacts.org/cgi/search.pl?search_terms=oreo&json=1&page_size=2&fields=code', 'https://search.openfoodfacts.org/search?q=oreo&page_size=2&fields=code', 'https://world.openfoodfacts.org/api/v2/product/8906116954805.json?fields=code', 'https://world.openfoodfacts.org/cgi/search.pl?search_terms=whey&json=1&page_size=3&fields=code,countries_tags&countries_tags_en=india', 'https://search.openfoodfacts.org/search?q=whey&page_size=3&fields=code,countries_tags', 'https://search.openfoodfacts.org/search?q=code%3A8906116954805&page_size=2&fields=code']) {
      log.push(`INFO ${new URL(url).host}${new URL(url).pathname}: ${await again.evaluate((u) => fetch(u, { credentials: 'omit' }).then(async (r) => `${r.status} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 170)}`, (e) => String(e)), url)}`);
    }
    const brands = again.locator('section[aria-label="Online brands"]');
    await brands.locator('li').first().waitFor({ timeout: 20000 }).catch(() => {});
    const found = await brands.locator('li').count();
    check('live brand search works', found > 0, `${found} products; ${(await brands.innerText()).split('\n').slice(0, 3).join(' / ')}`);
    await shot('brands');
    if (found) { await brands.locator('li button').first().click(); await wait(800); await shot('food-sheet'); back(); await wait(700); }
    check('back closes the food sheet', (await again.locator('dialog[open]').count()) === 0 && focused());
    check('food is logged with its calories', (await again.evaluate(() => JSON.parse(localStorage.getItem('kinetix:foodLog')).at(-1).kcal)) > 200);
    await box.fill('butter chicken'); await again.locator('section[aria-label="Indian and everyday"] li button').first().click(); await wait(600);
    const kcal = async () => parseFloat(await again.locator('dialog[open] .text-5xl').innerText());
    const plain = await kcal(); await b2('Rich').click(); await wait(300);
    check('restaurant style adds 106 kcal', Math.abs((await kcal()) - plain - 106) <= 1); await shot('oil'); back(); await wait(700);
    await again.getByRole('button', { name: 'Clear search' }).click();

    // Barcodes: Android's own camera question, then the camera, then a packet held in front of it.
    const scan = again.getByRole('button', { name: 'Scan a barcode' });
    log.push(`INFO BarcodeDetector in this WebView: ${await again.evaluate(async () => ('BarcodeDetector' in window ? (await BarcodeDetector.getSupportedFormats()).join(' ') || 'no formats' : 'missing'))}`);
    await scan.click(); await wait(2500); await shot('camera-question');
    await tapText(/while using the app/i);
    const on = await again.getByText('Camera on. Hold the barcode').waitFor({ state: 'attached', timeout: 20000 }).then(() => true, () => false);
    await shot('scanner');
    check('the camera starts once it is allowed', on && cameraAllowed());
    const using = () => (/Active Camera Clients:([\s\S]*?)\n\]/.exec(adb('shell', 'dumpsys', 'media.camera'))?.[1] ?? '').includes(PKG);
    const during = using();
    await b2('Close').click(); await wait(1500);
    check('closing the scanner turns the camera off', during && !using(), `${during} then ${using()}`);
    await again.evaluate(`(${FAKE})('8901262010030')`);
    await scan.click();
    const read = await again.locator('dialog[open] h2', { hasText: 'Amul Butter' }).waitFor({ timeout: 20000 }).then(() => true, () => false);
    await shot('scanned');
    log.push(`INFO video ${await again.evaluate(() => { const v = document.querySelector('video'); return v ? [v.videoWidth, v.videoHeight, v.readyState, v.paused].join(' ') : 'closed'; })}`);
    check('a scanned packet opens from the offline pack', read);
    back(); await wait(700);

    await again.getByRole('link', { name: 'Calories' }).click();
    await again.getByLabel(/weight in kg$/).first().fill('80.4'); await b2('Log kg').click(); await wait(300);
    check('a weigh-in is saved', (await again.evaluate(() => JSON.parse(localStorage.getItem('kinetix:weights'))[0]?.kg)) === 80.4);
    check('the security policy is in force', await again.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.bad = 1'; document.head.append(s); return window.bad === undefined; }));
    errors.splice(0, errors.length, ...errors.filter((e) => !/Content Security Policy/.test(e) || !/inline/.test(e)));

    for (const tab of ['Calories', 'Meals']) { await again.getByRole('link', { name: tab }).click(); await wait(500); await shot(tab.toLowerCase()); }
    back(); await wait(700);
    check('back returns to the Atlas', (await again.evaluate(() => location.hash)).startsWith('#atlas') && focused());
    back(); await wait(1500);
    check('back on the Atlas leaves the app', !focused());

    start(); await wait(1500);
    adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0'); adb('shell', 'settings', 'put', 'system', 'user_rotation', '1'); await wait(2500); await shot('landscape');
    check('no sideways scroll in landscape', (await again.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
    adb('shell', 'settings', 'put', 'system', 'user_rotation', '0'); await wait(1000);
    adb('shell', 'settings', 'put', 'system', 'font_scale', '1.3'); await wait(2500); await shot('large-text');
    check('no sideways scroll with large text', (await again.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
    adb('shell', 'settings', 'put', 'system', 'font_scale', '1.0');
    check('no page errors', errors.length === 0, errors.join(' | '));
  }
  // The release build is what people get, so make sure that one opens too.
  adb('uninstall', PKG);
  adb('install', '../../out/app-release-test.apk');
  start();
  let ready = 0;
  const pattern = expected === 'notice' ? /^One update needed$/ : /^Build my week$/;
  for (const t0 = Date.now(); !ready && Date.now() - t0 < 40000; ) { if (find(pattern)) ready = Date.now() - t0; else await wait(500); }
  await shot('release');
  if (expected === 'app') {
    check('screen may sleep outside a workout', !awake());
    await tapText(/^My Week$/); await tapText(/^Full Body 3-Day$/); await wait(4500);
    let at = null;
    for (let i = 0; i < 8 && !at; i++) {
      adb('shell', 'input', 'swipe', '540', '1600', '540', '1000', '400'); await wait(1200);
      at = find(/^Start workout$/, 350, 2000);
      if (!at) {
        // Older WebViews can report stale positions after a scroll. Fall back to the white button itself.
        writeFileSync(`shots/${sdk}-ui-${i}.xml`, adb('shell', 'cat', '/sdcard/ui.xml'));
        at = await whiteButton();
      }
    }
    adb('shell', 'input', 'tap', ...at.map((v) => String(Math.round(v)))); await wait(1500); await shot('release-workout');
    check('screen stays on in a workout', awake());
    adb('shell', 'input', 'tap', '90', '814'); await wait(1000);
    // The running clock keeps uiautomator from settling, so tap the switch by position (Pixel 6 profile).
    check('the switch lets it sleep', !awake());
    adb('shell', 'input', 'tap', '90', '814'); await wait(1000);
    check('the switch keeps it on again', awake()); await shot('release-switch');
    back(); await wait(1000);
    check('screen may sleep after leaving the workout', !awake() && focused());
  }
  check('release build opens', ready > 0, `${ready} ms, slowed by this check`);
  check('no crashes or freezes', !adb('logcat', '-d', '-b', 'crash').includes(PKG) && !adb('logcat', '-d', '-b', 'events').split('\n').some((l) => l.includes('am_anr') && l.includes(PKG)));
} catch (e) {
  failed++;
  log.push(`FAIL stopped early: ${e.message.slice(0, 600)}`);
  await shot('stopped').catch(() => {});
  writeFileSync(`shots/${sdk}-crash.txt`, adb('logcat', '-d', '-b', 'crash'));
  writeFileSync(`shots/${sdk}-log.txt`, execFileSync('adb', ['logcat', '-d', '-b', 'main,system,events', '-v', 'time', '-t', '6000'], { encoding: 'utf8', maxBuffer: 5e7 }));
}
writeFileSync(`shots/${sdk}-results.txt`, `${log.join('\n')}\n`);
console.log(log.join('\n'));
await device.close();
process.exit(failed ? 1 : 0);
