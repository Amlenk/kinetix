// Drives the debug app on an emulator, tapping real system dialogs where they appear.
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { _android } from 'playwright-core';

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
const log = [`SDK ${sdk}`, adb('shell', 'dumpsys', 'webviewupdate').split('\n').find((l) => l.includes('Current WebView')) ?? ''];
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  log.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`);
  console.log(log.at(-1));
};
const awake = () => /mHoldScreenWindow=Window\{[^}]*app\.kinetix/.test(adb('shell', 'dumpsys', 'window')) || /KEEP_SCREEN_ON/.test(adb('shell', 'dumpsys', 'window', 'windows').split(PKG).slice(1, 4).join(''));
const focused = () => /mCurrentFocus=.*app\.kinetix/.test(adb('shell', 'dumpsys', 'window'));
const back = () => adb('shell', 'input', 'keyevent', '4');
const start = () => adb('shell', 'am', 'start', '-W', '-n', `${PKG}/.MainActivity`);

try {
  adb('logcat', '-c');
  start();
  await wait(6000);
  await shot('launch');
  if (expected === 'notice') {
    const seen = await device.info({ text: 'One update needed' }).then(() => true, () => false);
    check('old WebView shows the update notice', seen);
  } else {
    const page = await (await device.webView({ pkg: PKG })).page();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const btn = (name) => page.getByRole('button', { name, exact: true });
    const saved = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`kinetix:${k}`)), key);

    check('starts on the Atlas', (await page.locator('h1').first().innerText()).startsWith('Chest'));
    check('fonts load', (await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').length; })) >= 2);
    check('no sideways scroll', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
    check('no internet permission', !adb('shell', 'dumpsys', 'package', PKG).includes('android.permission.INTERNET'));

    await btn('Back').click(); await page.locator('[data-muscle="glutes"] path').first().click();
    check('tapping a muscle selects it', (await page.locator('h1').first().innerText()).startsWith('Glutes'));
    await btn('Show the move').click(); await wait(800); await shot('move');
    back(); await wait(800);
    check('back closes the form guide', (await page.locator('.drawer').count()) === 0 && focused());

    await page.getByRole('link', { name: 'My Week' }).click();
    await btn('Full Body 3-Day').click();
    await btn('Start workout').first().click(); await wait(800);
    check('screen stays on in a workout', awake());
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
    check('typed weight is kept', (await saved('live')).exercises[0].sets[0].kg === 62.5);

    // Leave, get killed by the system, return.
    adb('shell', 'input', 'keyevent', '3'); await wait(1500);
    adb('shell', 'am', 'force-stop', PKG); start(); await wait(5000);
    const again = await (await device.webView({ pkg: PKG })).page();
    again.on('pageerror', (e) => errors.push(String(e)));
    const b2 = (name) => again.getByRole('button', { name, exact: true });
    check('screen lock is released outside a workout', !awake());
    await again.getByRole('link', { name: /My Week/ }).click();
    await b2('Resume workout').click();
    check('workout survives a restart', (await again.getByRole('checkbox', { name: 'Set 1 done' }).first().getAttribute('aria-checked')) === 'true');
    await b2('Finish workout').click(); await wait(800);
    const sessions = () => again.evaluate(() => JSON.parse(localStorage.getItem('kinetix:sessions') ?? '[]').length);
    check('workout is logged', (await sessions()) === 1);
    await shot('progress');

    // Backup through Android's own file screens.
    await b2('Settings and backup').click(); await wait(600); await shot('settings');
    await b2('Export JSON').click(); await wait(4000); await shot('save-dialog');
    await device.tap({ text: /^save$/i }); await wait(2500);
    const files = adb('shell', 'find', '/sdcard/Download', '/sdcard/Documents', '-name', 'kinetix-backup*').trim();
    const text = files ? adb('shell', 'cat', files.split('\n')[0].trim()) : '';
    check('export writes a real file', text.includes('"app": "kinetix"'), `${files} ${text.length} bytes`);
    await b2('Erase').click(); await b2('Erase it all').click(); await wait(500);
    check('erase works', (await sessions()) === 0);
    await b2('Settings and backup').click(); await wait(600);
    await b2('Import JSON').click(); await wait(4000); await shot('open-dialog');
    await device.tap({ text: /^kinetix-backup.*/ }); await wait(3000);
    check('import restores the file', (await sessions()) === 1);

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
  check('no crashes', !adb('logcat', '-d', '-b', 'crash').includes(PKG));
} catch (e) {
  failed++;
  log.push(`FAIL stopped early: ${e.message.slice(0, 600)}`);
  await shot('stopped').catch(() => {});
}
writeFileSync(`shots/${sdk}-results.txt`, `${log.join('\n')}\n`);
console.log(log.join('\n'));
await device.close();
process.exit(failed ? 1 : 0);
