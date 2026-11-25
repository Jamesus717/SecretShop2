// Pure helpers shared by scripts/patch-fetch.mjs and the app/tests.
// Plain .mjs (typed by helpers.d.mts) so Node 22 can run the fetch script directly.

/**
 * Text format choice: note text is stored as PLAIN TEXT with `**bold**` markers.
 * Valve marks emphasis with <font color='#e03e2e'>...</font>; that becomes **...**.
 * All other HTML/BBCode is stripped. The UI splits on ** to render <strong>.
 */
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

// Valve's feed sometimes uses Cyrillic/Greek lookalikes ("Mana Сost" with U+0421) which break stat matching.
const LOOKALIKES = {
  'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'І': 'I', 'Ј': 'J', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Ѕ': 'S', 'Т': 'T', 'Х': 'X', 'У': 'Y',
  'а': 'a', 'с': 'c', 'е': 'e', 'і': 'i', 'ј': 'j', 'о': 'o', 'р': 'p', 'ѕ': 's', 'х': 'x', 'у': 'y',
  'Α': 'A', 'Β': 'B', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'H', 'Ι': 'I', 'Κ': 'K', 'Μ': 'M', 'Ν': 'N', 'Ο': 'O', 'Ρ': 'P', 'Τ': 'T', 'Υ': 'Y', 'Χ': 'X',
  'ο': 'o', 'ν': 'v',
};
export function normalizeLookalikes(str) {
  return String(str).replace(/[Ͱ-ϿЀ-ӿ]/g, (c) => LOOKALIKES[c] ?? c);
}

export function cleanNote(raw) {
  if (raw == null) return '';
  let s = normalizeLookalikes(raw);
  s = s.replace(/<br\s*\/?>/gi, ' ');
  s = s.replace(/<font[^>]*>/gi, '**').replace(/<\/font>/gi, '**');
  s = s.replace(/<\/?(b|strong)>/gi, '**');
  s = s.replace(/\[b\]|\[\/b\]/gi, '**');
  s = s.replace(/<[^>]*>/g, '');
  s = s.replace(/\[\/?[a-z]+(=[^\]]*)?\]/gi, '');
  s = s.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (m) => ENTITIES[m] ?? m);
  s = s.replace(/\*\*\s*\*\*/g, ''); // empty bold
  s = s.replace(/\*\*([^*]*?)\*\*\s*\*\*([^*]*?)\*\*/g, '**$1 $2**');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Split cleaned text on ** into alternating plain/bold segments. */
export function toSegments(text) {
  return text
    .split('**')
    .map((t, i) => ({ text: t, bold: i % 2 === 1 }))
    .filter((s) => s.text !== '');
}

// Stats where a LOWER number is better for the hero/item owner.
const LOWER_IS_BETTER =
  /\b(cooldown|mana cost|health cost|manacost|cast point|cast time|cast animation|backswing|attack point|base attack time|bat|delay|gold cost|recipe cost|total cost|cost|respawn|restock|channel time|charge time|penalty|self.?damage|damage taken|slow duration on self|turn time|stun duration on self|mana loss|spawn interval|vision cooldown|buyback)\b/i;

function nums(str) {
  // "56-76" is a range (56 and 76), not 56 and -76: a minus only counts as a sign after a non-digit
  return (str.match(/(?<!\d)-?\d+(?:\.\d+)?/g) || []).map(Number);
}
function mean(a) {
  return a.reduce((x, y) => x + y, 0) / a.length;
}

/**
 * Parse "X <increased|decreased|rescaled|changed|reduced> from A to B".
 * Returns { stat, direction: 'up'|'down'|null, from, to } or null.
 */
export function parseChange(text) {
  const t = text.replace(/\*\*/g, '');
  const m = t.match(/^(.*?)\b(increased|decreased|reduced|rescaled|changed|reworked|lowered|raised)\b\s+from\s+(.+?)\s+to\s+(.+?)(?:\s*[(,;]|\.\s|\.$|$)/i);
  if (!m) return null;
  const [, stat, verb, a, b] = m;
  const na = nums(a);
  const nb = nums(b);
  if (!na.length || !nb.length) return null;
  const from = mean(na);
  const to = mean(nb);
  let direction = null;
  const v = verb.toLowerCase();
  if (v === 'increased' || v === 'raised') direction = 'up';
  else if (v === 'decreased' || v === 'reduced' || v === 'lowered') direction = 'down';
  // rescaled / changed: direction from the numbers themselves
  if (direction === null || v === 'rescaled' || v === 'changed') {
    direction = to > from ? 'up' : to < from ? 'down' : null;
  }
  // only the clause right before the verb names the stat ("Added X. Damage" -> "Damage")
  const clause = stat.trim().split(/\.\s+/).pop();
  return { stat: clause, direction, from, to };
}

/** 1 (<=15%), 2 (<=40%), 3 (bigger) from the relative change of the means. */
export function magnitudeFor(from, to) {
  if (from === 0) return to === 0 ? 1 : 3;
  const r = Math.abs(to - from) / Math.abs(from);
  return r <= 0.15 ? 1 : r <= 0.4 ? 2 : 3;
}

/**
 * Stat polarity: does an increase of this stat help (buff) or hurt (nerf)?
 * Returns 'higherBetter' | 'lowerBetter'.
 */
export function statPolarity(stat) {
  // "Reduced Damage Taken" is a good stat: judge the rest, then flip it.
  const rest = stat.replace(/^\s*reduced\s+/i, '');
  if (rest !== stat) return statPolarity(rest) === 'lowerBetter' ? 'higherBetter' : 'lowerBetter';
  // "Increased Magic Damage" is just a stat called that; the leading word is not a direction.
  stat = stat.replace(/^\s*increased\s+/i, '');
  // Stats that END in reduction / resistance / block are good when higher ("Damage Taken Reduction"); "Block cooldown" is not.
  if (/\b(reduction|resistance|block|restoration)(\s+(bonus|amount|percentage))?\s*$/i.test(stat)) return 'higherBetter';
  if (/\bduration\b/i.test(stat) && /\b(self|your|own)\b/i.test(stat)) return 'lowerBetter';
  if (LOWER_IS_BETTER.test(stat)) return 'lowerBetter';
  return 'higherBetter';
}

/**
 * Classify one cleaned change line.
 * kind: buff | nerf | rework | neutral
 *   buff/nerf   numeric change with known polarity
 *   rework      behaviour change with no clean direction ("now", "no longer", "reworked")
 *   neutral     informational / no gameplay direction (headings, "Item Cycled Out", pools)
 * magnitude: 1-3.  `directional` is true when kind came from the stat parser
 * (false = a fallback guess that may deserve a manual look).
 */
export function classifyLine(text) {
  const plain = text.replace(/\*\*/g, '');
  if (/total cost unchanged|^tiers? changed/i.test(plain)) return { kind: 'neutral', magnitude: 1, directional: false };
  // "improved" / "worsened" already say good or bad ("Cast Point improved from 0.3s to 0.2s")
  const iw = plain.match(/\b(improved|worsened) from\s+(.+?)\s+to\s+(.+?)(?:\s*[(,;]|\.\s|\.$|$)/i);
  if (iw) {
    const a = nums(iw[2]).length ? mean(nums(iw[2])) : 0;
    const b = nums(iw[3]).length ? mean(nums(iw[3])) : 0;
    return { kind: iw[1].toLowerCase() === 'improved' ? 'buff' : 'nerf', magnitude: magnitudeFor(a, b), directional: true };
  }
  const ch = parseChange(plain);
  if (ch && ch.direction) {
    const pol = statPolarity(ch.stat);
    const up = ch.direction === 'up';
    const good = pol === 'higherBetter' ? up : !up;
    return { kind: good ? 'buff' : 'nerf', magnitude: magnitudeFor(ch.from, ch.to), directional: true };
  }
  // "X increased/decreased by N" (no from/to): direction only, magnitude from the size of N.
  const by = plain.match(/^(.*)\b(increased|decreased|reduced)\b by (\d+(?:\.\d+)?)(%?)/i);
  if (by) {
    const up = by[2].toLowerCase() === 'increased';
    const good = statPolarity(by[1]) === 'higherBetter' ? up : !up;
    const n = Number(by[3]);
    const mag = by[4] ? (n <= 10 ? 1 : n <= 25 ? 2 : 3) : n <= 5 ? 1 : n <= 20 ? 2 : 3;
    return { kind: good ? 'buff' : 'nerf', magnitude: mag, directional: true };
  }
  if (/\b(now|is) (fully |partially )?disabled by break|now has an internal \d+s? cooldown|\bno longer (grants|provides|gives|upgraded)\b/i.test(plain))
    return { kind: 'nerf', magnitude: 1, directional: false };
  // "Now can be used only once per ..." is a restriction even though it starts with "now can".
  if (/^now can be (used|cast|applied) only\b|\bonly once per\b/i.test(plain)) return { kind: 'nerf', magnitude: 1, directional: false };
  if (/^(no longer (costs|has a cooldown|requires|goes on cooldown|causes)\b|now (also )?(provides|grants|applies|heals|works|counts|can)\b|may now\b|now has \d+ (ability )?charges|now cannot be dispelled)/i.test(plain))
    return { kind: 'buff', magnitude: 1, directional: false };
  if (/^removed .* (ability|innate)/i.test(plain)) return { kind: 'rework', magnitude: 2, directional: false };
  if (/^(item cycled out|item removed|no longer in the game)/i.test(plain)) return { kind: 'neutral', magnitude: 1, directional: false };
  if (/\b(reworked|rework|replaced with|now works|now also|now has|now provides|no longer|now instead|changed to|new ability|new!?)\b/i.test(plain))
    return { kind: 'rework', magnitude: /reworked|replaced|new/i.test(plain) ? 2 : 1, directional: false };
  if (/\bnow\b/i.test(plain)) return { kind: 'rework', magnitude: 1, directional: false };
  return { kind: 'neutral', magnitude: 1, directional: false };
}

/** Per-entry tally of change lines (headings carry no change). `score` = sum of buff magnitudes minus nerf magnitudes. */
export function summarise(lines) {
  const s = { buff: 0, nerf: 0, rework: 0, neutral: 0, score: 0 };
  for (const l of lines) {
    if (l.heading) continue;
    s[l.kind]++;
    if (l.kind === 'buff') s.score += l.magnitude;
    if (l.kind === 'nerf') s.score -= l.magnitude;
  }
  return s;
}

/** Every change line of a hero: hero notes, talents, then all abilities. */
export function heroLines(h) {
  return [...h.notes, ...h.talents, ...h.abilities.flatMap((a) => a.lines)];
}

/** Magnitude-weighted score used for verdicts and the biggest buffs/nerfs lists. */
export function scoreLines(lines) {
  let buff = 0, nerf = 0, rework = 0;
  for (const l of lines) {
    if (l.heading) continue;
    if (l.kind === 'buff') buff += l.magnitude;
    else if (l.kind === 'nerf') nerf += l.magnitude;
    else if (l.kind === 'rework') rework++;
  }
  return { buff, nerf, rework, net: buff - nerf };
}

/** buffed | nerfed | reworked | mixed from a scoreLines() result. */
export function verdictFor({ buff, nerf, rework, net }) {
  if (buff >= 3 && nerf >= 3 && Math.min(buff, nerf) / Math.max(buff, nerf) >= 0.5) return 'mixed';
  if (net >= 2) return 'buffed';
  if (net <= -2) return 'nerfed';
  if (rework >= 3) return 'reworked';
  return 'mixed';
}

const tagAll = (lines, tag) => lines.map((l) => ({ ...l, layer: tag }));
const byKey = (list, key) => new Map(list.map((x) => [key(x), x]));

function mergeSections(base, layer, tag) {
  const out = base.map((s) => ({ ...s, lines: [...s.lines] }));
  const idx = byKey(out, (s) => s.title);
  for (const s of layer) {
    const hit = idx.get(s.title);
    if (hit) hit.lines.push(...tagAll(s.lines, tag));
    else {
      const n = { ...s, lines: tagAll(s.lines, tag) };
      out.push(n);
      idx.set(n.title, n);
    }
  }
  return out;
}

function mergeEntries(base, layer, tag, key) {
  const out = base.map((e) => ({ ...e, lines: [...e.lines] }));
  const idx = byKey(out, key);
  for (const e of layer) {
    const hit = idx.get(key(e));
    if (hit) hit.lines.push(...tagAll(e.lines, tag));
    else out.push({ ...e, lines: tagAll(e.lines, tag) });
  }
  for (const e of out) if (e.summary) e.summary = summarise(e.lines);
  return out;
}

/**
 * Lay a follow-up patch (7.42a) on its base (7.42). Pure: neither input is mutated.
 * Every follow-up line is appended AFTER the base lines of the same hero / ability / item / section,
 * copied verbatim and tagged `layer: tag`. Entries the base never touched (e.g. an ability that only
 * 7.42a changed) are added at the end. Summaries are recomputed over base + layer.
 */
export function mergeLayer(base, layer, tag) {
  const heroes = base.heroes.map((h) => ({ ...h, notes: [...h.notes], talents: [...h.talents], abilities: h.abilities.map((a) => ({ ...a, lines: [...a.lines] })) }));
  const hIdx = byKey(heroes, (h) => h.id);
  for (const lh of layer.heroes) {
    const hit = hIdx.get(lh.id);
    if (!hit) {
      heroes.push({ ...lh, notes: tagAll(lh.notes, tag), talents: tagAll(lh.talents, tag), abilities: lh.abilities.map((a) => ({ ...a, lines: tagAll(a.lines, tag) })) });
      continue;
    }
    hit.notes.push(...tagAll(lh.notes, tag));
    hit.talents.push(...tagAll(lh.talents, tag));
    const aIdx = byKey(hit.abilities, (a) => a.id);
    for (const la of lh.abilities) {
      const ab = aIdx.get(la.id);
      if (ab) ab.lines.push(...tagAll(la.lines, tag));
      else hit.abilities.push({ ...la, lines: tagAll(la.lines, tag) });
    }
  }
  for (const h of heroes) h.summary = summarise(heroLines(h));
  heroes.sort((a, b) => a.name.localeCompare(b.name));
  const id = (x) => x.id;
  return {
    ...base,
    general: mergeSections(base.general, layer.general, tag),
    heroes,
    items: mergeEntries(base.items, layer.items, tag, id),
    neutral_items: {
      sections: mergeSections(base.neutral_items.sections, layer.neutral_items.sections, tag),
      items: mergeEntries(base.neutral_items.items, layer.neutral_items.items, tag, id),
    },
    neutral_creeps: {
      sections: mergeSections(base.neutral_creeps.sections, layer.neutral_creeps.sections, tag),
      creeps: mergeEntries(base.neutral_creeps.creeps, layer.neutral_creeps.creeps, tag, (c) => c.shortName),
    },
  };
}

/** Entry and line counts of a follow-up patch's own data. */
export function layerCounts(layer) {
  const n = (ls) => ls.filter((l) => !l.heading).length;
  const sec = (ss) => ss.reduce((t, s) => t + n(s.lines), 0);
  const ent = (es) => es.reduce((t, e) => t + n(e.lines), 0);
  return {
    general: layer.general.length,
    heroes: layer.heroes.length,
    items: layer.items.length,
    neutralItems: layer.neutral_items.items.length + layer.neutral_items.sections.length,
    neutralCreeps: layer.neutral_creeps.creeps.length + layer.neutral_creeps.sections.length,
    lines:
      sec(layer.general) + layer.heroes.reduce((t, h) => t + n(heroLines(h)), 0) + ent(layer.items) +
      sec(layer.neutral_items.sections) + ent(layer.neutral_items.items) +
      sec(layer.neutral_creeps.sections) + ent(layer.neutral_creeps.creeps),
  };
}
