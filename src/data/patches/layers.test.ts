import { describe, expect, it } from 'vitest';
import { classifyLine, heroLines, layerCounts, mergeLayer, scoreLines, summarise, verdictFor } from './helpers.mjs';
import type { PatchData, PatchLine } from './index';

const L = (text: string, kind: PatchLine['kind'] = 'neutral', magnitude: 1 | 2 | 3 = 1): PatchLine => ({ text, indent: 1, kind, magnitude });
const empty = (): PatchData => ({
  version: 'x', name: 'x', timestamp: 1, general: [], heroes: [], items: [],
  neutral_items: { sections: [], items: [] }, neutral_creeps: { sections: [], creeps: [] },
});
const hero = (id: number, name: string, notes: PatchLine[] = [], abilities: { id: number; lines: PatchLine[] }[] = [], talents: PatchLine[] = []) => ({
  id, name, shortName: name.toLowerCase(), icon: 'i', attribute: null, notes, talents,
  abilities: abilities.map((a) => ({ id: a.id, name: `ab${a.id}`, shortName: `ab${a.id}`, icon: null, lines: a.lines })),
  summary: summarise([...notes, ...talents, ...abilities.flatMap((a) => a.lines)]),
}) as unknown as PatchData['heroes'][number];

describe('summarise / scoreLines / verdictFor', () => {
  const lines = [L('a', 'buff', 2), L('b', 'nerf', 1), L('c', 'rework'), L('d'), { ...L('h'), heading: true }];
  it('counts kinds, skips headings, scores magnitude', () => {
    expect(summarise(lines)).toEqual({ buff: 1, nerf: 1, rework: 1, neutral: 1, score: 1 });
    expect(scoreLines(lines)).toEqual({ buff: 2, nerf: 1, rework: 1, net: 1 });
  });
  it('verdict rules', () => {
    expect(verdictFor({ buff: 5, nerf: 0, rework: 0, net: 5 })).toBe('buffed');
    expect(verdictFor({ buff: 0, nerf: 4, rework: 0, net: -4 })).toBe('nerfed');
    expect(verdictFor({ buff: 4, nerf: 3, rework: 0, net: 1 })).toBe('mixed');
    expect(verdictFor({ buff: 0, nerf: 0, rework: 3, net: 0 })).toBe('reworked');
    expect(verdictFor({ buff: 1, nerf: 0, rework: 0, net: 1 })).toBe('mixed');
  });
});

describe('mergeLayer', () => {
  const base = empty();
  base.general = [{ title: 'G', lines: [L('base g')] }];
  base.heroes = [hero(1, 'Alpha', [L('a note')], [{ id: 10, lines: [L('Cooldown decreased from 10s to 9s', 'buff')] }]), hero(2, 'Beta')];
  base.items = [{ id: 5, name: 'Blink', shortName: 'blink', icon: 'i', lines: [L('base item', 'buff')], summary: summarise([L('base item', 'buff')]) }];
  const layer = empty();
  layer.general = [{ title: 'G', lines: [L('layer g')] }, { title: 'New', lines: [L('layer new')] }];
  layer.heroes = [
    hero(1, 'Alpha', [], [{ id: 10, lines: [L('Cooldown increased from 9s to 11s', 'nerf', 2)] }, { id: 11, lines: [L('Damage increased from 10 to 20', 'buff', 3)] }], [L('talent', 'buff', 1)]),
  ];
  layer.items = [{ id: 5, name: 'Blink', shortName: 'blink', icon: 'i', lines: [L('layer item', 'nerf', 1)], summary: summarise([L('layer item', 'nerf', 1)]) }];
  const before = JSON.stringify([base, layer]);
  const merged = mergeLayer(base, layer, '7.42a');

  it('does not mutate its inputs', () => {
    expect(JSON.stringify([base, layer])).toBe(before);
  });
  it('puts layer lines after base lines, tagged, text untouched', () => {
    const ab = merged.heroes.find((h) => h.id === 1)!.abilities.find((a) => a.id === 10)!;
    expect(ab.lines.map((l) => l.text)).toEqual(['Cooldown decreased from 10s to 9s', 'Cooldown increased from 9s to 11s']);
    expect(ab.lines.map((l) => (l as PatchLine).layer)).toEqual([undefined, '7.42a']);
  });
  it('appends an ability only the layer changed, and layer talents', () => {
    const a = merged.heroes.find((h) => h.id === 1)!;
    expect(a.abilities.map((x) => x.id)).toEqual([10, 11]);
    expect(a.talents.map((l) => (l as PatchLine).layer)).toEqual(['7.42a']);
  });
  it('recomputes the hero summary over both layers', () => {
    const a = merged.heroes.find((h) => h.id === 1)!;
    // base: buff 1 (+1), plus a neutral note. layer: nerf 2 (-2), buff 3 (+3), talent buff 1 (+1) => 3 buffs, 1 nerf, score 3
    expect(a.summary).toEqual({ buff: 3, nerf: 1, rework: 0, neutral: 1, score: 3 });
    expect(scoreLines(heroLines(a))).toEqual({ buff: 5, nerf: 2, rework: 0, net: 3 });
    expect(verdictFor(scoreLines(heroLines(a)))).toBe('buffed');
  });
  it('leaves untouched heroes alone and keeps sort order', () => {
    expect(merged.heroes.map((h) => h.name)).toEqual(['Alpha', 'Beta']);
    expect(merged.heroes.find((h) => h.id === 2)!.summary).toEqual(base.heroes[1].summary);
  });
  it('merges items and recomputes their summary; merges and adds sections', () => {
    expect(merged.items[0].lines.map((l) => l.text)).toEqual(['base item', 'layer item']);
    expect(merged.items[0].summary).toEqual({ buff: 1, nerf: 1, rework: 0, neutral: 0, score: 0 });
    expect(merged.general.map((g) => g.title)).toEqual(['G', 'New']);
    expect(merged.general[0].lines.map((l) => l.text)).toEqual(['base g', 'layer g']);
  });
  it('adds heroes and items the base never had', () => {
    const l2 = empty();
    l2.heroes = [hero(9, 'Zed', [L('x', 'buff', 1)])];
    l2.items = [{ id: 99, name: 'New', shortName: 'new', icon: 'i', lines: [L('y')], summary: summarise([L('y')]) }];
    const m = mergeLayer(base, l2, 'v');
    expect(m.heroes.map((h) => h.name)).toEqual(['Alpha', 'Beta', 'Zed']);
    expect((m.heroes[2].notes[0] as PatchLine).layer).toBe('v');
    expect(m.items.map((i) => i.id)).toEqual([5, 99]);
  });
});

describe('layerCounts', () => {
  it('counts entries and non-heading lines', () => {
    const d = empty();
    d.general = [{ title: 'G', lines: [L('a'), { ...L('h'), heading: true }] }];
    d.heroes = [hero(1, 'A', [L('n')], [{ id: 1, lines: [L('x'), L('y')] }], [L('t')])];
    d.items = [{ id: 1, name: 'I', shortName: 'i', icon: 'i', lines: [L('z')], summary: summarise([]) }];
    expect(layerCounts(d)).toEqual({ general: 1, heroes: 1, items: 1, neutralItems: 0, neutralCreeps: 0, lines: 6 });
  });
});

describe('classifyLine: restrictions that start with "now can"', () => {
  it('"only once per" is a nerf', () => {
    expect(classifyLine('Now can be used only once per Phantasm cast').kind).toBe('nerf');
    expect(classifyLine('Now can be used while moving').kind).toBe('buff');
  });
});
