// Tests of the state functions of fable-unknowns-prompt-guide.html.
// The test loads the script block between /* state:begin */ and /* state:end */ in a Node vm context.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const page = readFileSync(new URL('../fable-unknowns-prompt-guide.html', import.meta.url), 'utf8');
const match = page.match(/\/\* state:begin \*\/([\s\S]*?)\/\* state:end \*\//);
assert.ok(match, 'the page has a state block');
const context = vm.createContext({});
vm.runInContext(match[1], context);
const S = context.FableState;

// vm objects come from another realm, so deepStrictEqual compares them through JSON.
const plain = (x) => JSON.parse(JSON.stringify(x));
const eq = (actual, expected, msg) => assert.deepStrictEqual(plain(actual), expected, msg);

// Two lines, three fields. Field 0 and 1 are on line 0, field 2 is on line 1.
const tokens = [
  { t: 'Context: ' }, { f: 'role' }, { t: ' and ' }, { f: 'exp' }, { t: '.\nI need ' }, { f: 'task' }, { t: '.\n' },
];
const templates = () => ({ a: S.parseTemplate(tokens), b: S.parseTemplate([{ t: 'One.\nTwo.\nThree.' }]) });

test('parseTemplate splits lines at line breaks and numbers the fields in the block', () => {
  const t = S.parseTemplate(tokens);
  eq(t.hints, ['role', 'exp', 'task']);
  eq(t.lines, [
    [{ t: 'Context: ' }, { f: 'role', i: 0 }, { t: ' and ' }, { f: 'exp', i: 1 }, { t: '.' }],
    [{ t: 'I need ' }, { f: 'task', i: 2 }, { t: '.' }],
  ]);
});

test('parseTemplate keeps a line that starts with a field', () => {
  const t = S.parseTemplate([{ f: 'path' }, { t: ' does it.\nRebuild it.' }]);
  eq(t.lines, [[{ f: 'path', i: 0 }, { t: ' does it.' }], [{ t: 'Rebuild it.' }]]);
});

test('initialState gives each block its original order and empty values', () => {
  eq(S.initialState(templates()), {
    v: 1,
    guide: { a: { order: [0, 1], values: ['', '', ''] }, b: { order: [0, 1, 2], values: [] } },
    composer: [],
  });
});

test('guideLines writes the values into the fields, in the current order', () => {
  const tp = templates();
  let s = S.setValue(S.initialState(tp), 'a', 2, 'ship it');
  s = S.moveLine(s, 'a', 1, 0);
  eq(S.guideLines(tp, s, 'a'), [
    [{ t: 'I need ' }, { f: 'task', v: 'ship it' }, { t: '.' }],
    [{ t: 'Context: ' }, { f: 'role', v: '' }, { t: ' and ' }, { f: 'exp', v: '' }, { t: '.' }],
  ]);
});

test('moveLine moves a line to a new position and does not change the old state', () => {
  const tp = templates();
  const s0 = S.initialState(tp);
  const s1 = S.moveLine(s0, 'b', 0, 2);
  eq(s1.guide.b.order, [1, 2, 0]);
  eq(S.moveLine(s1, 'b', 2, 1).guide.b.order, [1, 0, 2]);
  eq(s0.guide.b.order, [0, 1, 2]);
});

test('moveLine gives the same state for a position out of range or an unknown block', () => {
  const s0 = S.initialState(templates());
  assert.equal(S.moveLine(s0, 'b', 0, 3), s0);
  assert.equal(S.moveLine(s0, 'b', -1, 0), s0);
  assert.equal(S.moveLine(s0, 'b', 1, 1), s0);
  assert.equal(S.moveLine(s0, 'zz', 0, 1), s0);
});

test('a value stays with its field after a move', () => {
  const tp = templates();
  let s = S.setValue(S.initialState(tp), 'a', 0, 'dev');
  s = S.moveLine(s, 'a', 0, 1);
  eq(s.guide.a.values, ['dev', '', '']);
  assert.equal(S.promptText(S.guideLines(tp, s, 'a')).text, 'I need <task>.\nContext: dev and <exp>.');
});

test('setValue sets one value and does not change the old state', () => {
  const s0 = S.initialState(templates());
  const s1 = S.setValue(s0, 'a', 1, 'ten years');
  eq(s1.guide.a.values, ['', 'ten years', '']);
  eq(s0.guide.a.values, ['', '', '']);
});

test('setValue gives the same state for a bad field number or a value that is not text', () => {
  const s0 = S.initialState(templates());
  assert.equal(S.setValue(s0, 'a', 3, 'x'), s0);
  assert.equal(S.setValue(s0, 'zz', 0, 'x'), s0);
  assert.equal(S.setValue(s0, 'a', 0, 5), s0);
});

test('resetGuide resets the order and the values of each block, and keeps the composer', () => {
  const tp = templates();
  let s = S.setValue(S.initialState(tp), 'a', 0, 'dev');
  s = S.moveLine(s, 'b', 0, 2);
  s = { ...plain(s), composer: [{ src: 'b:0', pieces: [{ t: 'One.' }] }] };
  const r = S.resetGuide(s, tp);
  eq(r.guide, plain(S.initialState(tp).guide));
  eq(r.composer, [{ src: 'b:0', pieces: [{ t: 'One.' }] }]);
});

test('promptText joins lines with a line break, writes <hint> for a blank and counts the blanks', () => {
  const r = S.promptText([
    [{ t: 'A ' }, { f: 'x', v: 'one' }, { t: '.' }],
    [{ f: 'y', v: '' }, { t: ' and ' }, { f: 'z', v: '' }, { t: '.' }],
  ]);
  eq(r, { text: 'A one.\n<y> and <z>.', blanks: 2 });
  eq(S.promptText([]), { text: '', blanks: 0 });
});

test('migrate gives the initial state for no saved state, a wrong version or a value that is not an object', () => {
  const tp = templates();
  const init = plain(S.initialState(tp));
  const good = { a: { order: [1, 0], values: ['r', 'e', 't'] } };
  for (const saved of [null, undefined, 'x', 7, [], { v: 2, guide: good }, { guide: good }, { v: 1, guide: [] }]) {
    eq(S.migrate(saved, tp), init, JSON.stringify(saved));
  }
});

test('migrate keeps a valid saved order and valid values, and ignores an unknown block', () => {
  const tp = templates();
  const saved = { v: 1, guide: { a: { order: [1, 0], values: ['r', 'e', 't'] }, zz: { order: [0] } }, composer: [] };
  const m = S.migrate(saved, tp);
  eq(m.guide.a, { order: [1, 0], values: ['r', 'e', 't'] });
  eq(m.guide.b, { order: [0, 1, 2], values: [] });
  assert.equal('zz' in m.guide, false);
});

test('migrate gives a stale order the original order, and keeps the values if the field count is the same', () => {
  const tp = templates();
  for (const order of [[0], [0, 0], [0, 2], [1, 0, 2], 'x', [0.5, 1]]) {
    const m = S.migrate({ v: 1, guide: { a: { order, values: ['r', '', ''] } } }, tp);
    eq(m.guide.a, { order: [0, 1], values: ['r', '', ''] }, JSON.stringify(order));
  }
});

test('migrate empties the values if the field count changed or a value is not text', () => {
  const tp = templates();
  for (const values of [['r', ''], ['r', '', '', ''], ['r', 5, ''], 'x']) {
    const m = S.migrate({ v: 1, guide: { a: { order: [1, 0], values } } }, tp);
    eq(m.guide.a, { order: [1, 0], values: ['', '', ''] }, JSON.stringify(values));
  }
});

// Commit 3: the composer.
const withComposer = (tp) => {
  let s = S.setValue(S.initialState(tp), 'a', 2, 'ship it');
  s = S.copyToComposer(s, tp, 'a', 1);
  return S.copyToComposer(s, tp, 'b', 0);
};

test('copyToComposer copies a line with its values and its source, at the end or at a position', () => {
  const tp = templates();
  const s0 = S.setValue(S.initialState(tp), 'a', 2, 'ship it');
  const s1 = S.copyToComposer(s0, tp, 'a', 1);
  eq(s1.composer, [{ src: 'a:1', pieces: [{ t: 'I need ' }, { f: 'task', v: 'ship it' }, { t: '.' }] }]);
  eq(s0.composer, []);
  const s2 = S.copyToComposer(S.moveLine(s1, 'b', 0, 2), tp, 'b', 2, 0);
  eq(s2.composer.map((c) => c.src), ['b:0', 'a:1']);
  eq(s2.guide, plain(S.moveLine(s1, 'b', 0, 2).guide));
});

test('copyToComposer makes a copy: a later guide value does not change the composer line', () => {
  const tp = templates();
  let s = S.copyToComposer(S.initialState(tp), tp, 'a', 1);
  s = S.setValue(s, 'a', 2, 'later');
  eq(s.composer[0].pieces[1], { f: 'task', v: '' });
});

test('copyToComposer allows the same line twice', () => {
  const tp = templates();
  const s = S.copyToComposer(S.copyToComposer(S.initialState(tp), tp, 'b', 0), tp, 'b', 0);
  eq(s.composer.map((c) => c.src), ['b:0', 'b:0']);
});

test('copyToComposer gives the same state for a bad block, position or target, or a full composer', () => {
  const tp = templates();
  const s0 = withComposer(tp);
  assert.equal(S.copyToComposer(s0, tp, 'zz', 0), s0);
  assert.equal(S.copyToComposer(s0, tp, 'b', 3), s0);
  assert.equal(S.copyToComposer(s0, tp, 'b', 0, 3), s0);
  assert.equal(S.copyToComposer(s0, tp, 'b', 0, -1), s0);
  let full = S.initialState(tp);
  for (let i = 0; i < S.MAX_LINES; i++) full = S.copyToComposer(full, tp, 'b', 0);
  assert.equal(full.composer.length, S.MAX_LINES);
  assert.equal(S.copyToComposer(full, tp, 'b', 0), full);
});

test('moveComposerLine moves a line and does not change the old state', () => {
  const tp = templates();
  const s0 = withComposer(tp);
  const s1 = S.moveComposerLine(s0, 0, 1);
  eq(s1.composer.map((c) => c.src), ['b:0', 'a:1']);
  eq(s0.composer.map((c) => c.src), ['a:1', 'b:0']);
  assert.equal(S.moveComposerLine(s0, 0, 2), s0);
  assert.equal(S.moveComposerLine(s0, 1, 1), s0);
});

test('setComposerValue sets the value of one field of one composer line only', () => {
  const tp = templates();
  const s0 = withComposer(tp);
  const s1 = S.setComposerValue(s0, 0, 1, 'test it');
  eq(s1.composer[0].pieces[1], { f: 'task', v: 'test it' });
  eq(s0.composer[0].pieces[1], { f: 'task', v: 'ship it' });
  eq(s1.guide.a.values, ['', '', 'ship it']);
  assert.equal(S.setComposerValue(s0, 0, 0, 'x'), s0, 'a text piece');
  assert.equal(S.setComposerValue(s0, 2, 1, 'x'), s0);
  assert.equal(S.setComposerValue(s0, 0, 1, 5), s0);
});

test('editComposerLine makes the line plain text with no fields', () => {
  const tp = templates();
  const s0 = withComposer(tp);
  const s1 = S.editComposerLine(s0, 0, 'I need a fix.');
  eq(s1.composer[0], { src: 'a:1', pieces: [{ t: 'I need a fix.' }] });
  eq(s0.composer[0].pieces.length, 3);
});

test('editComposerLine gives the same state for empty text, too much text, or a bad line', () => {
  const s0 = withComposer(templates());
  for (const text of ['', '   ', 5, 'x'.repeat(S.MAX_CHARS + 1)]) assert.equal(S.editComposerLine(s0, 0, text), s0, String(text).slice(0, 9));
  assert.equal(S.editComposerLine(s0, 2, 'x'), s0);
});

test('removeComposerLine removes one line and clearComposer removes all lines, and neither changes the guide', () => {
  const tp = templates();
  const s0 = withComposer(tp);
  const r = S.removeComposerLine(s0, 0);
  eq(r.composer.map((c) => c.src), ['b:0']);
  eq(r.guide, plain(s0.guide));
  assert.equal(S.removeComposerLine(s0, 2), s0);
  const c = S.clearComposer(s0);
  eq(c.composer, []);
  eq(c.guide, plain(s0.guide));
  eq(s0.composer.length, 2);
});

test('the composer text joins its lines and counts its blanks', () => {
  const tp = templates();
  const s = withComposer(tp);
  eq(S.promptText(s.composer.map((c) => c.pieces)), { text: 'I need ship it.\nOne.', blanks: 0 });
});

test('migrate keeps a valid composer and skips each malformed line', () => {
  const tp = templates();
  const good = { src: 'a:1', pieces: [{ t: 'I need ' }, { f: 'task', v: 'x' }, { t: '.' }] };
  const bad = [null, 'x', { pieces: [{ t: 'a' }] }, { src: 'a:1' }, { src: 'a:1', pieces: [] },
    { src: 'a:1', pieces: [{ t: 5 }] }, { src: 'a:1', pieces: [{ f: 'x' }] }, { src: 'a:1', pieces: [{ t: 'x'.repeat(S.MAX_CHARS + 1) }] }];
  const m = S.migrate({ v: 1, guide: {}, composer: [good, ...bad, { ...good, extra: 1 }] }, tp);
  eq(m.composer, [good, good]);
  eq(S.migrate({ v: 1, guide: {}, composer: 'x' }, tp).composer, []);
});

test('migrate keeps at most MAX_LINES composer lines', () => {
  const line = { src: 'b:0', pieces: [{ t: 'One.' }] };
  const m = S.migrate({ v: 1, guide: {}, composer: Array(S.MAX_LINES + 5).fill(line) }, templates());
  assert.equal(m.composer.length, S.MAX_LINES);
});
