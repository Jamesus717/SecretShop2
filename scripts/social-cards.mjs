// Social-media cards for Dota 2 patch 7.42 (SecretLeague).
// Usage (PowerShell): node scripts/social-cards.mjs [--only 01,04] [--out <dir>]
// Env: EDGE_PATH (Edge/Chrome binary).
// Renders HTML templates with puppeteer-core + Edge. Every card is written at 1080x1350 (portrait: Instagram,
// TikTok, Facebook) and 1600x900 (X). Data comes from src/data/patches/7.42*.json; images are the Valve CDN icons
// already in that JSON (initials fallback, like the site). Tokens mirror src/styles/tokens.css. PNGs are not committed.
import puppeteer from 'puppeteer-core';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (f) => JSON.parse(readFileSync(path.join(ROOT, 'src/data/patches', f), 'utf8'));
const patch = readJson('7.42.json');
const hl = readJson('7.42.highlights.json');
const tldr = readJson('7.42.tldr.json');
const LOGO = 'data:image/png;base64,' + readFileSync(path.join(ROOT, 'public/assets/logo.png')).toString('base64');

const args = process.argv.slice(2);
const argVal = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const OUT = argVal('--out') || 'C:/Users/james/Pictures/SecretShop/patch-7.42';
const ONLY = (argVal('--only') || '').split(',').filter(Boolean);
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const URL_TEXT = 'secretshopdota.co.uk/patch/7.42';
const SIZES = [{ w: 1080, h: 1350, wide: false, tag: '1080x1350' }, { w: 1600, h: 900, wide: true, tag: '1600x900' }];

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const initials = (name) => {
  const w = String(name).replace(/[^A-Za-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] ?? '?').slice(0, 2)).toUpperCase();
};
// Image with an initials sibling; the page script swaps to the initials if the CDN image fails.
const img = (src, name, cls = '') =>
  `<span class="ic ${cls}"><span class="ini">${esc(initials(name))}</span>${src ? `<img src="${esc(src)}" alt="" data-name="${esc(name)}">` : ''}</span>`;
const heroByShort = new Map(patch.heroes.map((h) => [h.shortName, h]));
const itemByName = new Map(patch.items.map((i) => [i.name, i]));
const heroesWith = (verdict) =>
  Object.entries(hl.heroVerdicts)
    .filter(([, v]) => v.verdict === verdict)
    .map(([k, v]) => ({ ...v, key: k, hero: heroByShort.get(k) }))
    .sort((a, b) => a.hero.name.localeCompare(b.hero.name));

// ---------- card bodies ----------
function heroGrid(verdict, cls) {
  const list = heroesWith(verdict);
  return (S) => {
    const cols = S.wide ? 9 : 6, rows = S.wide ? 4 : 6;
    const spare = cols * rows - list.length; // empty cells become one count tile so the last row is never ragged
    const tiles = list.map((v) => `<div class="tile ${cls}">${img(v.hero.icon, v.hero.name, 'hi')}<div class="tname">${esc(v.hero.name)}</div></div>`);
    if (spare >= 2) tiles.push(`<div class="tile count ${cls}" style="grid-column: span ${spare}"><b>${list.length}</b><span>heroes ${verdict}</span></div>`);
    else if (spare === 1) tiles.push(`<div class="tile count ${cls}"><b>${list.length}</b></div>`);
    return `<div class="herogrid" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr))">${tiles.join('')}</div>`;
  };
}

// Rows of icon + name + one Valve line. Portrait: one column. Wide: two columns.
function listRows(rows, cls) {
  return (S) => {
    const n = rows.length;
    const cols = S.wide ? 2 : 1;
    const body = (r, i) =>
      `<div class="row ${cls}"><div class="thumb">${img(r.icon, r.name, 'ri')}<span class="rank">${i + 1}</span><span class="tn">${esc(r.name)}</span></div><div class="rline">${esc(r.line)}</div></div>`;
    return `<div class="rows ${cls}" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${Math.ceil(n / cols)},minmax(0,1fr));grid-auto-flow:${S.wide ? 'column' : 'row'}">${rows.map(body).join('')}</div>`;
  };
}

// Hand-picked: the single most impactful Valve line per entry (index into that entry's lines in highlights.json).
const TOP_PICK = {
  broodmother: 1, ringmaster: 1, medusa: 1, beastmaster: 0, drow_ranger: 1, tiny: 0, smoke_of_deceit: 1, harpoon: 0, rattletrap: 0, night_stalker: 0,
  death_prophet: 1, dragon_knight: 0, obsidian_destroyer: 1, bounty_hunter: 0, heavens_halberd: 0, brewmaster: 0, enigma: 0, skywrath_mage: 1, dawnbreaker: 1, nyx_assassin: 0,
};
const topRows = (arr) => arr.map((b) => ({ icon: b.icon, name: b.name, line: b.lines[TOP_PICK[b.ref] ?? 0] }));

// Hand-picked line that defines each rework. Valve's wording, trimmed to the clause that matters; numbers untouched.
const REWORK_LINE = {
  antimage: 'Talent swap: +10% Mana Break Mana Burned As Damage replaces +200 Mana Void Radius',
  chaos_knight: 'Fundamental Forging removed. New innate: Ahead, Armageddon',
  chen: 'Holy Persuasion: Chen may now target himself to teleport all his controlled creeps to himself',
  elder_titan: 'Momentum: Now fully disabled by Break',
  juggernaut: 'Removed Swiftslash ability',
  luna: 'Moon Glaives: Bounces are now full attacks with reduced damage',
  lycan: 'Apex Predator innate removed. New innate: Pack Hunter',
  naga_siren: 'Talent swap: -6s Mirror Image Cooldown replaces +1 Mirror Image Illusion',
  slardar: 'Talent swap: -1.5s Slithereen Crush Cooldown replaces +250 Health',
  venomancer: 'Plague Ward: Now wards automatically attack the nearest hero in range when spawned',
};

function crazyCard(items, part, total) {
  return (S) => {
    const cols = S.wide ? 2 : 1;
    return `<div class="rows crazy" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${Math.ceil(items.length / cols)},minmax(0,1fr))">${items
      .map(
        (c) => `<div class="row crazyrow">${c.icon ? img(c.icon, c.name, 'ci') : `<span class="ic ci gen"><span class="ini">${/Map|Creeps|Terrain/.test(c.ref) ? 'MAP' : 'RULES'}</span></span>`}<div class="rbody"><div class="rname">${esc(c.name)}</div><div class="blurb">${esc(c.blurb)}</div></div></div>`,
      )
      .join('')}</div>`;
  };
}

function tldrCard() {
  return (S) => {
    const cards = tldr.cards;
    const cols = S.wide ? 3 : 1;
    return `<div class="rows tldr" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${Math.ceil(cards.length / cols)},minmax(0,1fr))">${cards
      .map(
        (c, i) => `<div class="row tl"><span class="rank">${i + 1}</span><div class="rbody"><div class="rname">${esc(c.title)}</div><div class="blurb">${esc(c.bullets[0].text)}</div></div></div>`,
      )
      .join('')}</div>`;
  };
}

// One-line "what it does", written from Valve's item text (numbers copied exactly).
const NEW_ITEMS = [
  ['Bloodslinger', 'Sling Grenade: Enemies in the area take 50 impact damage and are slowed by 30%.'],
  ['Caduceus', 'Empower Spell: Next Unit Target spell deals 175 bonus damage and slows 40% on an enemy, or heals an ally for 200.'],
  ["Ristul's Devotion", "Ristul's Aura: Nearby allies get 20% lifesteal, 18% spell lifesteal, 18% bonus damage and 2 armor."],
  ['Sabatons of Mordiggian', "Mordiggian's Oath: Toggle to drain 45 health per second for +40 damage, +30 Strength and +5 armor."],
  ['Skypiercer', 'Disarm: Prevents a target from attacking for 3s, with 125% cooldown acceleration near enemy heroes.'],
  ['Starforge', 'Celestial Flare: After your disables end, enemies burn for 60 damage a second and move 15% slower for 3s.'],
  ['Greater Horn of Battle', 'Grand Call to Arms: Global cast, no cooldown. Summons mega creeps with a siege unit and flagbearer on every lane.'],
];
function newItems() {
  const rows = NEW_ITEMS.map(([n, blurb]) => {
    const it = itemByName.get(n);
    const total = it.lines.map((l) => l.text.match(/Total cost: (\d+g)/)).find(Boolean);
    return { it, cost: total ? total[1] : 'Tormentor drop', blurb };
  });
  return (S) => {
    const cols = S.wide ? 4 : 1;
    const cells = rows.map(
      (r) => `<div class="row item">${img(r.it.icon, r.it.name, 'ii')}<div class="rbody"><div class="rname">${esc(r.it.name)} <span class="cost">${esc(r.cost)}</span></div><div class="blurb">${esc(r.blurb)}</div></div></div>`,
    );
    const rowsN = S.wide ? 2 : 7;
    if (S.wide) cells.push(`<div class="row count"><b>7</b><span>new items in 7.42</span></div>`);
    return `<div class="rows items" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${rowsN},minmax(0,1fr))">${cells.join('')}</div>`;
  };
}

function removedItems() {
  const gone = patch.items.filter((i) => i.lines.some((l) => /Item removed from the game/.test(l.text)));
  return (S) =>
    `<div class="rows gone" style="grid-template-columns:repeat(${S.wide ? gone.length : 1},minmax(0,1fr));grid-template-rows:repeat(${S.wide ? 1 : gone.length},minmax(0,1fr))">${gone
      .map(
        (i) => `<div class="row goner">${img(i.icon, i.name, 'gi')}<div class="rbody"><div class="rname">${esc(i.name)}</div><div class="blurb">${esc(i.lines.find((l) => /removed/.test(l.text)).text)}</div></div></div>`,
      )
      .join('')}</div>`;
}

function neutralTimings() {
  const g = patch.neutral_items.sections.find((s) => s.title === 'Global Changes').lines;
  const times = g.filter((l) => /^(Tier \d|Infinite Madstone) - \d+:\d+$/.test(l.text)).map((l) => l.text.split(' - '));
  const find = (re) => g.find((l) => re.test(l.text));
  const head = find(/^Number of item tiers/).text;
  const extra = [find(/^Madstone cost for Tier 4/), find(/^Madstone cost increment/)];
  return (S) => {
    const cols = S.wide ? 5 : 1;
    const t = times
      .map(
        ([n, tm]) => `<div class="row ntime ${n.startsWith('Inf') ? 'mad' : ''}"><div class="clock">${esc(tm)}</div><div class="rname">${esc(n)}</div></div>`,
      )
      .join('');
    const ex = extra.map((l) => `<div class="note ${l.kind}"><span class="mk">${l.kind === 'buff' ? '▲' : '▼'}</span>${esc(l.text)}</div>`).join('');
    return `<div class="stack"><div class="lead">${esc(head)}</div><div class="rows times" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${S.wide ? 1 : 5},minmax(0,1fr))">${t}</div><div class="notes">${ex}</div></div>`;
  };
}

function tormentorRoshan() {
  const L = patch.general.find((g) => g.title === 'Map Objectives').lines.map((l) => l.text);
  const pick = (re) => L.find((x) => re.test(x));
  const T = [
    ['nerf', pick(/^Initial spawn time/)],
    ['buff', pick(/^Unyielding Shield/)],
    ['nerf', pick(/^Reflect:/)],
    ['nerf', pick(/^Gold reward per player/)],
    ['rework', pick(/^Now always drops Greater Horn/)],
  ];
  const R = [
    ['rework', pick(/^Base respawn timer/)],
    ['rework', pick(/^Timer now visualizes/)],
    ['nerf', patch.general.flatMap((g) => g.lines).map((l) => l.text).find((x) => /^Roshan gold per player/.test(x))],
  ];
  const sym = { buff: '▲', nerf: '▼', rework: '◆' };
  const panel = (title, rows, ic, name) =>
    `<div class="panel"><div class="phead">${ic ? img(ic, name, 'pi') : ''}<div class="rname">${title}</div></div>${rows.map(([k, t]) => `<div class="note ${k}"><span class="mk">${sym[k]}</span>${esc(t)}</div>`).join('')}</div>`;
  const horn = itemByName.get('Greater Horn of Battle');
  return (S) => `<div class="panels" style="grid-template-columns:repeat(${S.wide ? 2 : 1},minmax(0,${S.wide ? 1 : 1}fr));grid-template-rows:${S.wide ? '1fr' : '5fr 3.4fr'}">${panel('Tormentor', T, horn.icon, horn.name)}${panel('Roshan', R)}</div>`;
}

// ---------- card list (posting order) ----------
// Spread the general-mechanics changes across the 3 cards (ids 1-3 would otherwise all land on card 1).
const crazyGroup = (k) => [[1, 4, 5, 6], [2, 7, 8, 9], [3, 10, 11, 12]][k].map((id) => hl.crazyChanges.find((c) => c.id === id));
const buffs = heroesWith('buffed'), nerfs = heroesWith('nerfed'), reworks = heroesWith('reworked');
const CARDS = [
  { slug: 'buffed-heroes', title: `Every buffed hero in 7.42`, tag: `${buffs.length} heroes`, body: heroGrid('buffed', 'buff') },
  { slug: 'nerfed-heroes', title: `Every nerfed hero in 7.42`, tag: `${nerfs.length} heroes`, body: heroGrid('nerfed', 'nerf') },
  {
    slug: 'reworked-heroes',
    title: 'Reworked heroes',
    tag: `${reworks.length} heroes`,
    body: listRows(reworks.map((v) => ({ icon: v.hero.icon, name: v.hero.name, line: REWORK_LINE[v.key] })), 'rework'),
  },
  { slug: 'top-10-buffs', title: 'Top 10 buffs', tag: 'Biggest winners', body: listRows(topRows(hl.topBuffs), 'buff') },
  { slug: 'top-10-nerfs', title: 'Top 10 nerfs', tag: 'Biggest losers', body: listRows(topRows(hl.topNerfs), 'nerf') },
  { slug: 'crazy-changes-1', title: 'Crazy changes 1/3', tag: 'Wild stuff', body: crazyCard(crazyGroup(0)) },
  { slug: 'crazy-changes-2', title: 'Crazy changes 2/3', tag: 'Wild stuff', body: crazyCard(crazyGroup(1)) },
  { slug: 'crazy-changes-3', title: 'Crazy changes 3/3', tag: 'Wild stuff', body: crazyCard(crazyGroup(2)) },
  { slug: '7-42-in-60-seconds', title: '7.42 in 60 seconds', tag: 'The short version', body: tldrCard() },
  { slug: 'new-items', title: 'New items', tag: '7 new', body: newItems() },
  { slug: 'removed-items', title: 'Removed items', tag: 'Gone', body: removedItems() },
  { slug: 'neutral-item-timings', title: 'Neutral items: new timings', tag: 'Neutrals', body: neutralTimings() },
  { slug: 'tormentor-and-roshan', title: 'Tormentor & Roshan', tag: 'Objectives', body: tormentorRoshan() },
].map((c, i) => ({ ...c, n: String(i + 1).padStart(2, '0') }));

// 00: announcement / news-post header. 1600x900 is shown 16:9 with object-fit: cover, so everything sits inside a safe area.
const HOOKS = [
  ['120 → 200', 'Base hero Health goes from 120 to 200.'],
  ['5 → 4', 'Neutral item tiers go from 5 to 4.'],
  ['−1 min', "Roshan's respawn timer drops 1 minute per defeat, down to 5 minutes."],
];
CARDS.unshift({
  n: '00',
  slug: 'patch-is-here',
  title: 'Finally the patch is here',
  custom: (S) => `<div class="hero">
  <div class="hhead"><img class="logo" src="${LOGO}" alt=""><span class="brand">SECRETLEAGUE</span><span class="kicker big">PATCH 7.42</span></div>
  <div class="hmain"><div class="headline">${S.wide ? 'FINALLY THE PATCH<br>IS HERE' : 'FINALLY<br>THE PATCH<br>IS HERE'}</div><div class="learn">Learn the patch the smart way</div></div>
  <div class="hooks">${HOOKS.map(([n, t]) => `<div class="hook"><b>${esc(n)}</b><span>${esc(t)}</span></div>`).join('')}</div>
  <div class="hfoot"><div class="url">${URL_TEXT}</div><div class="sub">Full patch, searchable</div></div>
</div>`,
});

// 14: brand-new abilities (innates, Aghanim's Scepter/Shard abilities). Found by scanning 7.42.json for "New ability", "New innate",
// "granted with/by Aghanim's ..." lines. Descriptions are trimmed from Valve's text; numbers copied exactly.
// Left out on purpose: Leshrac Nihilism, Nature's Prophet Curse of the Oldgrowth and Chen Zealot ("Ability Reworked" on abilities that already existed).
const NEW_ABILITIES = [
  ['chaos_knight', 'Ahead, Armageddon', 'INNATE', 'Gains 5 move speed for each second moving, up to 20 + 2 per hero level.'],
  ['lycan', 'Pack Hunter', 'INNATE', 'Lycan and his units mark enemies on attack, revealing them, and deal 5% bonus damage to marked units.'],
  ['nyx_assassin', 'Scarab Metabolism', 'INNATE', 'After 3s without damage: bonus movement speed and 0.35% max health and mana regen per second.'],
  ['beastmaster', 'Summon Ancient Thunderhide', 'SCEPTER', 'Summons a 2200 health ally. Its Slam deals 175 damage and slows by 50%.'],
  ['lone_druid', 'Summon Lone Druid', 'SCEPTER', 'If he dies near his Spirit Bear, he is stored and can be summoned back with full health and mana.'],
  ['dazzle', 'Through the Realm', 'SHARD', "Pulls Dazzle's body through the Nothl Realm to his spirit, ending Nothl Projection on collision."],
  ['undying', 'Zombie Bite', 'SHARD', 'Lunges for 250 bonus damage and heals Undying. Biting a hero turns them into a silenced melee zombie.'],
];
function newAbilities() {
  const rows = NEW_ABILITIES.map(([hk, an, tag, desc]) => {
    const hero = heroByShort.get(hk);
    const ab = hero.abilities.find((a) => a.name === an);
    return { hero, ab, tag, desc };
  });
  return (S) => {
    const cols = S.wide ? 4 : 1;
    const cells = rows.map(
      (r) => `<div class="row nab"><div class="thumb">${img(r.hero.icon, r.hero.name, 'ri')}<span class="tn">${esc(r.hero.name)}</span>${S.wide ? `<span class="tag ${r.tag}">${r.tag}</span>` : ''}</div><div class="rbody"><div class="nabhead">${img(r.ab.icon, r.ab.name, 'ai')}<span class="rname">${esc(r.ab.name)}</span>${S.wide ? '' : `<span class="tag ${r.tag}">${r.tag}</span>`}</div><div class="rline">${esc(r.desc)}</div></div></div>`,
    );
    const rowsN = S.wide ? 2 : 7;
    if (S.wide) cells.push(`<div class="row count"><b>${rows.length}</b><span>new abilities</span></div>`);
    return `<div class="rows nabs" style="grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${rowsN},minmax(0,1fr))">${cells.join('')}</div>`;
  };
}

// ---------- page ----------
const css = (S) => `
:root{--bg:#0a120d;--bg-raise:#0e1811;--surface:#142019;--surface-2:#1b2a20;--hairline:rgba(255,255,255,.1);--hairline-strong:rgba(255,255,255,.2);
--text:#eef1f8;--text-dim:#bcc8b6;--text-muted:#98a690;--gold:#e8b84a;--gold-bright:#f6d27a;--gold-ink:#1a1405;--moss:#7fae4a;--moss-text:#9bc76a;--danger:#ff8a8a;--radius:4px;
--font-display:'Barlow Condensed','Arial Narrow',Impact,sans-serif;--font-body:'Inter',system-ui,'Segoe UI',sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${S.w}px;height:${S.h}px;background:var(--bg);overflow:hidden}
body{font-family:var(--font-body);color:var(--text);-webkit-font-smoothing:antialiased}
.card{width:${S.w}px;height:${S.h}px;background:var(--bg);display:flex;flex-direction:column;padding:${S.wide ? '30px 40px 26px' : '44px 48px 36px'};gap:${S.wide ? 16 : 20}px;position:relative;border-top:6px solid var(--gold)}
.head{display:flex;align-items:center;gap:${S.wide ? 24 : 16}px;flex:none}
.logo{width:${S.wide ? 58 : 66}px;height:${S.wide ? 58 : 66}px;object-fit:contain;flex:none}
.brand{font-family:var(--font-display);font-weight:700;font-size:${S.wide ? 40 : 44}px;letter-spacing:.14em;color:var(--gold);line-height:1}
.kicker{margin-left:auto;font-family:var(--font-display);font-weight:700;font-size:${S.wide ? 34 : 38}px;letter-spacing:.1em;background:var(--gold);color:var(--gold-ink);padding:6px 18px;border-radius:var(--radius);line-height:1.1;white-space:nowrap}
.title{flex:none;font-family:var(--font-display);font-weight:700;text-transform:uppercase;letter-spacing:.02em;line-height:1;font-size:${S.wide ? 64 : 84}px;color:var(--text);white-space:nowrap}
.title small{font-size:.5em;color:var(--moss-text);letter-spacing:.08em;margin-left:20px}
.main{flex:1;min-height:0;display:flex;flex-direction:column}
.foot{flex:none;display:flex;align-items:baseline;gap:${S.wide ? 28 : 0}px;${S.wide ? '' : 'flex-direction:column;align-items:flex-start;'}border-top:2px solid var(--hairline-strong);padding-top:${S.wide ? 12 : 14}px}
.url{font-family:var(--font-display);font-weight:700;font-size:${S.wide ? 52 : 66}px;color:var(--gold-bright);letter-spacing:.02em;line-height:1.05}
.sub{font-size:28px;color:var(--text-dim);font-weight:500;${S.wide ? 'margin-left:auto;' : ''}}
.ic{position:relative;display:grid;place-items:center;overflow:hidden;background:var(--surface-2);border:1px solid var(--hairline);border-radius:var(--radius);color:var(--text-muted);flex:none}
.ic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.ini{font-family:var(--font-display);font-weight:700;font-size:34px;letter-spacing:.04em}
.ic.fail img{display:none}
/* hero grid */
.herogrid{display:grid;gap:${S.wide ? 8 : 8}px;flex:1;min-height:0}
.tile{display:flex;flex-direction:column;gap:3px;padding:4px;background:var(--surface);border:1px solid var(--hairline);border-top:4px solid var(--moss);border-radius:var(--radius);min-width:0;min-height:0;overflow:hidden}
.tile.nerf{border-top-color:var(--danger)}
.tile .hi{width:100%;aspect-ratio:2/1;flex:none}.tile .hi img{object-position:50% 25%}
.tname{font-family:var(--font-display);font-weight:600;font-size:28px;line-height:1.02;overflow-wrap:anywhere;display:flex;align-items:center;flex:1}
.tile.count{align-items:center;justify-content:center;flex-direction:row;gap:14px;background:var(--surface-2);border-color:var(--hairline-strong)}
.tile.count b{font-family:var(--font-display);font-size:${S.wide ? 76 : 84}px;line-height:1;color:var(--moss-text)}
.tile.count.nerf b{color:var(--danger)}
.tile.count span{font-family:var(--font-display);font-weight:600;font-size:34px;letter-spacing:.06em;text-transform:uppercase;color:var(--text-dim)}
/* rows */
.rows{display:grid;gap:${S.wide ? 10 : 10}px;flex:1;min-height:0}
.row{display:flex;align-items:center;gap:${S.wide ? 18 : 18}px;padding:8px 14px 8px 10px;background:var(--surface);border:1px solid var(--hairline);border-left:6px solid var(--gold);border-radius:var(--radius);min-width:0;min-height:0;overflow:hidden}
.row.buff{border-left-color:var(--moss)}.row.nerf{border-left-color:var(--danger)}.row.rework{border-left-color:var(--gold)}
.rank{font-family:var(--font-display);font-weight:700;font-size:44px;color:var(--gold);width:${S.wide ? 52 : 56}px;text-align:center;flex:none}
.rows.buff .rank{color:var(--moss-text)}.rows.nerf .rank{color:var(--danger)}
.rows.rework .rank{display:none}
${`.rows.rw .row,.rows.buff .row,.rows.nerf .row,.rows.rework .row{padding:0 12px 0 0;gap:16px;overflow:hidden}
.thumb{position:relative;width:${S.wide ? 250 : 300}px;align-self:stretch;flex:none;overflow:hidden;border-radius:2px}
.thumb .ri{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:auto;border:0;border-radius:0}
.thumb .ri img{object-position:50% 18%}
.thumb::after{content:'';position:absolute;inset:0;background:linear-gradient(to top,rgba(10,18,13,.92) 0,rgba(10,18,13,.55) 38%,rgba(10,18,13,0) 62%)}
.thumb .tn{position:absolute;z-index:2;left:56px;right:6px;bottom:3px;font-family:var(--font-display);font-weight:700;font-size:32px;line-height:1.05;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.thumb .rank{position:absolute;z-index:2;left:0;bottom:0;width:50px;height:44px;display:grid;place-items:center;font-size:36px;color:var(--gold-bright)}
.rows.rework .thumb .rank{display:none}.rows.rework .thumb .tn{left:8px}
.rows .row .rline{font-family:var(--font-display);font-weight:600;font-size:${S.wide ? 32 : 31}px;line-height:1.08;margin:0;flex:1;color:var(--text);-webkit-line-clamp:${S.wide ? 3 : 2}}`}
.ri{width:${S.wide ? 150 : 150}px;aspect-ratio:16/9;flex:none}
.rbody{min-width:0;flex:1}
.rname{font-family:var(--font-display);font-weight:700;font-size:${S.wide ? 42 : 40}px;line-height:1.05;letter-spacing:.01em}
.rline,.blurb{font-size:28px;line-height:1.22;color:var(--text-dim);font-weight:500;margin-top:2px}
.rline{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.crazy .ci{width:${S.wide ? 170 : 200}px;aspect-ratio:16/9;flex:none}
.crazy .blurb{font-size:${S.wide ? 29 : 31}px}
.crazy .rname{font-size:${S.wide ? 46 : 50}px;color:var(--gold-bright)}
.crazyrow{align-items:center}
.ic.gen .ini{font-size:46px;color:var(--gold);letter-spacing:.1em}
.tl{align-items:center}
.tldr .rname{color:var(--gold-bright);font-size:${S.wide ? 50 : 42}px}
.tldr .blurb{font-size:${S.wide ? 35 : 30}px;line-height:1.25}
.tldr .rank{font-size:${S.wide ? 80 : 64}px;line-height:1;width:${S.wide ? 46 : 70}px}
${S.wide ? '.tldr .row{flex-direction:column;align-items:flex-start;justify-content:center;gap:6px}.tldr .rank{width:auto;text-align:left}' : ''}
.item .ii{width:${S.wide ? 150 : 128}px;aspect-ratio:4/3;flex:none}
${S.wide ? '.row.item{display:grid;grid-template-columns:104px 1fr;grid-template-areas:"i n" "b b";align-content:center;gap:6px 14px;padding:8px 12px}.item .rbody{display:contents}.item .ii{grid-area:i;width:104px}.item .rname{grid-area:n;align-self:center;font-size:36px}.item .blurb{grid-area:b;font-size:29px}.item .cost{display:block;width:max-content;margin:6px 0 0}' : ''}
.item .rname{font-size:${S.wide ? 40 : 40}px}
.cost{display:inline-block;margin-left:10px;padding:0 12px;background:var(--gold);color:var(--gold-ink);border-radius:var(--radius);font-size:.78em;vertical-align:2px;white-space:nowrap}
.item .blurb{font-family:var(--font-display);font-weight:600;font-size:${S.wide ? 30 : 31}px;line-height:1.08;color:var(--text)}
.row.count{justify-content:center;flex-direction:column;gap:2px;border-left-color:var(--gold);background:var(--surface-2)}
.row.count b{font-family:var(--font-display);font-size:120px;line-height:1;color:var(--gold-bright)}
.row.count span{font-family:var(--font-display);font-weight:600;font-size:36px;letter-spacing:.06em;text-transform:uppercase;color:var(--text-dim);text-align:center}
.goner{border-left-color:var(--danger);gap:${S.wide ? 14 : 30}px;${S.wide ? 'flex-direction:column;justify-content:center;text-align:center;' : 'padding-left:24px;'}}
.goner .gi{width:${S.wide ? 400 : 300}px;aspect-ratio:4/3;flex:none;filter:grayscale(1) brightness(.75)}
.goner .rname{font-size:${S.wide ? 64 : 76}px}
.goner .blurb{font-size:34px;color:var(--danger);font-weight:600}
.row.item .rname,.goner .rname{overflow-wrap:anywhere}
/* neutral */
.stack{display:flex;flex-direction:column;gap:14px;flex:1;min-height:0}
.lead{flex:none;font-family:var(--font-display);font-weight:600;font-size:${S.wide ? 44 : 46}px;color:var(--moss-text);letter-spacing:.02em}
.times{flex:1}
.ntime{${S.wide ? 'flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:6px;border-left:1px solid var(--hairline);border-top:6px solid var(--gold);' : 'gap:34px;'}}
.ntime .clock{font-family:var(--font-display);font-weight:700;font-size:${S.wide ? 96 : 104}px;line-height:1;color:var(--gold-bright);${S.wide ? '' : 'width:300px;text-align:right'}}
.ntime .rname{font-size:${S.wide ? 44 : 56}px;text-transform:uppercase;letter-spacing:.04em}
.ntime.mad{border-color:var(--moss)}.ntime.mad .clock{color:var(--moss-text)}
.notes{flex:none;display:grid;gap:8px}
.note{display:flex;gap:14px;font-size:${S.wide ? 29 : 30}px;line-height:1.22;font-weight:500;color:var(--text);align-items:flex-start}
.note .mk{flex:none;font-size:26px;line-height:1.4;width:30px}
.note.buff .mk{color:var(--moss-text)}.note.nerf .mk{color:var(--danger)}.note.rework .mk{color:var(--gold)}
/* tormentor + roshan */
.panels{display:grid;gap:12px;flex:1;min-height:0}
.panel{display:flex;flex-direction:column;justify-content:${S.wide ? 'flex-start' : 'center'};gap:${S.wide ? 14 : 14}px;padding:${S.wide ? '34px 26px 18px' : '16px 24px'};background:var(--surface);border:1px solid var(--hairline);border-left:6px solid var(--gold);border-radius:var(--radius);min-height:0;overflow:hidden}
.phead{display:flex;align-items:center;gap:18px;min-height:${S.wide ? 90 : 0}px}
.pi{width:120px;aspect-ratio:4/3}
.panel .rname{font-size:${S.wide ? 64 : 66}px;color:var(--gold-bright);text-transform:uppercase;letter-spacing:.04em}
.panel .note{font-size:${S.wide ? 31 : 31}px}
`;

CARDS.push({ n: '14', slug: 'new-abilities', title: 'New abilities in 7.42', safe: true, body: newAbilities() });

const heroCss = (S) => `
.card.safe{${S.wide ? 'padding:44px 96px 40px' : ''}}
.nab{padding:0 12px 0 0;gap:16px;overflow:hidden;align-items:stretch;border-left-color:var(--moss)}
.rows .nab .thumb{width:${S.wide ? 210 : 280}px}
.nab .rbody{align-self:center;display:flex;flex-direction:column;gap:${S.wide ? 2 : 4}px}
.ic.ai.fail{display:none}
${S.wide ? `.row.nab{flex-direction:column;align-items:stretch;gap:8px;padding:0 0 8px}
.rows .nab .thumb{width:100%;height:112px;align-self:auto}
.thumb .tag{position:absolute;z-index:2;top:6px;left:6px}
.thumb .tn{left:10px}
.nab .rbody{padding:0 12px;align-self:stretch}` : ''}
.nabhead{display:flex;align-items:center;gap:12px}
.nabhead .ai{width:${S.wide ? 44 : 52}px;height:${S.wide ? 44 : 52}px;aspect-ratio:1;flex:none}
.nab .rname{font-size:${S.wide ? 34 : 40}px;line-height:1.02;color:var(--gold-bright)}
.tag{font-family:var(--font-display);font-weight:700;font-size:28px;letter-spacing:.08em;line-height:1;padding:3px 10px;border-radius:var(--radius);color:var(--gold-ink);background:var(--gold);white-space:nowrap;flex:none}
.tag.SHARD{background:#7fc4e8}.tag.SCEPTER{background:#a98ae8}.tag.INNATE{background:var(--moss-text)}
.rows .nab .rline{font-family:var(--font-display);font-weight:600;font-size:${S.wide ? 29 : 31}px;line-height:1.08;margin:0;color:var(--text);display:block;-webkit-line-clamp:unset}

.card.heroCard{padding:${S.wide ? '56px 150px 52px' : '60px 64px 52px'};border-top-width:8px}
.hero{display:flex;flex-direction:column;height:100%;gap:${S.wide ? 16 : 28}px;justify-content:space-between}
.hhead{display:flex;align-items:center;gap:18px}
.hmain{display:flex;flex-direction:column;align-items:flex-start;gap:${S.wide ? 12 : 22}px}
.kicker.big{margin-left:auto;font-size:${S.wide ? 36 : 46}px;padding:6px 20px}
.headline{font-family:var(--font-display);font-weight:700;color:var(--text);line-height:.92;letter-spacing:.01em;font-size:${S.wide ? 128 : 168}px}
.learn{font-family:var(--font-display);font-weight:600;font-size:${S.wide ? 46 : 62}px;color:var(--moss-text);letter-spacing:.03em}
.hooks{display:grid;gap:${S.wide ? 14 : 12}px;grid-template-columns:${S.wide ? 'repeat(3,1fr)' : '1fr'}}
.hook{display:flex;${S.wide ? 'flex-direction:column;gap:4px;' : 'align-items:center;gap:26px;'}padding:12px 16px;background:var(--surface);border:1px solid var(--hairline);border-left:6px solid var(--gold);border-radius:var(--radius)}
.hook b{font-family:var(--font-display);font-weight:700;color:var(--gold-bright);font-size:${S.wide ? 56 : 72}px;line-height:1;${S.wide ? '' : 'width:300px;flex:none;'}}
.hook span{font-size:28px;line-height:1.2;font-weight:500;color:var(--text-dim)}
.hfoot{display:flex;${S.wide ? 'align-items:baseline;gap:24px;' : 'flex-direction:column;'}border-top:2px solid var(--hairline-strong);padding-top:12px}
.hfoot .sub{${S.wide ? 'margin-left:auto;' : ''}}
`;
const html = (card, S) => `<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>${css(S)}${heroCss(S)}</style></head><body>
<div class="card${card.custom ? ' heroCard' : ''}${card.safe ? ' safe' : ''}">
 ${card.custom ? card.custom(S) : `<div class="head"><img class="logo" src="${LOGO}" alt=""><span class="brand">SECRETLEAGUE</span>${S.wide ? `<span class="title" style="margin-left:28px">${esc(card.title)}</span>` : ''}<span class="kicker">PATCH 7.42</span></div>
 ${S.wide ? '' : `<div class="title">${esc(card.title)}</div>`}
 <div class="main">${card.body(S)}</div>
 <div class="foot"><div class="url">${URL_TEXT}</div><div class="sub">Full patch, searchable</div></div>`}
</div></body></html>`;

// ---------- run ----------
async function waitForAssets(page, label) {
  const res = await page.evaluate(async () => {
    const failed = [];
    await document.fonts.ready;
    await Promise.all([...document.images].map((im) => new Promise((ok) => {
      const done = () => ok();
      if (im.complete) return done();
      im.addEventListener('load', done, { once: true });
      im.addEventListener('error', done, { once: true });
      setTimeout(done, 30000);
    })));
    for (const im of document.images) {
      if (!im.complete || im.naturalWidth === 0) { im.closest('.ic')?.classList.add('fail'); failed.push(im.src); }
    }
    const fontsOk = document.fonts.check('700 40px "Barlow Condensed"') && document.fonts.check('500 28px "Inter"');
    return { failed, fontsOk, imgs: document.images.length };
  });
  if (!res.fontsOk) console.log(`  ! ${label}: web fonts did not load`);
  if (res.failed.length) console.log(`  ! ${label}: ${res.failed.length} image(s) fell back to initials: ${res.failed.slice(0, 3).join(', ')}`);
  return res;
}

mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: EDGE, headless: 'new' });
let problems = 0;
for (const card of CARDS) {
  if (ONLY.length && !ONLY.includes(card.n)) continue;
  for (const S of SIZES) {
    const label = `${card.n}-${card.slug} ${S.tag}`;
    const page = await browser.newPage();
    await page.setViewport({ width: S.w, height: S.h, deviceScaleFactor: 1 });
    await page.setContent(html(card, S), { waitUntil: 'networkidle0', timeout: 90000 });
    const r = await waitForAssets(page, label);
    // Layout guards: nothing may overflow the main area, the card, or be clipped inside a tile.
    const bad = await page.evaluate(() => {
      const out = [];
      const main = document.querySelector('.main');
      if (main && (main.scrollHeight > main.clientHeight + 8 || main.scrollWidth > main.clientWidth + 4)) out.push(`main overflow ${main.scrollHeight}>${main.clientHeight}`);
      const c = document.querySelector('.card');
      const hero = document.querySelector('.hero');
      if (hero && hero.scrollHeight > hero.clientHeight + 4) out.push('hero overflow');
      if (c.scrollHeight > c.clientHeight + 8) out.push('card overflow');
      for (const el of document.querySelectorAll('.tile,.row,.panel')) {
        if (el.scrollHeight > el.clientHeight + 8 || el.scrollWidth > el.clientWidth + 4) out.push(`clipped: ${(el.textContent || '').slice(0, 40)}`);
        const q = el.querySelector('.rline');
        if (q && q.scrollHeight > q.clientHeight + 8) out.push(`line clamped: ${q.textContent.slice(0, 40)}`);
      }
      const head = document.querySelector('.head');
      if (head && head.scrollWidth > head.clientWidth + 4) out.push('header overflow');
      return out;
    });
    const file = path.join(OUT, `${card.n}-${card.slug}-${S.tag}.png`);
    await page.screenshot({ path: file });
    console.log(`${file}  imgs=${r.imgs}${bad.length ? '  LAYOUT: ' + bad.join(' | ') : ''}`);
    problems += bad.length;
    await page.close();
  }
}
await browser.close();
console.log(problems ? `\n${problems} layout problem(s)` : '\nAll cards rendered clean.');
