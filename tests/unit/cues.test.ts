import { describe, expect, it } from 'vitest';
import { CueBank, type Cue } from '../../src/manual/cues.ts';
import { Deck } from '../../src/manual/deck.ts';

/** An in-memory stand-in for localStorage. */
function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

const CUE: Cue = { mode: 'tunnel', variant: 4, palette: 2, mix: { hue: 0.25, trails: 0.5 } };

describe('cue bank', () => {
  it('saves a look into a slot and a new bank (a reload) reads it back', () => {
    const store = memory();
    const a = new CueBank(store);
    expect(a.get(2)).toBeNull();
    a.save(2, CUE);
    expect(a.get(2)).toEqual(CUE);
    expect(new CueBank(store).get(2)).toEqual(CUE);
  });

  it('a saved cue is a copy (later changes to the source do not leak in)', () => {
    const a = new CueBank(memory());
    const mix = { hue: 0.1 };
    a.save(0, { ...CUE, mix });
    mix.hue = 0.9;
    expect(a.get(0)!.mix.hue).toBe(0.1);
  });

  it('ignores bad saved data and out-of-range slots', () => {
    const store = memory();
    store.setItem('drop.cues.v1', JSON.stringify([{ mode: 'nope', variant: 0, palette: 0, mix: {} }, { ...CUE, mix: { hue: 2, bogus: 0.5, trails: 0.3 } }]));
    const a = new CueBank(store);
    expect(a.get(0)).toBeNull();
    expect(a.get(1)!.mix).toEqual({ trails: 0.3 });
    store.setItem('drop.cues.v1', 'not json');
    expect(new CueBank(store).get(1)).toBeNull();
    a.save(9, CUE);
    expect(a.slots).toHaveLength(9);
  });

  it('a custom cue keeps its shader id across a reload; a bad id is dropped', () => {
    const store = memory();
    const cue: Cue = { ...CUE, mode: 'custom', variant: 1, shader: 'b' };
    new CueBank(store).save(0, cue);
    expect(new CueBank(store).get(0)).toEqual(cue);
    store.setItem('drop.cues.v1', JSON.stringify([{ ...cue, shader: 7 }]));
    expect(new CueBank(store).get(0)!.shader).toBeUndefined();
  });

  it('links old custom cues to the shader at their position, once, and saves the link', () => {
    const store = memory();
    store.setItem('drop.cues.v1', JSON.stringify([{ ...CUE, mode: 'custom', variant: 1 }, CUE, { ...CUE, mode: 'custom', variant: 5 }]));
    new CueBank(store).linkShaders(['a', 'b']);
    const later = new CueBank(store);
    later.linkShaders(['b', 'c', 'd', 'e', 'f', 'g']); // 'a' was deleted, others added: the cue stays on 'b'
    expect(later.get(0)!.shader).toBe('b');
    expect(later.get(1)).toEqual(CUE); // built-in looks have no shader
    expect(later.get(2)!.shader).toBe(''); // it had no shader at first, and a later one does not take its place
  });

  it('Deck.set shows a recalled mode and variant, unless that look is gone', () => {
    const counts = { shapes: 9, tunnel: 9, camera: 9, custom: 0 };
    const d = new Deck((m) => counts[m]);
    expect(d.set('tunnel', 4)).toBe(true);
    expect([d.mode, d.variant]).toEqual(['tunnel', 4]);
    expect(d.set('custom', 0)).toBe(false); // no custom shaders now
    expect(d.mode).toBe('tunnel');
  });
});
