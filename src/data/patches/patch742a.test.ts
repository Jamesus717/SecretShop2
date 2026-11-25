import { describe, expect, it } from 'vitest';
import { cleanNote, heroLines, layerCounts, scoreLines, verdictFor } from './helpers.mjs';
import { getPatch } from './index';
import type { PatchLine } from './index';
import feed from './7.42a.feed.json';
import raw742a from './7.42a.json';
import { PATCH_BASE, PATCH_LATEST, PATCH_LATEST_PATH, PATCH_LATEST_SHORT_PATH, PATCH_PATH } from './meta';

type Note = { note: string; info?: string; hide_dot?: boolean };
const f = feed as unknown as {
  general_notes: { generic: Note[] }[];
  heroes: { hero_notes?: Note[]; talent_notes?: Note[]; abilities?: { ability_notes?: Note[] }[] }[];
  items: { ability_notes?: Note[] }[];
  neutral_items: { ability_notes?: Note[] }[];
  neutral_creeps: { neutral_creep_notes?: Note[] }[];
};

describe('7.42a bake is Valve verbatim', () => {
  // Expected texts straight from the saved feed, through the only normaliser the 7.42 bake uses.
  const expected: string[] = [];
  const add = (notes: Note[] = []) => {
    for (const n of notes) {
      const t = cleanNote(n.note);
      if (t) expected.push(t);
      if (n.info && t) expected.push(cleanNote(n.info));
    }
  };
  f.general_notes.forEach((g) => add(g.generic));
  f.heroes.forEach((h) => { add(h.hero_notes); add(h.talent_notes); (h.abilities ?? []).forEach((a) => add(a.ability_notes)); });
  f.items.forEach((i) => add(i.ability_notes));
  f.neutral_items.forEach((i) => add(i.ability_notes));
  f.neutral_creeps.forEach((c) => add(c.neutral_creep_notes));

  const d = raw742a as unknown as ReturnType<typeof getPatch> & object;
  const baked: string[] = [];
  const take = (ls: PatchLine[]) => ls.forEach((l) => { baked.push(l.text); if (l.info) baked.push(l.info); });
  const dd = d as unknown as { general: { lines: PatchLine[] }[]; heroes: Parameters<typeof heroLines>[0][]; items: { lines: PatchLine[] }[]; neutral_items: { sections: { lines: PatchLine[] }[]; items: { lines: PatchLine[] }[] }; neutral_creeps: { creeps: { lines: PatchLine[] }[] } };
  dd.general.forEach((g) => take(g.lines));
  dd.heroes.forEach((h) => take(heroLines(h) as PatchLine[]));
  dd.items.forEach((i) => take(i.lines));
  dd.neutral_items.sections.forEach((s) => take(s.lines));
  dd.neutral_items.items.forEach((i) => take(i.lines));
  dd.neutral_creeps.creeps.forEach((c) => take(c.lines));

  it('every baked line (and info) equals a Valve note, and none is missing', () => {
    expect(expected.length).toBeGreaterThan(50);
    expect([...baked].sort()).toEqual([...expected].sort());
  });

  it('merged patch carries each 7.42a line verbatim, tagged, after the 7.42 lines', () => {
    const p = getPatch('7.42')!;
    const tagged: string[] = [];
    const grab = (ls: PatchLine[]) => ls.forEach((l) => { if (l.layer === '7.42a') { tagged.push(l.text); if (l.info) tagged.push(l.info); } });
    p.general.forEach((g) => grab(g.lines));
    p.heroes.forEach((h) => grab(heroLines(h)));
    p.items.forEach((i) => grab(i.lines));
    p.neutral_items.sections.forEach((s) => grab(s.lines));
    p.neutral_items.items.forEach((i) => grab(i.lines));
    p.neutral_creeps.creeps.forEach((c) => grab(c.lines));
    expect([...tagged].sort()).toEqual([...expected].sort());
    for (const h of p.heroes) {
      for (const ls of [h.notes, h.talents, ...h.abilities.map((a) => a.lines)]) {
        const firstLayer = ls.findIndex((l) => l.layer);
        if (firstLayer >= 0) expect(ls.slice(firstLayer).every((l) => l.layer === '7.42a'), h.name).toBe(true);
      }
    }
  });
});

describe('7.42a layer', () => {
  const p = getPatch('7.42')!;

  it('is attached as a follow-up with its own date and data', () => {
    expect(p.version).toBe('7.42');
    expect(p.followUps).toHaveLength(1);
    expect(p.followUps[0].version).toBe('7.42a');
    expect(new Date(p.followUps[0].timestamp * 1000).toISOString().slice(0, 10)).toBe('2026-11-24');
    expect(p.followUps[0].data.heroes.every((h) => heroLines(h).every((l) => !l.layer))).toBe(true);
  });

  it('counts: 39 heroes, 3 items, 1 neutral item, 1 general note section', () => {
    const c = layerCounts(p.followUps[0].data);
    expect(c.heroes).toBe(39);
    expect(c.items).toBe(3);
    expect(c.neutralItems).toBe(1);
    expect(c.general).toBe(1);
    const merged = p.heroes.flatMap((h) => heroLines(h)).filter((l) => l.layer === '7.42a').length;
    const own = p.followUps[0].data.heroes.flatMap((h) => heroLines(h)).length;
    expect(merged).toBe(own);
  });

  it('hero summaries cover both layers', () => {
    const riki = p.heroes.find((h) => h.shortName === 'riki')!;
    const lines = heroLines(riki);
    expect(riki.summary.buff + riki.summary.nerf + riki.summary.rework + riki.summary.neutral).toBe(lines.filter((l) => !l.heading).length);
    expect(riki.summary.score).toBe(scoreLines(lines).net);
  });

  it('highlight verdicts equal the verdict recomputed over base + 7.42a', () => {
    for (const h of p.heroes) {
      expect(p.highlights.heroVerdicts[h.shortName].verdict, h.name).toBe(verdictFor(scoreLines(heroLines(h))));
    }
  });

  it('7.42a verdict changes that the combined data forces', () => {
    const v = p.highlights.heroVerdicts;
    expect(v.riki.verdict).toBe('nerfed');
    expect(v.huskar.verdict).toBe('buffed');
    expect(v.dazzle.verdict).toBe('nerfed');
    expect(v.medusa.verdict).toBe('buffed');
  });

  it('biggest movers label lines that came from 7.42a', () => {
    for (const m of [...p.highlights.topBuffs, ...p.highlights.topNerfs]) {
      if (m.layers) expect(m.layers).toHaveLength(m.lines.length);
    }
    expect(p.highlights.topNerfs.some((m) => m.layers?.includes('7.42a'))).toBe(true);
  });
});

describe('patch meta', () => {
  it('has one source of truth for versions and links', () => {
    expect(PATCH_BASE).toBe('7.42');
    expect(PATCH_LATEST).toBe('7.42a');
    expect(PATCH_PATH).toBe('/patch/7.42');
    expect(PATCH_LATEST_PATH).toBe('/patch/7.42?tab=742a');
    expect(PATCH_LATEST_SHORT_PATH).toBe('/patch/7.42a');
  });
});
