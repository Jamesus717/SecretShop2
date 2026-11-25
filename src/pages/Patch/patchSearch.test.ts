import { describe, expect, it } from 'vitest';
import { getPatch } from '../../data/patches';
import { filterLines, normQuery, splitMatches, tabCounts, viewHero } from './patchSearch';

const patch = getPatch('7.42')!;

describe('patch search', () => {
  it('finds Blink in items', () => {
    expect(tabCounts(patch, normQuery('Blink')).items).toBeGreaterThan(0);
  });
  it('finds Medusa in heroes', () => {
    const c = tabCounts(patch, normQuery(' Medusa '));
    expect(c.heroes).toBeGreaterThan(0);
    const m = patch.heroes.find((h) => h.name === 'Medusa')!;
    expect(viewHero(m, 'medusa')?.abilities.length).toBe(m.abilities.filter((a) => a.lines.length).length);
  });
  it('empty query keeps every hero', () => {
    expect(tabCounts(patch, '').heroes).toBe(patch.heroes.length);
  });
  it('keeps a heading only above a kept line', () => {
    const lines = [
      { text: 'Head', indent: 1, heading: true, kind: 'neutral', magnitude: 1 },
      { text: 'Foo up', indent: 1, kind: 'buff', magnitude: 1 },
      { text: 'Head2', indent: 1, heading: true, kind: 'neutral', magnitude: 1 },
      { text: 'Bar', indent: 1, kind: 'nerf', magnitude: 1 },
    ] as const;
    expect(filterLines([...lines], 'bar').map((l) => l.text)).toEqual(['Head2', 'Bar']);
  });
  it('splits matches', () => {
    expect(splitMatches('Blink Dagger', 'blink')).toEqual([{ text: 'Blink', hit: true }, { text: ' Dagger', hit: false }]);
  });
});

describe('patch search covers 7.42a', () => {
  it('finds a 7.42a-only line on the heroes tab and in the 7.42a tab', () => {
    const q = normQuery('Thunderhide Base Health');
    const c = tabCounts(patch, q);
    expect(c.heroes).toBeGreaterThan(0);
    expect(c['742a']).toBeGreaterThan(0);
    const bm = patch.heroes.find((h) => h.shortName === 'beastmaster')!;
    const v = viewHero(bm, q)!;
    expect(v.abilities.flatMap((a) => a.lines).some((l) => l.layer === '7.42a')).toBe(true);
  });
  it('7.42a tab has one entry per changed hero, item, section and creep; none for an unrelated query', () => {
    expect(tabCounts(patch, '')['742a']).toBe(39 + 3 + 1 + 1 + 1);
    expect(tabCounts(patch, 'zzzz')['742a']).toBe(0);
  });
});
