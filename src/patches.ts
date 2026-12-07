import { PhaseStats } from './stats';

export type PatchId = 'SHIELD' | 'AURA' | 'DASH' | 'HAZARDS' | 'HOMING';

export interface Patch {
  id: PatchId;
  title: string;
  exploit: string; // what the "devs" claim they fixed
  change: string; // what actually changes in the fight
  active: boolean; // true: a skill the boss player triggers with [P]; false: always on
}

export const PATCHES: Record<PatchId, Patch> = {
  SHIELD: {
    id: 'SHIELD',
    title: 'Armor plating',
    exploit: 'Sniping from range',
    change: 'Shots that travel far deal 50% less damage. Get closer.',
    active: false,
  },
  AURA: {
    id: 'AURA',
    title: 'Thermal aura',
    exploit: 'Hugging the boss',
    change: 'Boss emits a thermal aura. Standing close hurts.',
    active: false,
  },
  DASH: {
    id: 'DASH',
    title: 'Gap closer',
    exploit: 'Kiting from long range',
    change: 'Boss now charges at you periodically.',
    active: true,
  },
  HAZARDS: {
    id: 'HAZARDS',
    title: 'Unstable floor',
    exploit: 'Standing still',
    change: 'Stationary players get a hazard dropped on them.',
    active: true,
  },
  HOMING: {
    id: 'HOMING',
    title: 'Homing orbs',
    exploit: 'Weaving around forever',
    change: 'Boss fires homing orbs that track you.',
    active: true,
  },
};

// Score every patch against where the fighters spent their time and pick the best one not already applied.
// Returns null once the boss owns every patch (there are more stages than patches).
export function choosePatch(s: PhaseStats, owned: PatchId[]): Patch | null {
  const dur = Math.max(s.duration, 1);
  const far = s.farTime / dur;
  const near = s.nearTime / dur;
  const still = s.stillTime / dur;
  const scores: Record<PatchId, number> = {
    DASH: far,
    SHIELD: (1 - near) * 0.8, // anything not point-blank counts as shooting from range
    AURA: near,
    HAZARDS: still * 2.5,
    HOMING: (1 - still) * 0.5, // always-moving players only lose to this when nothing else stands out
  };
  const ids = (Object.keys(scores) as PatchId[])
    .filter((id) => !owned.includes(id))
    .sort((a, b) => scores[b] - scores[a]);
  return ids.length ? PATCHES[ids[0]] : null;
}
