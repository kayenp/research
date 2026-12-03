// Browser checks of the composer: drives headless Chrome over CDP with real input events.
// Needs google-chrome on the PATH and Node 22 or newer (global WebSocket and fetch).
// Run: node tests/browser/drive.mjs (91 checks at 1280 px), node tests/browser/drive.mjs 390 (10 checks, narrow).
// Exit 0: each check passed. Exit 1: a check failed.
import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Arguments, in any order, all optional: a file:// address of the page (default: the page of this repo),
// a width in px (default 1280), and a folder for the temporary Chrome profile (default: the system temp folder).
const argv = process.argv.slice(2);
const page = argv.find((a) => a.startsWith('file://')) ?? new URL('../../fable-unknowns-prompt-guide.html', import.meta.url).href;
const width = Number(argv.find((a) => /^\d+$/.test(a)) ?? 1280);
const tmp = argv.find((a) => !a.startsWith('file://') && !/^\d+$/.test(a)) ?? tmpdir();
const dir = mkdtempSync(join(tmp, 'prof-'));
// A new port for each run: an old Chrome can keep its port for a moment after kill().
const port = 9400 + Math.floor(Math.random() * 500);
const chrome = spawn('google-chrome', ['--headless=new', '--disable-gpu', '--no-sandbox', `--user-data-dir=${dir}`,
  `--remote-debugging-port=${port}`, `--window-size=${width},900`, 'about:blank'], { stdio: 'ignore' });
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
let targets;
for (let i = 0; i < 50; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); }
}
// A driver fault ends the run as a failure, and still stops Chrome.
process.on('uncaughtException', (e) => { console.log(`FAIL the driver stopped: ${e.message}`); finish(1); });
process.on('unhandledRejection', (e) => { console.log(`FAIL the driver stopped: ${e?.message ?? e}`); finish(1); });
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const waiting = new Map(); const errors = [];
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(JSON.stringify(d.params.args));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result.result.value;
};
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const key = (k, code, kc) => send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: kc })
  .then(() => send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: kc }));
const SPACE = [' ', 'Space', 32], DOWN = ['ArrowDown', 'ArrowDown', 40], UP = ['ArrowUp', 'ArrowUp', 38], ESC = ['Escape', 'Escape', 27];

let fails = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + extra}`); if (!ok) fails++; };
const order = (b) => js(`(JSON.parse(localStorage.getItem('fable-guide:state:v1'))||{guide:{}}).guide['${b}']?.order.join(',') ?? 'none'`);
const domOrder = (b) => js(`[...document.querySelector('[data-tpl="${b}"] .lines').children].map(r=>r.dataset.line).join(',')`);
// Centre of the handle of row n of block b, after scrolling the block into view.
const handleAt = (b, n) => js(`(()=>{const l=document.querySelector('[data-tpl="${b}"] .lines'); l.scrollIntoView({block:'center',behavior:'instant'});
  const r=l.children[${n}].querySelector('.handle').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2];})()`);
const rowBottom = (b, n) => js(`(()=>{const r=document.querySelector('[data-tpl="${b}"] .lines').children[${n}].getBoundingClientRect(); return r.bottom-2;})()`);


// Composer helpers.
const comp = () => js(`(JSON.parse(localStorage.getItem('fable-guide:state:v1'))||{composer:[]}).composer.map(c=>c.src).join(',')`);
const compText = () => js(`(JSON.parse(localStorage.getItem('fable-guide:state:v1'))||{composer:[]}).composer.map(c=>c.pieces.map(p=>p.t??('['+p.f+'='+p.v+']')).join('')).join('|')`);
const compRows = () => js(`document.querySelectorAll('.comp-lines > .row').length`);
const compHandle = (n) => js(`(()=>{const row=document.querySelector('.comp-lines').children[${n}]; row.scrollIntoView({block:'nearest',behavior:'instant'});
  const r=row.querySelector('.handle').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2];})()`);
const compRow = (n) => js(`(()=>{const r=document.querySelector('.comp-lines').children[${n}].getBoundingClientRect(); return [r.x+r.width/2, r.top, r.bottom];})()`);
const compBox = () => js(`(()=>{const r=document.querySelector('.comp-lines').getBoundingClientRect(); return [r.x+r.width/2, r.top+r.height/2];})()`);
const btn = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
const noticeUndo = (sel) => js(`document.querySelector('${sel} .notice button').click()`);
// Drags from (x, y) to (tx, ty) in 8 steps. Gives the label text and the body classes just before the release.
async function dragTo(x, y, tx, ty) {
  await mouse('mousePressed', x, y);
  for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x + (tx - x) * i / 8, y + (ty - y) * i / 8);
  await sleep(30);
  const seen = await js(`(document.querySelector('.drag-label')?.textContent||'') + '|' + document.body.className`);
  await mouse('mouseReleased', tx, ty);
  await sleep(50);
  return seen;
}

await send('Runtime.enable');
await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(()=>{});
await send('Page.enable');
await send('Page.navigate', { url: page });
await sleep(800);

if (width < 1200) {
  check('narrow: the drawer bar shows and the composer body is hidden', await js(`getComputedStyle(document.querySelector('.comp-bar')).display!=='none' &&
    document.querySelector('.comp-bar').textContent==='Composer · 0 lines ▲' && getComputedStyle(document.querySelector('.comp-body')).display==='none'`),
    await js(`document.querySelector('.comp-bar').textContent`));
  check('narrow: the page has bottom padding for the bar', await js(`parseFloat(getComputedStyle(document.body).paddingBottom) >= document.querySelector('.composer').offsetHeight`));
  let [x, y] = await handleAt('plan-1', 1);
  await mouse('mousePressed', x, y);
  for (let i = 1; i <= 3; i++) await mouse('mouseMoved', x, y + 4 * i);
  await sleep(30);
  const opened = await js(`document.querySelector('.composer').classList.contains('open') && getComputedStyle(document.querySelector('.comp-body')).display!=='none'`);
  // The drawer slides up when it opens, so the target is read after the slide.
  await js(`Promise.all(document.getAnimations().map(a=>a.finished))`);
  const [tx, ty] = await compBox();
  for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x + (tx - x) * i / 8, y + 12 + (ty - y - 12) * i / 8);
  await sleep(30);
  const lbl = await js(`document.querySelector('.drag-label')?.textContent`);
  await mouse('mouseReleased', tx, ty); await sleep(50);
  check('narrow: a drag start opens the drawer', opened);
  check('narrow: a drop in the drawer copies the line', lbl === 'Copy' && (await comp()) === 'plan-1:1' && (await order('plan-1')) === '0,1,2,3', `${lbl} ${await comp()}`);
  check('narrow: the bar counts the lines', await js(`document.querySelector('.comp-bar').textContent`) === 'Composer · 1 line ▼');
  await btn('.comp-bar');
  check('narrow: the bar closes the drawer', await js(`getComputedStyle(document.querySelector('.comp-body')).display==='none' && document.querySelector('.comp-bar').getAttribute('aria-expanded')==='false'`));
  // At time 0 of the slide, the bar is where the closed bar was, so the bar does not jump.
  const closedTop = await js(`document.querySelector('.comp-bar').getBoundingClientRect().top`);
  // The click and the reads are in one call, so the slide cannot end before the reads.
  const slide = await js(`(()=>{document.querySelector('.comp-bar').click(); const a=document.querySelector('.composer').getAnimations().find(x=>x.animationName==='drawer-up'); if(!a) return 'none';
    a.pause(); a.currentTime=0; const t=document.querySelector('.comp-bar').getBoundingClientRect().top, d=a.effect.getTiming().duration; a.finish(); return [t, d];})()`);
  check('narrow: the drawer slides up from the bar when it opens', Array.isArray(slide) && Math.abs(slide[0] - closedTop) <= 1 && slide[1] <= 300,
    `${JSON.stringify(slide)}, closed bar top ${closedTop}`);
  await js(`(()=>{const i=document.querySelector('.preset-save input'); i.scrollIntoView({block:'nearest',behavior:'instant'}); i.focus();})()`);
  await send('Input.insertText', { text: 'Phone' });
  await key('Enter', 'Enter', 13);
  check('narrow: the presets are in the drawer and Save works there', await js(`(()=>{const r=document.querySelector('.preset-save input').getBoundingClientRect(); return r.width>100 && r.bottom<=innerHeight;})()`) &&
    (await js(`[...document.querySelectorAll('.preset-name')].map(e=>e.textContent).join()`)) === 'Phone');
  await btn('.comp-bar');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  check('narrow: with reduced motion, the drawer opens with no slide', await js(`(()=>{const c=document.querySelector('.composer'); document.querySelector('.comp-bar').click();
    return c.getAnimations().length===0 && getComputedStyle(c).animationName==='none' && getComputedStyle(document.querySelector('.comp-body')).display!=='none';})()`));
  check('no script errors', errors.length === 0, errors.join(' | '));
  await finish(fails ? 1 : 0);
}

check('26 rows render', (await js(`document.querySelectorAll('.row').length`)) === 26);
check('no old Edit text or Reset buttons', (await js(`[...document.querySelectorAll('button')].filter(b=>/^(Edit text|Reset)$/.test(b.textContent)).length`)) === 0);
check('Reset all button exists', (await js(`[...document.querySelectorAll('button')].some(b=>b.textContent==='Reset all')`)));

// 1. Pointer drag inside plan-1: row 0 to below row 2.
let [x, y] = await handleAt('plan-1', 0);
let target = await rowBottom('plan-1', 2);
await mouse('mousePressed', x, y);
for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x, y + (target - y) * i / 8);
const label = await js(`document.querySelector('.drag-label')?.textContent`);
const lineShown = await js(`!!document.querySelector('.drop-line') && !document.querySelector('.drop-line').hidden`);
await mouse('mouseReleased', x, target);
await sleep(50);
check('drag shows the Move label and the drop line', label === 'Move' && lineShown, `${label} ${lineShown}`);
check('pointer drag moves row 0 below row 2', (await order('plan-1')) === '1,2,0,3' && (await domOrder('plan-1')) === '1,2,0,3', await order('plan-1'));
check('drag label and drop line are gone after the drop', await js(`!document.querySelector('.drag-label') && !document.querySelector('.drop-line')`));

// 2. Esc during a drag: no change.
[x, y] = await handleAt('plan-1', 0);
await mouse('mousePressed', x, y);
for (let i = 1; i <= 5; i++) await mouse('mouseMoved', x, y + 15 * i);
await key(...ESC);
await mouse('mouseReleased', x, y + 75);
check('Esc cancels a drag', (await order('plan-1')) === '1,2,0,3', await order('plan-1'));

// 3. Drop outside the block: no change, and the label says No drop.
[x, y] = await handleAt('plan-1', 0);
await mouse('mousePressed', x, y);
for (let i = 1; i <= 6; i++) await mouse('mouseMoved', x, y - 40 * i);
const nd = await js(`document.querySelector('.drag-label')?.textContent + '|' + document.body.classList.contains('no-drop')`);
await mouse('mouseReleased', x, y - 240);
check('a drop outside the block does nothing and shows No drop', (await order('plan-1')) === '1,2,0,3' && nd === 'No drop|true', `${await order('plan-1')} ${nd}`);

// 4. A plain mouse click on a handle does not pick the line up.
[x, y] = await handleAt('plan-1', 0);
await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y);
check('a mouse click on the handle does not lift the line', (await js(`document.querySelectorAll('.row.lifted').length`)) === 0);

// 5. Keyboard: Space, ArrowDown, ArrowDown, Space.
await js(`document.querySelector('[data-tpl="plan-1"] .lines').children[0].querySelector('.handle').focus()`);
await key(...SPACE);
check('Space lifts the line', (await js(`document.querySelectorAll('.row.lifted').length`)) === 1);
await key(...DOWN); await key(...DOWN);
check('the handle keeps the focus after a keyboard move', await js(`document.activeElement.classList.contains('handle') && document.activeElement.closest('.row').dataset.line`) === '1');
await key(...SPACE);
check('keyboard moves the line two places down', (await order('plan-1')) === '2,0,1,3' && (await js(`document.querySelectorAll('.row.lifted').length`)) === 0, await order('plan-1'));

// 6. Keyboard Esc puts the line back.
await key(...SPACE); await key(...DOWN); await key(...DOWN); await key(...ESC);
check('Esc after keyboard moves puts the line back', (await order('plan-1')) === '2,0,1,3', await order('plan-1'));

// 7. ↑ and ↓ buttons, with the focus kept on the button.
await js(`document.querySelector('[data-tpl="plan-1"] .lines').children[3].querySelector('.up').click()`);
check('the up button moves the last line up', (await order('plan-1')) === '2,0,3,1', await order('plan-1'));
await js(`document.querySelector('[data-tpl="plan-1"] .lines').children[0].querySelector('.up').click()`);
check('the up button on the first line does nothing', (await order('plan-1')) === '2,0,3,1');

// 8. Field value follows its field, and survives a reload.
await js(`(()=>{const f=document.querySelector('[data-tpl="context-1"] .field'); f.focus(); document.execCommand('insertText', false, 'a tester');})()`);
await js(`document.querySelector('[data-tpl="context-1"] .lines').children[0].querySelector('.down').click()`);
await send('Page.reload'); await sleep(800);
check('value and order survive a reload', (await js(`document.querySelector('[data-tpl="context-1"] [data-line="0"] .field').textContent`)) === 'a tester' &&
  (await order('context-1')) === '1,0,2,3,4' && (await domOrder('plan-1')) === '2,0,3,1', `${await order('context-1')} ${await domOrder('plan-1')}`);

// 10. Reset all, then Undo.
await js(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Reset all').click()`);
const notice = await js(`document.querySelector('.notice').textContent`);
check('Reset all resets order and values, and shows Undo', (await order('plan-1')) === '0,1,2,3' && (await order('context-1')) === '0,1,2,3,4' &&
  (await js(`document.querySelector('[data-tpl="context-1"] .field').textContent`)) === '' && notice === 'Guide reset. Undo', notice);
await js(`[...document.querySelectorAll('.notice button')].find(b=>b.textContent==='Undo').click()`);
check('Undo restores the guide', (await order('plan-1')) === '2,0,3,1' && (await js(`document.querySelector('[data-tpl="context-1"] [data-line="0"] .field').textContent`)) === 'a tester');
check('the focus goes back to Reset all after Undo', await js(`document.activeElement.textContent`) === 'Reset all');

// 11. Old keys are ignored, and a broken saved state does not break the page.
await js(`localStorage.setItem('fable-guide:state:v1', '{not json'); localStorage.setItem('fable-guide:plan-1', '{"mode":"edit","text":"x"}')`);
await send('Page.reload'); await sleep(800);
check('broken saved state gives the original page', (await js(`document.querySelectorAll('.row').length`)) === 26 && (await domOrder('plan-1')) === '0,1,2,3');


// 12. The composer, wide layout.
check('wide: the composer is a panel on the right that stays in view', await js(`(()=>{const r=document.querySelector('.composer').getBoundingClientRect();
  return r.right===document.documentElement.clientWidth && r.width===360 && r.top===0 && getComputedStyle(document.querySelector('.comp-bar')).display==='none';})()`));
check('wide: the guide keeps its width', await js(`document.querySelector('main').getBoundingClientRect().width`) === 860);
check('the empty composer shows its hint, and Copy and Clear are disabled', await js(`getComputedStyle(document.querySelector('.comp-lines'),'::before').content.includes('Drag lines here') &&
  document.querySelector('.composer .tool.primary').getAttribute('aria-disabled')==='true'`));

// + copies a line to the end, with its label.
await js(`document.querySelector('[data-tpl="plan-1"] .lines').children[0].querySelector('.add').click()`);
check('+ copies a line into the composer, with its label', (await comp()) === 'plan-1:0' && (await js(`document.querySelector('.comp-lines .src-tag').textContent`)) === 'from Step 5');

// Each icon button shows its label on mouse-over. The drag handle does not.
const tips = await js(`(()=>{const out={}; for (const c of ['up','down','edit','add','del']) { const bs=[...document.querySelectorAll('.act.'+c)];
  out[c]=bs.length>0 && bs.every(b=>b.title!=='' && b.title===b.getAttribute('aria-label')); }
  out.handle=[...document.querySelectorAll('.handle')].every(h=>!h.title); return out;})()`);
check('icon buttons have a mouse-over label equal to their aria-label, and handles have none', Object.values(tips).every(Boolean), JSON.stringify(tips));

// A value goes with the copy. A later value in the guide does not change the copy.
await js(`(()=>{const f=document.querySelector('[data-tpl="context-1"] .field'); f.focus(); document.execCommand('insertText', false, 'a dev');})()`);
[x, y] = await handleAt('context-1', 0);
let [cx, , cb] = await compRow(0);
let seen = await dragTo(x, y, cx, cb + 6);
check('a drag to the composer shows Copy and the copy pointer', seen.startsWith('Copy|') && seen.includes('copying'), seen);
check('the drop puts the copy below the line, and the guide does not change', (await comp()) === 'plan-1:0,context-1:0' && (await order('context-1')) === '0,1,2,3,4', await comp());
await js(`(()=>{const f=document.querySelector('[data-tpl="context-1"] .field'); f.focus(); document.execCommand('insertText', false, ' later');})()`);
check('the copy keeps the value of the drag time', (await compText()).split('|')[1] === 'Context about me: [your role=a dev] and [your experience with this problem and this codebase=].', await compText());

// The same line twice, at the top.
[x, y] = await handleAt('plan-1', 0);
let [, ct] = await compRow(0);
await dragTo(x, y, cx, ct + 3);
check('the same line can go in twice, at the top', (await comp()) === 'plan-1:0,plan-1:0,context-1:0', await comp());

// Composer drag: the last line to the top.
[x, y] = await compHandle(2);
[, ct] = await compRow(0);
seen = await dragTo(x, y, cx, ct + 3);
check('a drag inside the composer shows Move and moves the line', seen.startsWith('Move|') && (await comp()) === 'context-1:0,plan-1:0,plan-1:0', `${seen} ${await comp()}`);

// Composer line over a guide block: No drop.
[x, y] = await compHandle(0);
const [gx, gy] = await js(`(()=>{const r=document.querySelector('[data-tpl="plan-1"] .lines').getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2];})()`);
seen = await dragTo(x, y, gx, gy);
check('a composer line over a guide block shows No drop and does nothing', seen.startsWith('No drop|') && seen.includes('no-drop') &&
  (await comp()) === 'context-1:0,plan-1:0,plan-1:0' && (await order('plan-1')) === '0,1,2,3', `${seen} ${await comp()}`);

// Esc during a drag to the composer.
[x, y] = await handleAt('plan-1', 2);
await mouse('mousePressed', x, y);
for (let i = 1; i <= 8; i++) await mouse('mouseMoved', x + (cx - x) * i / 8, y + (ct - y) * i / 8);
await key(...ESC);
await mouse('mouseReleased', cx, ct);
check('Esc cancels a drag to the composer', (await comp()) === 'context-1:0,plan-1:0,plan-1:0');

// Keyboard in the composer.
await js(`document.querySelector('.comp-lines').children[0].querySelector('.handle').focus()`);
await key(...SPACE); await key(...DOWN); await key(...DOWN); await key(...SPACE);
check('the keyboard moves a composer line', (await comp()) === 'plan-1:0,plan-1:0,context-1:0' && (await js(`document.querySelectorAll('.row.lifted').length`)) === 0, await comp());
await key(...SPACE); await key(...UP); await key(...ESC);
check('Esc puts a composer line back', (await comp()) === 'plan-1:0,plan-1:0,context-1:0', await comp());
await js(`document.querySelector('.comp-lines').children[1].querySelector('.up').click()`);
check('the up button moves a composer line, and the focus stays on it', (await js(`document.activeElement.classList.contains('up') && [...document.querySelector('.comp-lines').children].indexOf(document.activeElement.closest('.row'))`)) === 0);

// A field in the composer.
await js(`(()=>{const f=document.querySelector('.comp-lines').children[2].querySelectorAll('.field')[1]; f.focus(); document.execCommand('insertText', false, 'none');})()`);
check('a composer field saves its value in the composer only', (await compText()).split('|')[2].endsWith('[your experience with this problem and this codebase=none].') &&
  (await js(`document.querySelectorAll('[data-tpl="context-1"] .field')[1].textContent`)) === '', await compText());

// Edit, then Undo.
await js(`document.querySelector('.comp-lines').children[2].querySelector('.edit').click()`);
const taVal = await js(`document.querySelector('.comp-lines textarea.edit')?.value`);
check('edit shows the line as text with the values written in', taVal === 'Context about me: a dev and none.', taVal);
await js(`(()=>{const t=document.querySelector('.comp-lines textarea.edit'); t.select(); document.execCommand('insertText', false, 'I am a dev.');})()`);
await key('Enter', 'Enter', 13);
check('Enter saves the edit as plain text with no fields', (await compText()).split('|')[2] === 'I am a dev.' &&
  (await js(`document.querySelector('.comp-lines').children[2].querySelectorAll('.field').length`)) === 0 && (await js(`document.activeElement.classList.contains('edit')`)), await compText());
await noticeUndo('.composer');
check('Undo brings back the line with its fields', (await compText()).split('|')[2].startsWith('Context about me: [your role=a dev]'), await compText());
await js(`document.querySelector('.comp-lines').children[2].querySelector('.edit').click()`);
await js(`(()=>{const t=document.querySelector('.comp-lines textarea.edit'); t.select(); document.execCommand('insertText', false, 'gone');})()`);
await key(...ESC);
check('Escape cancels an edit', (await compText()).split('|')[2].startsWith('Context about me: [your role=a dev]') && (await js(`!document.querySelector('.comp-lines textarea')`)));

// Remove, then Undo.
await js(`document.querySelector('.comp-lines').children[0].querySelector('.del').click()`);
check('✕ removes a line and shows Undo', (await comp()) === 'plan-1:0,context-1:0' && (await js(`document.querySelector('.composer .notice').textContent`)) === 'Line removed. Undo');
await noticeUndo('.composer');
check('Undo brings back the removed line', (await comp()) === 'plan-1:0,plan-1:0,context-1:0');

// Copy of the composer.
await btn('.composer .tool.primary');
await sleep(150);
const clip = await js(`navigator.clipboard.readText().catch(e=>'ERR '+e)`);
const fb = await js(`document.querySelector('.composer textarea.fallback')?.value ?? null`);
const want = 'Write an implementation plan in HTML.\nWrite an implementation plan in HTML.\nContext about me: a dev and none.';
check('Copy gives the composer text', clip === want || fb === want, JSON.stringify({ clip, fb }));
check('Copy shows no blanks left', (await js(`document.querySelector('.composer .tool.primary').textContent`)) === 'Copied' || fb === want);

// Reload keeps the composer. Reset all does not change it.
await send('Page.reload'); await sleep(800);
check('the composer survives a reload', (await compRows()) === 3 && (await comp()) === 'plan-1:0,plan-1:0,context-1:0');
await js(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Reset all').click()`);
check('Reset all does not change the composer', (await comp()) === 'plan-1:0,plan-1:0,context-1:0' && (await js(`document.querySelector('[data-tpl="context-1"] .field').textContent`)) === '');
await js(`document.querySelector('[data-tpl="pitch-1"] .lines').children[0].querySelector('.add').click()`);
await noticeUndo('.guide-tools');
check('the Undo of Reset all keeps a later composer line', (await comp()) === 'plan-1:0,plan-1:0,context-1:0,pitch-1:0' &&
  (await js(`document.querySelector('[data-tpl="context-1"] .field').textContent`)) === 'a dev later', await comp());

// A later composer change removes the Undo of Clear.
await btn('.composer .tool:not(.primary)');
check('Clear empties the composer and shows Undo', (await comp()) === '' && (await js(`document.querySelector('.composer .notice').textContent`)) === 'Composer cleared. Undo');
await noticeUndo('.composer');
check('Undo of Clear brings back all lines', (await comp()) === 'plan-1:0,plan-1:0,context-1:0,pitch-1:0');
await btn('.composer .tool:not(.primary)');
await js(`document.querySelector('[data-tpl="pitch-1"] .lines').children[1].querySelector('.add').click()`);
check('a later composer change removes the Undo of Clear', (await comp()) === 'pitch-1:1' && (await js(`!document.querySelector('.composer .notice button')`)));

// A bad saved composer does not break the page.
await js(`localStorage.setItem('fable-guide:state:v1', JSON.stringify({v:1,guide:{},composer:[{src:'x',pieces:[{t:'<img src=x onerror=console.log(1)>'}]},{bad:1}]}))`);
await send('Page.reload'); await sleep(800);
check('a saved composer line shows as text, and a bad line is skipped', (await compRows()) === 1 && (await js(`document.querySelector('.comp-lines img')`)) === null &&
  (await js(`document.querySelector('.comp-lines .text').firstChild.textContent`)) === '<img src=x onerror=console.log(1)>');

// Commit 4: presets.
const PK = 'fable-guide:presets:v1';
const pnames = () => js(`[...document.querySelectorAll('.preset-list li .preset-name')].map(e=>e.textContent).join(',')`);
const stored = () => js(`(JSON.parse(localStorage.getItem('${PK}'))||{presets:[]}).presets.map(p=>p.name+':'+p.lines.length).join(',')`);
const pnotice = () => js(`document.querySelector('.presets .notice').textContent`);
const typeName = async (text) => { await js(`(()=>{const i=document.querySelector('.preset-save input'); i.focus(); i.select();})()`); await send('Input.insertText', { text }); };
const pbtn = (i, cls) => js(`document.querySelector('.preset-list').children[${i}].querySelector('.${cls}').click()`);
const dl = mkdtempSync(join(tmp, 'dl-'));
temps.push(dl);
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
const setFile = async (path) => {
  const doc = await send('DOM.getDocument');
  const q = await send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: '.presets input[type=file]' });
  await send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: [path] });
  await sleep(300);
};
await js(`localStorage.clear(); localStorage.setItem('fable-guide:state:v1', JSON.stringify({v:1,guide:{},composer:[
  {src:'context-1:0',pieces:[{t:'Context about me: '},{f:'your role',v:'a dev'},{t:'.'}]},{src:'plan-1:0',pieces:[{t:'Write a plan.'}]}]}))`);
await send('Page.reload'); await sleep(800);
check('presets: the panel shows "No presets yet." and Export is off', (await js(`getComputedStyle(document.querySelector('.preset-list'),'::before').content`)) === '"No presets yet."' &&
  (await js(`document.querySelector('.presets .tool:not(.primary):last-of-type').getAttribute('aria-disabled')`)) === 'true');
await btn('.preset-save .tool');
check('presets: Save with no name asks for a name', (await pnotice()) === 'Type a name for the preset.' && (await stored()) === '');
await typeName('Session start');
await btn('.preset-save .tool');
check('presets: Save keeps the composer as a preset', (await pnames()) === 'Session start' && (await stored()) === 'Session start:2' &&
  (await js(`document.querySelector('.preset-list .preset-count').textContent`)) === '2 lines' && (await pnotice()) === 'Saved "Session start".', await pnotice());
await typeName('SESSION START');
await btn('.preset-save .tool');
check('presets: Save refuses a name that exists in another case', (await stored()) === 'Session start:2' && (await pnotice()).startsWith('A preset named "SESSION START" exists'), await pnotice());
await js(`document.querySelector('.comp-lines').children[0].querySelector('.del').click()`);
await typeName('Short');
await key('Enter', 'Enter', 13);
check('presets: Enter in the name box saves', (await stored()) === 'Session start:2,Short:1' && (await js(`document.querySelector('.preset-save input').value`)) === '');

// Load replaces the composer, with Undo.
await pbtn(0, 'p-load');
check('presets: Load replaces the composer', (await compText()) === 'Context about me: [your role=a dev].|Write a plan.' && (await compRows()) === 2, await compText());
await noticeUndo('.composer');
check('presets: Undo of Load brings back the old composer', (await compText()) === 'Write a plan.', await compText());
await pbtn(0, 'p-load');
await js(`(()=>{const f=document.querySelector('.comp-lines .field'); f.focus(); document.execCommand('selectAll'); document.execCommand('insertText', false, 'a lead');})()`);
check('presets: a field change after Load does not change the preset', (await js(`JSON.parse(localStorage.getItem('${PK}')).presets[0].lines[0].pieces[1].v`)) === 'a dev');

// Rename.
await pbtn(1, 'p-ren');
await js(`(()=>{const i=document.querySelector('.preset-list input'); i.select();})()`);
await send('Input.insertText', { text: 'Tiny' });
await key('Enter', 'Enter', 13);
check('presets: Rename and Enter change the name', (await stored()) === 'Session start:2,Tiny:1' && (await js(`document.activeElement.classList.contains('p-ren')`)), await stored());
await pbtn(1, 'p-ren');
await js(`document.querySelector('.preset-list input').select()`);
await send('Input.insertText', { text: 'session START' });
await key('Enter', 'Enter', 13);
check('presets: Rename refuses the name of another preset', (await stored()) === 'Session start:2,Tiny:1' && (await pnotice()).includes('The name did not change'), await pnotice());
await pbtn(1, 'p-ren');
await send('Input.insertText', { text: 'Gone' });
await key(...ESC);
check('presets: Escape cancels a rename', (await stored()) === 'Session start:2,Tiny:1' && (await js(`!document.querySelector('.preset-list input')`)));

// Delete with Undo, and a later change removes the Undo.
await pbtn(0, 'p-del');
check('presets: Delete removes the preset and shows Undo', (await stored()) === 'Tiny:1' && (await pnotice()) === 'Deleted "Session start". Undo', await pnotice());
await noticeUndo('.presets');
check('presets: Undo of Delete brings it back in its place', (await stored()) === 'Session start:2,Tiny:1');
await pbtn(1, 'p-del');
await typeName('Later');
await btn('.preset-save .tool');
check('presets: a later Save replaces the Undo of Delete', (await stored()) === 'Session start:2,Later:2' && (await js(`!document.querySelector('.presets .notice button')`)), await stored());

// Clear and Reset all do not change the presets.
await btn('.composer .tools .tool:not(.primary)');
await js(`[...document.querySelectorAll('button')].find(b=>b.textContent==='Reset all').click()`);
check('presets: Clear and Reset all do not change the presets', (await stored()) === 'Session start:2,Later:2' && (await comp()) === '');

// Export, then import the same file.
await js(`[...document.querySelectorAll('.presets button')].find(b=>b.textContent==='Export').click()`);
await sleep(800);
const files = readdirSync(dl).filter((f) => f.endsWith('.json'));
const exp = files.length ? JSON.parse(readFileSync(join(dl, files[0]), 'utf8')) : null;
check('presets: Export downloads the export file', !!exp && /^fable-guide-presets-\d{4}-\d\d-\d\d\.json$/.test(files[0]) && exp.format === 'fable-guide-presets' &&
  exp.version === 1 && exp.presets.map((p) => p.name).join(',') === 'Session start,Later', JSON.stringify(files));
await setFile(join(dl, files[0]));
check('presets: Import of the same file adds "(imported)" names', (await pnames()) === 'Session start,Later,Session start (imported),Later (imported)' &&
  (await pnotice()) === 'Imported 2 presets.', `${await pnames()} | ${await pnotice()}`);
// The same file again: the input was emptied, so a change still fires.
await setFile(join(dl, files[0]));
check('presets: a second import of the same file gives "(imported 2)" names', (await pnames()).endsWith('Session start (imported 2),Later (imported 2)'), await pnames());

// Bad files.
const bad = (name, text) => { const p = join(dl, name); writeFileSync(p, text); return p; };
await setFile(bad('bad.json', '{ not json'));
check('presets: a file that is not JSON is refused', (await pnotice()) === 'The file is not valid JSON.' && (await stored()).split(',').length === 6);
await setFile(bad('other.json', '{"format":"other","version":1,"presets":[]}'));
check('presets: a file of another format is refused', (await pnotice()) === 'The file is not a preset export of this page.');
await setFile(bad('v2.json', '{"format":"fable-guide-presets","version":2,"presets":[]}'));
check('presets: a file of an unknown version is refused', (await pnotice()) === 'The file has a version that this page does not know.');
await setFile(bad('big.json', ' '.repeat(1048577)));
check('presets: a file larger than 1 MB is refused', (await pnotice()) === 'The file is larger than 1 MB.');
const evil = '<img src=x onerror=console.log(2)>';
await setFile(bad('evil.json', JSON.stringify({ format: 'fable-guide-presets', version: 1, presets: [
  { name: evil, saved: 'x', lines: [{ src: 'x:0', pieces: [{ t: evil }] }] }, { name: 'Bad', lines: [] }] })));
check('presets: an imported HTML name shows as text, and a bad preset is skipped', (await pnotice()) === 'Imported 1 preset, skipped 1.' &&
  (await js(`document.querySelector('.presets img')`)) === null && (await pnames()).endsWith(evil), await pnotice());
await pbtn(6, 'p-load');
check('presets: a loaded HTML line shows as text', (await js(`document.querySelector('.comp-lines img')`)) === null && (await compText()) === evil);

// Reload keeps the presets.
await send('Page.reload'); await sleep(800);
check('presets: the presets survive a reload', (await js(`document.querySelectorAll('.preset-list li').length`)) === 7 && (await pnames()).startsWith('Session start,Later,'));

// A long paste is cut to the field limit, and a preset with it survives a reload (fix of the long-value loss).
await js(`(()=>{const f=document.querySelector('[data-tpl="context-1"] .field'); f.textContent=''; f.focus();})()`);
await send('Input.insertText', { text: 'z'.repeat(12000) });
await sleep(100);
const cut = await js(`(()=>{const f=document.querySelector('[data-tpl="context-1"] .field'); const s=getSelection();
  return [f.textContent.length, document.querySelector('[data-tpl="context-1"] .notice')?.textContent, s.anchorNode&&f.contains(s.anchorNode)&&s.isCollapsed];})()`);
check('long value: a paste of 12,000 characters is cut to 9,800, with a notice and the caret in the field',
  cut[0] === 9800 && cut[1] === 'This field holds at most 9,800 characters. The extra text was cut.' && cut[2] === true, JSON.stringify(cut).slice(0, 200));
check('long value: the state keeps the cut value', await js(`JSON.parse(localStorage.getItem('fable-guide:state:v1')).guide['context-1'].values[0].length`) === 9800);
await js(`document.querySelector('[data-tpl="context-1"] .act.add').click()`);
await js(`(()=>{const f=document.querySelector('.comp-lines').lastElementChild.querySelector('.field'); f.focus(); const s=getSelection(); s.selectAllChildren(f);})()`);
await send('Input.insertText', { text: 'w'.repeat(12000) });
await sleep(100);
check('long value: a composer field also cuts, with a notice in the composer', await js(`document.querySelector('.comp-lines').lastElementChild.querySelector('.field').textContent.length`) === 9800 &&
  await js(`document.querySelector('.composer .tools .notice').textContent`) === 'This field holds at most 9,800 characters. The extra text was cut.');
await js(`(()=>{const i=document.querySelector('.preset-save input'); i.value='Long'; document.querySelector('.preset-save button').click();})()`);
await send('Page.reload'); await sleep(800);
check('long value: the preset with the long value survives a reload', (await pnames()).split(',').includes('Long'), await pnames());

// The claude.ai viewer sets data-theme on the root element. The attribute wins over the system setting.
const bg = () => js(`getComputedStyle(document.body).backgroundColor`);
const LIGHT = 'rgb(251, 250, 247)', DARK = 'rgb(23, 22, 20)';
const scheme = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });
await scheme('dark');
check('theme: with no data-theme, a dark system gives the dark colors', (await bg()) === DARK, await bg());
await js(`document.documentElement.dataset.theme = 'light'`);
check('theme: data-theme="light" wins over a dark system', (await bg()) === LIGHT, await bg());
await scheme('light');
await js(`document.documentElement.dataset.theme = 'dark'`);
check('theme: data-theme="dark" wins over a light system', (await bg()) === DARK, await bg());
await js(`delete document.documentElement.dataset.theme`);
check('theme: with no data-theme, a light system gives the light colors', (await bg()) === LIGHT, await bg());
await send('Emulation.setEmulatedMedia', { features: [] });

// A fake viewer: window.claude.use as the runtime contract 0.2.100 gives it. sessionStorage 'fake-mode' selects
// the answer: 'null' (no downloads), or the error code of save, or nothing (save resolves "saved").
await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  window.__saves = [];
  const mode = () => sessionStorage.getItem('fake-mode');
  const downloads = Object.freeze({ save(req) { window.__saves.push(req);
    return mode() ? Promise.reject({ code: mode(), message: mode() }) : Promise.resolve({ status: 'saved' }); } });
  window.claude = { use: (name) => new Promise((r) => setTimeout(() => r(name === 'downloads' && mode() !== 'null' ? downloads : null), 50)) };
})();` });
const exportBtn = `[...document.querySelectorAll('.presets button')].find(b=>b.textContent==='Export')`;
const exportShown = () => js(`getComputedStyle(${exportBtn}).display !== 'none'`);
// Only export files count: Chrome can also write a temporary .crdownload file of its own to this folder.
const dlCount = () => readdirSync(dl).filter((f) => f.startsWith('fable-guide-presets')).length;
await send('Page.reload'); await sleep(800);
const before = dlCount(), names = await pnames();
await js(`${exportBtn}.click()`);
await sleep(300);
const saved = await js(`window.__saves.map(s => [s.filename, s.data])`);
const sent = saved.length === 1 ? JSON.parse(saved[0][1]) : null;
check('viewer: Export saves through the downloads capability, not a blob link', !!sent && /^fable-guide-presets-\d{4}-\d\d-\d\d\.json$/.test(saved[0][0]) &&
  sent.format === 'fable-guide-presets' && sent.presets.map((p) => p.name).join(',') === names && dlCount() === before, `saves ${saved.length}, export files ${before} -> ${dlCount()}`);
check('viewer: a save gives the notice "Exported"', (await pnotice()) === `Exported ${names.split(',').length} presets.`, await pnotice());
for (const [code, text, shown] of [['declined', 'Export cancelled.', true], ['rate_limited', 'Wait a moment, then try Export again.', true],
  ['unavailable', 'Export is not available here.', false]]) {
  await js(`sessionStorage.setItem('fake-mode', '${code}')`);
  await js(`${exportBtn}.click()`);
  await sleep(100);
  check(`viewer: the code ${code} gives "${text}"${shown ? '' : ' and hides Export'}`, (await pnotice()) === text && (await exportShown()) === shown,
    `${await pnotice()} | shown ${await exportShown()}`);
}
await js(`sessionStorage.setItem('fake-mode', 'null')`);
await send('Page.reload'); await sleep(800);
check('viewer: with no downloads capability, Export is hidden and Import stays', !(await exportShown()) &&
  (await js(`getComputedStyle([...document.querySelectorAll('.presets button')].find(b=>b.textContent==='Import')).display !== 'none'`)));

check('no script errors', errors.length === 0, errors.join(' | '));
await finish(fails ? 1 : 0);
