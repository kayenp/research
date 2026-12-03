// Browser checks of two tabs of the composer page on one Chrome profile.
// Needs google-chrome on the PATH and Node 22 or newer (global WebSocket and fetch).
// Run: node tests/browser/tabs.mjs. Add "raw" to check only that a storage event reaches the second tab.
// Exit 0: each check passed. Exit 1: a check failed.
import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// Arguments, in any order, all optional: a file:// address of the page (default: the page of this repo),
// "raw", and a folder for the temporary Chrome profile (default: the system temp folder).
const argv = process.argv.slice(2);
const page = argv.find((a) => a.startsWith('file://')) ?? new URL('../../fable-unknowns-prompt-guide.html', import.meta.url).href;
const raw = argv.includes('raw');
const tmp = argv.find((a) => !a.startsWith('file://') && a !== 'raw') ?? tmpdir();
const dir = mkdtempSync(join(tmp, 'prof-'));
const port = 9400 + Math.floor(Math.random() * 500);
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', `--user-data-dir=${dir}`,
  `--remote-debugging-port=${port}`, '--window-size=1280,900', 'about:blank'], { stdio: 'ignore' });
// The temporary folders go away when the script ends.
const temps = [dir];
const chromeGone = new Promise((r) => chrome.once('exit', r));
// Stops Chrome, waits for it to exit, removes the temporary folders, and ends with the code.
let finishing = false;
async function finish(code) {
  if (finishing) return;
  finishing = true;
  chrome.kill();
  await chromeGone;
  for (const d of temps) {
    try { rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
    catch (e) { console.log(`WARN a temporary folder stays: ${d}`); }
  }
  process.exit(code);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
const errors = [];
async function tab() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${page}`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const waiting = new Map();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description);
  });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  const js = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  };
  await sleep(800);
  return { js, send };
}
let fails = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`); if (!ok) fails++; };
try {
  const a = await tab(), b = await tab();
  if (raw) {
    await b.js(`window.got = []; addEventListener('storage', e => got.push(e.key))`);
    await a.js(`localStorage.setItem('probe', String(Date.now()))`);
    await sleep(300);
    check('raw: a storage event reaches the other file:// tab', (await b.js(`got.join(',')`)) === 'probe', await b.js(`got.join(',')`));
  } else {
    const names = (t) => t.js(`[...document.querySelectorAll('.preset-name')].map(e=>e.textContent).join(',')`);
    const save = (t, n) => t.js(`(()=>{document.querySelector('.comp-lines').closest('aside'); document.querySelector('[data-tpl] .act.add').click();
      const i=document.querySelector('.preset-save input'); i.value=${JSON.stringify(n)}; document.querySelector('.preset-save button').click();})()`);
    await save(a, 'From A');
    await sleep(300);
    check('tabs: a preset saved in tab A shows in tab B', (await names(b)) === 'From A', await names(b));
    await save(b, 'From B');
    await sleep(300);
    check('tabs: tab A shows both presets after tab B saves', (await names(a)) === 'From A,From B', await names(a));
    const c = await tab();
    check('tabs: a new tab shows both presets', (await names(c)) === 'From A,From B', await names(c));
    check('tabs: the composer of tab A follows tab B', (await a.js(`document.querySelectorAll('.comp-lines > .row').length`)) === 2,
      String(await a.js(`document.querySelectorAll('.comp-lines > .row').length`)));
    // A rename open in tab B is cancelled when tab A changes the presets.
    await b.js(`document.querySelector('.p-ren').click()`);
    await a.js(`document.querySelector('.p-del').click()`);
    await sleep(300);
    check('tabs: an open rename is cancelled, with a notice', (await names(b)) === 'From B' &&
      (await b.js(`!document.querySelector('.preset-list input') && document.querySelector('.presets .notice').textContent`)) === 'Presets changed in another tab.',
      `${await names(b)} ${await b.js(`document.querySelector('.presets .notice').textContent`)}`);
    const undoBefore = await a.js(`!!document.querySelector('.presets .notice button')`);
    await save(b, 'From B2');
    await sleep(300);
    check('tabs: a save in tab B removes the Undo of the delete in tab A', undoBefore &&
      !(await a.js(`!!document.querySelector('.presets .notice button')`)) && (await names(a)) === 'From B,From B2', await names(a));
    const undoWith = (t, p) => t.js(`[...document.querySelectorAll('.notice')].some(n=>n.textContent.startsWith(${JSON.stringify(p)}) && !!n.querySelector('button'))`);
    const rows = (t) => t.js(`document.querySelectorAll('.comp-lines > .row').length`);
    const field = (t) => t.js(`document.querySelector('[data-tpl="context-1"] .field').textContent`);
    const type = (t, s) => t.js(`(()=>{const f=document.querySelector('[data-tpl="context-1"] .field'); f.focus(); document.execCommand('insertText', false, ${JSON.stringify(s)});})()`);
    // 1. The Undo of Reset all in tab A goes away when tab B changes the guide.
    await type(a, 'old');
    await sleep(300);
    await a.js(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Reset all').click()`);
    const resetUndo = await undoWith(a, 'Guide reset.');
    await type(b, 'from B');
    await sleep(300);
    check('state: a guide change in tab B removes the Reset all Undo in tab A', resetUndo && !(await undoWith(a, 'Guide reset.')) && (await field(a)) === 'from B',
      `undo before ${resetUndo}, after ${await undoWith(a, 'Guide reset.')}, field '${await field(a)}'`);
    // 2. The Undo of Clear in tab A goes away when tab B changes the composer.
    await a.js(`document.querySelector('[data-tpl] .act.add').click()`);
    await sleep(300);
    await a.js(`[...document.querySelectorAll('.composer button')].find(b=>b.textContent==='Clear').click()`);
    const clearUndo = await undoWith(a, 'Composer cleared.');
    await b.js(`document.querySelector('[data-tpl] .act.add').click()`);
    await sleep(300);
    check('state: a composer change in tab B removes the Clear Undo in tab A', clearUndo && !(await undoWith(a, 'Composer cleared.')) && (await rows(a)) === 1,
      `undo before ${clearUndo}, after ${await undoWith(a, 'Composer cleared.')}, rows ${await rows(a)}`);
    // 3. A rare path: tab B changes the state while tab A keeps the focus, for example by a script. An open line edit
    // in tab A is then lost, so tab A tells why. A person does not reach this path: see checks 4 and 5.
    await a.js(`document.querySelector('.comp-lines .row .edit').click()`);
    await a.js(`(()=>{const t=document.querySelector('.comp-lines textarea.edit'); t.select(); document.execCommand('insertText', false, 'half typed');})()`);
    await b.js(`document.querySelector('[data-tpl] .act.add').click()`);
    await sleep(300);
    const compNotice = await a.js(`document.querySelector('.composer .tools .notice').textContent`);
    check('state: an open line edit in tab A ends with a notice when tab B changes the state while tab A keeps the focus',
      compNotice === 'The composer changed in another tab.' && !(await a.js(`!!document.querySelector('.comp-lines textarea')`)) && (await rows(a)) === 2 &&
      !(await b.js(`localStorage.getItem('fable-guide:state:v1').includes('half typed')`)),
      `notice '${compNotice}', rows ${await rows(a)}`);
    // 4 and 5. The real path: a person must bring tab B to the front to change it. Then the edit box of tab A loses
    // the focus, and the blur saves the edit before tab B changes the state. Nothing is lost, and no notice shows.
    const front = async (t) => { await t.send('Page.bringToFront'); await sleep(300); };
    const firstLine = (t) => t.js(`document.querySelector('.comp-lines > .row .text').textContent`);
    await front(a);
    await a.js(`document.querySelector('.comp-lines .row .edit').click()`);
    await a.js(`(()=>{const t=document.querySelector('.comp-lines textarea.edit'); t.select(); document.execCommand('insertText', false, 'Typed in A.');})()`);
    await front(b);
    const shownInB = (await firstLine(b)).includes('Typed in A.');
    const rowsBefore = await rows(b);
    await b.js(`document.querySelector('[data-tpl] .act.add').click()`);
    await sleep(300);
    const compNotice4 = await a.js(`document.querySelector('.composer .tools .notice').textContent`);
    check('state: a tab switch saves an open line edit, and tab B shows it', shownInB && (await rows(a)) === rowsBefore + 1 &&
      (await firstLine(a)).includes('Typed in A.') && !(await a.js(`!!document.querySelector('.comp-lines textarea')`)) &&
      compNotice4 !== 'The composer changed in another tab.',
      `shown in B ${shownInB}, rows ${await rows(a)} of ${rowsBefore + 1}, line A '${await firstLine(a)}', notice '${compNotice4}'`);
    await front(a);
    await a.js(`document.querySelector('.p-ren').click()`);
    await a.js(`(()=>{const i=document.querySelector('.preset-list input'); i.select(); document.execCommand('insertText', false, 'Renamed in A');})()`);
    await front(b);
    const renamedInB = (await names(b)).split(',').includes('Renamed in A');
    await save(b, 'From B3');
    await sleep(300);
    const preNotice5 = await a.js(`document.querySelector('.presets .notice').textContent`);
    check('presets: a tab switch saves an open rename, and tab B shows it', renamedInB &&
      (await names(a)).split(',').includes('Renamed in A') && (await names(a)).split(',').includes('From B3') &&
      !(await a.js(`!!document.querySelector('.preset-list input')`)) && preNotice5 !== 'Presets changed in another tab.',
      `renamed in B ${renamedInB}, names A '${await names(a)}', notice '${preNotice5}'`);
    check('no script errors', errors.length === 0, errors.join(' | '));
  }
} catch (e) { console.log(`FAIL the driver stopped: ${e.message}`); fails++; }
await finish(fails ? 1 : 0);
