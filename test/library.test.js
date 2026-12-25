import { describe, expect, test } from 'vitest';
import { library } from '../mobile/src/library.js';

// A pretend disk with the few calls of expo-file-system that library.js uses.
function disk() {
  const all = new Map(), at = (...p) => p.map(q => q.uri || q).join('/'), state = { breakNext: null, all };
  class Directory { constructor(...p) { this.uri = at(...p); } get exists() { return state.made; } create() { state.made = true; } list() { return [...all.keys()].filter(k => k.startsWith(this.uri + '/')).map(k => new File(k)); } }
  class File {
    constructor(...p) { this.uri = at(...p); } get name() { return this.uri.split('/').pop(); } get exists() { return all.has(this.uri); }
    create() { if (this.exists) throw new Error('already there'); all.set(this.uri, ''); } delete() { if (!all.delete(this.uri)) throw new Error('not there'); }
    async write(v, o) { if (state.breakNext && this.uri.includes(state.breakNext)) { all.set(this.uri, v.slice(0, 2)); throw new Error('disk full'); } await 0; all.set(this.uri, o?.encoding === 'base64' ? 'bytes:' + v : v); }
    async text() { if (!this.exists) throw new Error('not there'); return all.get(this.uri); }
    async move(to, o) { if (to.exists && !o?.overwrite) throw new Error('in the way'); all.set(to.uri, all.get(this.uri)); all.delete(this.uri); } async copy(to) { all.set(to.uri, all.get(this.uri)); }
  }
  return { state, lib: library({ Directory, File, Paths: { document: 'doc', cache: 'cache' } }) };
}
describe('the pictures on the device', () => {
  test('save, list newest first, read back, save again without leftovers', async () => {
    const { lib, state } = disk(), a = lib.newId(), b = lib.newId(); expect(a).not.toBe(b); expect(lib.list()).toEqual([]);
    await lib.save({ id: a, json: 'A1', thumb: 'x' }); await lib.save({ id: b, json: 'B1', thumb: 'y' }); expect(lib.list().map(p => p.id)).toEqual([b, a]); const was = lib.list()[1].thumb;
    await lib.save({ id: a, json: 'A2', thumb: 'z' }); expect(lib.list().map(p => p.id)).toEqual([a, b]); expect(lib.list()[0].thumb).not.toBe(was); expect(await lib.read(a)).toBe('A2'); expect(state.all.size).toBe(4);
  });
  test('a save that breaks halfway leaves the old picture whole, and the next one works', async () => { const { lib, state } = disk(), a = lib.newId(); await lib.save({ id: a, json: 'GOOD', thumb: 'x' }); state.breakNext = '.json.new'; await expect(lib.save({ id: a, json: 'BROKEN', thumb: 'y' })).rejects.toThrow(); expect(await lib.read(a)).toBe('GOOD'); expect(lib.list().length).toBe(1); state.breakNext = null; await lib.save({ id: a, json: 'NEW', thumb: 'y' }); expect(await lib.read(a)).toBe('NEW'); });
  test('many saves at once end with the last one', async () => { const { lib, state } = disk(), a = lib.newId(); await Promise.all(Array.from({ length: 20 }, (_, i) => lib.save({ id: a, json: 'v' + i, thumb: 't' + i }))); expect(await lib.read(a)).toBe('v19'); expect(state.all.size).toBe(2); });
  test('copy and delete', async () => { const { lib, state } = disk(), a = lib.newId(); await lib.save({ id: a, json: 'A', thumb: 'x' }); const c = await lib.copy(a); expect(lib.list().length).toBe(2); lib.remove(a); expect(lib.list().map(p => p.id)).toEqual([c]); expect(await lib.read(c)).toBe('A'); lib.remove(c); expect(state.all.size).toBe(0); });
  test('names cannot leave the folder', async () => { const { lib } = disk(); await expect(lib.save({ id: '../x', json: '', thumb: '' })).rejects.toThrow(); expect(await lib.lend('../../a b.png', 'q')).toBe('cache/.._.._a_b.png'); });
  test('only the first save of a picture is a new one', async () => { const { lib } = disk(), a = lib.newId(); expect(await lib.save({ id: a, json: '1', thumb: 'x' })).toBe(true); expect(await lib.save({ id: a, json: '2', thumb: 'y' })).toBe(false); });
  test('notes are kept apart from the pictures', async () => { const { lib } = disk(); expect(await lib.notes.read()).toBe(null); await lib.notes.write({ months: { '2026-12': 3 } }); expect(await lib.notes.read()).toEqual({ months: { '2026-12': 3 } }); expect(lib.list()).toEqual([]); await expect(lib.save({ id: 'about-saves', json: '', thumb: '' })).rejects.toThrow(); });
});
