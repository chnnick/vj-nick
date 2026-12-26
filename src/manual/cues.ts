import { isParamId, type ParamId } from '../params.ts';
import { MODES, type Mode } from './deck.ts';

/** A saved look: the deck's mode and variant, the palette and every mix parameter (0..1 positions). */
export interface Cue {
  mode: Mode;
  variant: number;
  /** Custom looks only: the shader's id. Its position (`variant`) shifts when another shader is deleted. */
  shader?: string;
  palette: number;
  mix: Partial<Record<ParamId, number>>;
}

export const CUE_SLOTS = 9;
const STORAGE_KEY = 'drop.cues.v1';

/** The cue bank (manual mode): 9 slots, ` then 1-9 saves, Shift+1-9 recalls. Kept in localStorage. */
export class CueBank {
  readonly slots: (Cue | null)[] = new Array<Cue | null>(CUE_SLOTS).fill(null);

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = defaultStorage()) {
    try {
      this.load(this.storage?.getItem(STORAGE_KEY) ?? null);
    } catch {
      // storage blocked or bad data: cues last for this session only
    }
  }

  save(slot: number, cue: Cue) {
    if (slot < 0 || slot >= CUE_SLOTS) return;
    this.slots[slot] = { ...cue, mix: { ...cue.mix } };
    this.store();
  }

  /**
   * Cues saved before shader ids existed: take the id of the shader now at the saved position (`ids`, in list
   * order). Call at startup, before the list can change.
   */
  linkShaders(ids: readonly (string | undefined)[]) {
    let changed = false;
    for (const c of this.slots) {
      if (c?.mode !== 'custom' || c.shader !== undefined) continue;
      c.shader = ids[c.variant] ?? ''; // '' = already gone: a shader added later must not take its place
      changed = true;
    }
    if (changed) this.store();
  }

  private store() {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.slots));
    } catch {
      // ignore
    }
  }

  get(slot: number): Cue | null {
    return this.slots[slot] ?? null;
  }

  /** Saved cues (bad entries are dropped). */
  private load(json: string | null) {
    if (!json) return;
    const arr = JSON.parse(json) as unknown;
    if (!Array.isArray(arr)) return;
    arr.slice(0, CUE_SLOTS).forEach((c, i) => {
      const o = c as Partial<Cue> | null;
      if (!o || !MODES.includes(o.mode as Mode) || !Number.isInteger(o.variant) || !Number.isInteger(o.palette)) return;
      const mix: Partial<Record<ParamId, number>> = {};
      for (const [k, v] of Object.entries(o.mix ?? {})) if (isParamId(k) && typeof v === 'number' && v >= 0 && v <= 1) mix[k] = v;
      const cue: Cue = { mode: o.mode as Mode, variant: o.variant!, palette: o.palette!, mix };
      if (cue.mode === 'custom' && typeof o.shader === 'string') cue.shader = o.shader;
      this.slots[i] = cue;
    });
  }
}

function defaultStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
