// Posting a night's Shorts through Buffer, for post.mjs. Separate from social.mjs
// (the Post tab), which needs R2 for media: Buffer has its own upload service now
// (tus, one request up to 100 MB), so nothing here needs a public bucket.
//
// Only post.mjs imports this. night.mjs never does, so a night run still can't post.
//
// Every post is logged in <data>\night\posted.csv, one row per file per channel.
// That log is what stops a file going out twice, and what a rerun reads to do
// only the channels that failed last time.

import { readFile, appendFile, stat, mkdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { DATA, readJSON } from './util.mjs';
import { parseCSV } from './schedule.mjs';

export const SERVICES = ['tiktok', 'instagram', 'youtube'];
export const POSTED = join(DATA, 'night', 'posted.csv');
const API = process.env.HC_BUFFER_API || 'https://api.buffer.com';                 // (env: for tests)
const UPLOADS = process.env.HC_BUFFER_UPLOADS || 'https://uploads.buffer.com/uploads';
const MAX_UPLOAD = 100 * 1024 * 1024;
export const LEAD_MS = 20 * 60e3;   // never schedule closer than this to now
export const QUEUE_MAX = +process.env.HC_BUFFER_MAX || 10; // Buffer free plan: scheduled posts per channel at a time
const YT_GAMING = '20';
const TAGS = '#dota2 #dota #secretleague #esports';

// --- the key ----------------------------------------------------------------------

export async function apiKey() {
  return process.env.BUFFER_API_KEY || (await readJSON(join(DATA, 'config.json'), {})).buffer?.apiKey || '';
}

// Whatever goes wrong, the key never ends up in a log or an error.
const scrub = (s, key) => (key ? String(s).split(key).join('<key>') : String(s));

export function client(key) {
  const fail = (msg) => { throw new Error(scrub(msg, key)); };

  async function gql(query, variables = {}) {
    let res;
    try {
      res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ query, variables }) });
    } catch (e) { fail(`Buffer unreachable: ${e.message}`); }
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch {}
    if (!res.ok || !data) fail(`Buffer API ${res.status}: ${(data?.errors?.[0]?.message || text).slice(0, 300)}`);
    // GraphQL reports errors with a 200.
    if (data.errors?.length) fail(`Buffer API error: ${data.errors.map((e) => e.message).join('; ')}`);
    return data.data;
  }

  return {
    async organization() {
      const want = process.env.BUFFER_ORG_ID || (await readJSON(join(DATA, 'config.json'), {})).buffer?.organizationId;
      const orgs = (await gql('{ account { organizations { id name } } }')).account?.organizations || [];
      const org = orgs.find((o) => o.id === want) || orgs[0];
      if (!org) fail('This Buffer account has no organisation');
      return org.id;
    },

    async channels(org) {
      const { channels } = await gql('query($id: OrganizationId!) { channels(input: {organizationId: $id}) { id name service type isDisconnected } }', { id: org });
      return (channels || []).filter((c) => SERVICES.includes(c.service) && !c.isDisconnected);
    },

    // The file goes up once and every channel's post uses the same asset.
    async upload(org, file) {
      const size = (await stat(file)).size;
      if (size > MAX_UPLOAD) fail(`${basename(file)} is over 100 MB: Buffer needs a chunked upload for that`);
      const b64 = (s) => Buffer.from(s).toString('base64');
      let res;
      try {
        res = await fetch(UPLOADS, {
          method: 'POST', body: await readFile(file),
          headers: {
            authorization: `Bearer ${key}`, 'tus-resumable': '1.0.0', 'content-type': 'application/offset+octet-stream',
            'upload-length': String(size), 'upload-metadata': `filename ${b64(basename(file))},organizationId ${b64(org)}`,
          },
        });
      } catch (e) { fail(`Buffer upload unreachable: ${e.message}`); }
      const text = await res.text();
      if (res.status !== 200 && res.status !== 201) {
        fail(`Upload failed ${res.status}${res.status === 403 ? ' (does the API key have the assets:write scope?)' : ''}: ${text.slice(0, 300)}`);
      }
      let asset = null;
      try { asset = JSON.parse(text); } catch {}
      if (!asset?.id || asset.status !== 'ready') fail(`Upload not ready: ${asset?.status || text.slice(0, 200)}`);
      return asset.id;
    },

    // Returns { id, dueAt, status }, or throws with Buffer's message (a full queue, a bad caption…).
    async post(input) {
      const r = (await gql('mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { id dueAt status } } ... on MutationError { message } } }', { input })).createPost;
      if (!r?.post) fail(r?.message || 'Buffer returned no post');
      return r.post;
    },
  };
}

// One channel's createPost input. The Short opens on its thumbnail (a 3-frame
// poster, render.mjs), so the cover is the first frame: offset 0.
export function postInput(chan, short, asset, { draft, dueAt }) {
  const text = chan.service === 'youtube' ? short.caption : `${short.caption}\n\n${TAGS}`;
  const input = {
    text, channelId: chan.id, schedulingType: 'automatic',
    mode: dueAt ? 'customScheduled' : 'addToQueue', saveToDraft: !!draft,
    assets: [{ video: { id: asset, metadata: { thumbnailOffset: 0 } } }],
  };
  if (dueAt) input.dueAt = dueAt;
  if (chan.service === 'youtube') input.metadata = { youtube: { title: short.title.slice(0, 100), categoryId: YT_GAMING, privacy: 'public', madeForKids: false, type: 'short' } };
  if (chan.service === 'instagram') input.metadata = { instagram: { type: 'reel', shouldShareToFeed: true } };
  return input;
}

// --- time slots (UK time, whatever the PC's clock zone) -----------------------------

const LONDON = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const offsetAt = (ms) => {
  const p = Object.fromEntries(LONDON.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 60e3) * 60e3;
};

// 12:00 on 2026-07-01 in London → its UTC instant (BST or GMT, whichever applies that day).
export function ukTime(ymd, hhmm) {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let t = wall - offsetAt(wall);
  t = wall - offsetAt(t);
  return new Date(t);
}

export const isoMinute = (d) => d.toISOString().slice(0, 16);

export function parseSlots(text) {
  const slots = String(text).split(',').map((s) => s.trim()).filter(Boolean);
  if (!slots.length || slots.some((s) => !/^([01]?\d|2[0-3]):[0-5]\d$/.test(s))) throw new Error(`Bad slots "${text}": use times like 12:00,17:00,20:00`);
  return slots.map((s) => s.padStart(5, '0')).sort();
}

// The next free slots, at least LEAD_MS away and not already taken (used: a Set of isoMinute strings).
export function* freeSlots(slots, used, now = new Date()) {
  // Count in calendar days from today's UK date (not 24-hour steps, which skip or repeat a day at a clock change).
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now).split('-').map(Number);
  for (let day = 0; day < 3650; day++) {
    const date = new Date(Date.UTC(y, m - 1, d + day)).toISOString().slice(0, 10);
    for (const s of slots) {
      const t = ukTime(date, s);
      if (t.getTime() >= now.getTime() + LEAD_MS && !used.has(isoMinute(t))) { used.add(isoMinute(t)); yield t; }
    }
  }
}

// --- the log ------------------------------------------------------------------------

export const COLUMNS = ['at', 'file', 'service', 'channel_id', 'channel', 'post_id', 'status', 'due_at', 'mode', 'title'];
const cell = (v) => { const s = String(v ?? '').replace(/\r?\n/g, ' '); return /[",]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function readLog(file = POSTED) {
  const text = await readFile(file, 'utf8').catch(() => '');
  const [head, ...rows] = parseCSV(text);
  if (!head) return [];
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

export async function writeLog(rows, file = POSTED) {
  await mkdir(dirname(file), { recursive: true });
  const fresh = !(await stat(file).catch(() => null));
  const lines = rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','));
  await appendFile(file, `${fresh ? `${COLUMNS.join(',')}\n` : ''}${lines.map((l) => `${l}\n`).join('')}`);
}

export const failed = (row) => /^failed/.test(row.status);
// Done for this channel: anything but a failure (a draft counts: a person takes it from there).
export const doneOn = (log, file, channelId) => log.some((r) => r.file === file && r.channel_id === channelId && !failed(r));
// Live posts still waiting to go out on a channel, for Buffer's per-channel cap.
export const waiting = (log, channelId, now = new Date()) => log.filter((r) => r.channel_id === channelId && r.mode === 'live' && !failed(r) && r.due_at && new Date(r.due_at) > now).length;
export const usedSlots = (log) => new Set(log.filter((r) => r.mode === 'live' && !failed(r) && r.due_at).map((r) => isoMinute(new Date(r.due_at))));
