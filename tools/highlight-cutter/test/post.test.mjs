// post.mjs against a fake Buffer on localhost. fake-net.mjs refuses anything else,
// so no test can reach the real Buffer or the real clip queue.

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE, CUTTER, tempData } from './helpers.mjs';

process.env.HC_DATA ??= tempData().dir;
const B = await import('../lib/buffer.mjs');

const KEY = 'test-key-SECRET-123';
const CHANNELS = [
  { id: 'c-tt', name: 'SL TikTok', service: 'tiktok', type: 'business', isDisconnected: false },
  { id: 'c-ig', name: 'SL Insta', service: 'instagram', type: 'business', isDisconnected: false },
  { id: 'c-yt', name: 'SL YouTube', service: 'youtube', type: 'channel', isDisconnected: false },
  { id: 'c-old', name: 'Old YT', service: 'youtube', type: 'channel', isDisconnected: true },
  { id: 'c-li', name: 'LinkedIn', service: 'linkedin', type: 'page', isDisconnected: false },
];

// A fake Buffer (GraphQL + tus uploads) and a fake clip queue on one port.
// fail(input) can return an error message for a createPost to fail with.
function fakeBuffer({ fail = () => null, gqlError = null, uploadStatus = 200 } = {}) {
  const seen = { uploads: [], posts: [], marked: [], auth: [] };
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      seen.auth.push(req.headers.authorization);
      if (req.url === '/uploads') {
        seen.uploads.push({ headers: req.headers, size: body.length });
        if (uploadStatus !== 200) return send(uploadStatus, { error: `forbidden for ${req.headers.authorization}` });
        return send(200, { id: `asset-${seen.uploads.length}`, status: 'ready' });
      }
      const m = /^\/api\/clips\/(\d+)\/posted$/.exec(req.url);
      if (m) { seen.marked.push({ id: +m[1], body: JSON.parse(body) }); return send(200, { id: +m[1], status: 'posted' }); }
      const { query, variables } = JSON.parse(body);
      if (gqlError) return send(200, { errors: [{ message: gqlError }] });
      if (query.includes('organizations')) return send(200, { data: { account: { organizations: [{ id: 'org-1', name: 'SL' }] } } });
      if (query.includes('channels(')) return send(200, { data: { channels: CHANNELS } });
      if (query.includes('createPost')) {
        const input = variables.input;
        seen.posts.push(input);
        const why = fail(input, seen);
        if (why) return send(200, { data: { createPost: { message: why } } });
        return send(200, { data: { createPost: { post: { id: `p-${seen.posts.length}`, dueAt: input.dueAt || null, status: input.saveToDraft ? 'draft' : 'scheduled' } } } });
      }
      send(400, { errors: [{ message: 'unknown query' }] });
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ seen, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

// A data folder holding one night report with these Shorts (any bytes do: post.mjs doesn't probe).
function nightWith(dir, shorts, clips = [], date = '2026-11-02') {
  mkdirSync(join(dir, 'night'), { recursive: true });
  mkdirSync(join(dir, 'output'), { recursive: true });
  const file = (n) => { const f = join(dir, 'output', n); writeFileSync(f, Buffer.alloc(2048, 1)); return f; };
  const report = {
    date,
    series: [{ title: 'A vs B', shorts: shorts.map((s) => ({ ok: true, seconds: 40, title: `${s} | A vs B #Shorts`, caption: `${s} in game 1 of A vs B.`, ...(s === 'bad' ? { ok: false } : {}), file: file(`${s}.mp4`) })) }],
    clips: clips.map((id) => ({ clipId: id, ok: true, title: `Clip ${id} #Shorts`, caption: `Clip by someone, "quoted", with, commas`, file: file(`queue-${id}.mp4`) })),
  };
  writeFileSync(join(dir, 'night', `night-${date}.json`), JSON.stringify(report));
}

function runPost(dir, args, env = {}) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, ['--import', pathToFileURL(join(HERE, 'fake-net.mjs')).href, join(CUTTER, 'post.mjs'), ...args], {
      env: { ...process.env, HC_DATA: dir, BUFFER_API_KEY: KEY, HC_POST: '', CLIPS_BOT_TOKEN: 'clip-token', ...env }, windowsHide: true,
    });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => ok({ code, out, err }));
  });
}
const withServer = (buf) => ({ HC_BUFFER_API: buf.url, HC_BUFFER_UPLOADS: `${buf.url}/uploads` });
const csv = (dir) => B.readLog(join(dir, 'night', 'posted.csv'));

test('UK slots become the right UTC time in summer, winter and on both clock-change days', () => {
  assert.equal(B.ukTime('2026-07-01', '12:00').toISOString(), '2026-07-01T11:00:00.000Z');
  assert.equal(B.ukTime('2026-12-01', '12:00').toISOString(), '2026-12-01T12:00:00.000Z');
  assert.equal(B.ukTime('2026-03-29', '12:00').toISOString(), '2026-03-29T11:00:00.000Z');
  assert.equal(B.ukTime('2026-10-25', '20:00').toISOString(), '2026-10-25T20:00:00.000Z');
  assert.equal(B.ukTime('2026-10-24', '20:00').toISOString(), '2026-10-24T19:00:00.000Z');
});

test('free slots: 20 minutes ahead at least, taken ones skipped, no day lost at a clock change', () => {
  const slots = B.parseSlots('17:00,12:00,20:00');
  assert.deepEqual(slots, ['12:00', '17:00', '20:00']);
  // 11:45 UK in winter: 12:00 is too close, so 17:00 is first; 20:00 is taken.
  const g = B.freeSlots(slots, new Set(['2026-12-01T20:00']), new Date('2026-12-01T11:45:00Z'));
  assert.deepEqual([g.next().value, g.next().value, g.next().value].map((d) => d.toISOString()),
    ['2026-12-01T17:00:00.000Z', '2026-12-02T12:00:00.000Z', '2026-12-02T17:00:00.000Z']);
  // 23:30 the night before the clocks go forward: the 29th still gets its slots.
  const s = B.freeSlots(['12:00'], new Set(), new Date('2026-03-28T23:30:00Z'));
  assert.equal(s.next().value.toISOString(), '2026-03-29T11:00:00.000Z');
  assert.throws(() => B.parseSlots('noon'), /Bad slots/);
  assert.throws(() => B.parseSlots('25:00'), /Bad slots/);
});

test('the post log keeps commas, quotes and line breaks in one cell', async () => {
  const { dir, done } = tempData();
  const f = join(dir, 'p.csv');
  await B.writeLog([{ file: 'C:\\a,b.mp4', service: 'youtube', channel_id: 'c1', status: 'failed: "bad", very', title: 'Two\nlines' }], f);
  await B.writeLog([{ file: 'x.mp4', service: 'tiktok', channel_id: 'c2', status: 'draft', mode: 'drafts' }], f);
  const rows = await B.readLog(f);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].file, 'C:\\a,b.mp4');
  assert.equal(rows[0].status, 'failed: "bad", very');
  assert.equal(rows[0].title, 'Two lines');
  assert.ok(B.failed(rows[0]) && !B.failed(rows[1]));
  done();
});

test('post input: YouTube gets its title and Gaming, Instagram a reel, TikTok just text; cover is frame 0', () => {
  const short = { title: 'T #Shorts', caption: 'Cap.' };
  const yt = B.postInput({ id: 'y', service: 'youtube' }, short, 'a1', { draft: true });
  assert.deepEqual(yt.metadata.youtube, { title: 'T #Shorts', categoryId: '20', privacy: 'public', madeForKids: false, type: 'short' });
  assert.equal(yt.saveToDraft, true);
  assert.equal(yt.mode, 'addToQueue');
  assert.equal(yt.assets[0].video.metadata.thumbnailOffset, 0);
  const ig = B.postInput({ id: 'i', service: 'instagram' }, short, 'a1', { draft: false, dueAt: '2026-12-01T12:00:00.000Z' });
  assert.deepEqual(ig.metadata, { instagram: { type: 'reel', shouldShareToFeed: true } });
  assert.equal(ig.mode, 'customScheduled');
  assert.equal(ig.dueAt, '2026-12-01T12:00:00.000Z');
  const tt = B.postInput({ id: 't', service: 'tiktok' }, short, 'a1', { draft: true });
  assert.equal(tt.metadata, undefined);
  assert.match(tt.text, /^Cap\.\n\n#dota2/);
});

test('drafts by default: one upload per Short, a post per connected channel, and a rerun sends nothing', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['triple-kill', 'gg-fight', 'bad']);
  const buf = await fakeBuffer();
  try {
    const r = await runPost(dir, [], withServer(buf));
    assert.equal(r.code, 0, r.err + r.out);
    assert.equal(buf.seen.uploads.length, 2, 'the bad Short is left out');
    assert.equal(buf.seen.posts.length, 6, 'tiktok, instagram, youtube; not disconnected or linkedin');
    assert.ok(buf.seen.posts.every((p) => p.saveToDraft === true && !p.dueAt));
    const up = buf.seen.uploads[0].headers;
    assert.equal(up['tus-resumable'], '1.0.0');
    assert.equal(up['upload-length'], '2048');
    assert.match(Buffer.from(up['upload-metadata'].split(',')[1].split(' ')[1], 'base64').toString(), /^org-1$/);
    assert.equal((await csv(dir)).length, 6);
    assert.ok(existsSync(join(dir, 'night', `posted-${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())}.md`)));
    const again = await runPost(dir, [], withServer(buf));
    assert.equal(again.code, 0, again.err);
    assert.equal(buf.seen.uploads.length, 2);
    assert.equal(buf.seen.posts.length, 6);
    assert.match(again.out, /0 Short\(s\) sent/);
    for (const text of [r.out, r.err, readFileSync(join(dir, 'night', 'posted.csv'), 'utf8')]) assert.ok(!text.includes(KEY));
  } finally { buf.close(); done(); }
});

test('a channel that fails is the only one tried again on the next run', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['triple-kill']);
  let once = true;
  const buf = await fakeBuffer({ fail: (input) => (input.channelId === 'c-yt' && once ? ((once = false), 'Video is too long for this channel') : null) });
  try {
    const r = await runPost(dir, [], withServer(buf));
    assert.equal(r.code, 1, 'a failure is a non-zero exit');
    assert.match(r.out, /youtube: failed: Video is too long/);
    const r2 = await runPost(dir, [], withServer(buf));
    assert.equal(r2.code, 0, r2.err + r2.out);
    assert.deepEqual(buf.seen.posts.map((p) => p.channelId), ['c-tt', 'c-ig', 'c-yt', 'c-yt']);
    assert.equal(buf.seen.uploads.length, 2, 'uploaded again for the retry');
  } finally { buf.close(); done(); }
});

test('live: each Short gets its own slot, the same on every channel; a full queue holds the rest for later', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['one', 'two', 'three'], [42]);
  writeFileSync(join(dir, 'config.json'), '{}');
  const buf = await fakeBuffer();
  try {
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ clips: { site: buf.url } }));
    const r = await runPost(dir, ['--live'], { ...withServer(buf), HC_BUFFER_MAX: '3' });
    assert.equal(r.code, 0, r.err + r.out);
    assert.ok(buf.seen.posts.every((p) => p.saveToDraft === false && p.mode === 'customScheduled'));
    const due = [...new Set(buf.seen.posts.map((p) => p.dueAt))];
    assert.equal(due.length, 3, 'three Shorts, three slots');
    for (const d of due) assert.equal(buf.seen.posts.filter((p) => p.dueAt === d).length, 3);
    assert.ok(Date.parse(due[0]) >= Date.now() + 19 * 60e3);
    assert.match(r.out, /has 3 posts waiting/);
    assert.deepEqual(buf.seen.marked, [], 'the clip was held back, so not marked');
    // Room again (cap raised): the clip goes out and only then is marked posted on the site.
    const r2 = await runPost(dir, ['--live'], { ...withServer(buf), HC_BUFFER_MAX: '10' });
    assert.equal(r2.code, 0, r2.err + r2.out);
    assert.equal(buf.seen.posts.length, 12);
    assert.equal(new Set(buf.seen.posts.map((p) => p.dueAt)).size, 4, 'no slot used twice');
    assert.deepEqual(buf.seen.marked, [{ id: 42, body: { post_urls: [] } }]);
    const r3 = await runPost(dir, ['--live'], withServer(buf));
    assert.equal(r3.code, 0);
    assert.equal(buf.seen.marked.length, 1, 'marked once');
  } finally { buf.close(); done(); }
});

test('drafts never mark a queue clip posted', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, [], [7]);
  const buf = await fakeBuffer();
  try {
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ clips: { site: buf.url } }));
    const r = await runPost(dir, [], withServer(buf));
    assert.equal(r.code, 0, r.err);
    assert.equal(buf.seen.posts.length, 3);
    assert.deepEqual(buf.seen.marked, []);
  } finally { buf.close(); done(); }
});

test('errors: a GraphQL error sent with a 200, a 403 upload; the key never shows', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['one']);
  const g = await fakeBuffer({ gqlError: `Not authorised for ${KEY}` });
  try {
    const r = await runPost(dir, [], withServer(g));
    assert.equal(r.code, 1);
    assert.match(r.err, /Buffer API error: Not authorised for <key>/);
    assert.ok(!r.err.includes(KEY) && !r.out.includes(KEY));
  } finally { g.close(); }
  const u = await fakeBuffer({ uploadStatus: 403 });
  try {
    const r = await runPost(dir, [], withServer(u));
    assert.equal(r.code, 1);
    assert.match(r.out, /assets:write/);
    assert.ok(!r.out.includes(KEY) && !readFileSync(join(dir, 'night', 'posted.csv'), 'utf8').includes(KEY));
    assert.equal(u.seen.posts.length, 0);
  } finally { u.close(); done(); }
});

test('no key, HC_POST=off, or a dry run: nothing is sent', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['one', 'two']);
  const buf = await fakeBuffer();
  const net = join(dir, 'net.log');
  try {
    const none = await runPost(dir, [], { ...withServer(buf), BUFFER_API_KEY: '' });
    assert.equal(none.code, 0);
    assert.match(none.out, /No BUFFER_API_KEY/);
    const off = await runPost(dir, [], { ...withServer(buf), HC_POST: 'off' });
    assert.match(off.out, /nothing posted/);
    const dry = await runPost(dir, ['--dry-run', '--live', '--limit', '1'], { ...withServer(buf), HC_NET_LOG: net });
    assert.equal(dry.code, 0, dry.err);
    assert.match(dry.out, /would post as live at 20\d\d-/);
    assert.match(dry.out, /1 Short\(s\) would go out/);
    assert.equal(buf.seen.auth.length, 0);
    assert.ok(!existsSync(net));
    const bad = await runPost(dir, ['--wat'], withServer(buf));
    assert.equal(bad.code, 1);
    assert.match(bad.err, /Bad arguments/);
    const badOnly = await runPost(dir, ['--only', 'x'], withServer(buf));
    assert.match(badOnly.err, /--only takes/);
  } finally { buf.close(); done(); }
});

test('--only and --file pick one channel and one Short', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['one', 'two']);
  const buf = await fakeBuffer();
  try {
    const r = await runPost(dir, ['--only', 'youtube', '--file', 'two.mp4'], withServer(buf));
    assert.equal(r.code, 0, r.err + r.out);
    assert.equal(buf.seen.posts.length, 1);
    assert.equal(buf.seen.posts[0].channelId, 'c-yt');
    assert.match(buf.seen.posts[0].metadata.youtube.title, /^two/);
  } finally { buf.close(); done(); }
});

test('Shorts are capped so a 59 s Short fits in one Buffer upload', async () => {
  const { SHORT_CAP } = await import('../lib/render.mjs');
  const rate = SHORT_CAP[SHORT_CAP.indexOf('-maxrate') + 1];
  const bits = parseFloat(rate) * 1e6 + 192e3; // video cap + AAC audio
  assert.ok(bits * 59 / 8 < 100 * 1024 * 1024, `59 s at ${rate} is over 100 MB`);
});

test('a caption error fails only that post; queue-full wording stops the run', { timeout: 60000 }, async () => {
  const { dir, done } = tempData();
  nightWith(dir, ['first', 'second']);
  const buf = await fakeBuffer({ fail: (input) => (input.channelId === 'c-tt' && input.text.startsWith('first') ? 'Text exceeds the 2200 character limit' : null) });
  try {
    const r = await runPost(dir, [], withServer(buf));
    assert.equal(r.code, 1);
    assert.equal(buf.seen.posts.length, 6, 'the second Short still went out: ' + r.out);
  } finally { buf.close(); done(); }
  const t = tempData();
  nightWith(t.dir, ['first', 'second']);
  const full = await fakeBuffer({ fail: (input) => (input.channelId === 'c-tt' ? 'Your queue is full' : null) });
  try {
    const r = await runPost(t.dir, [], withServer(full));
    assert.equal(full.seen.posts.length, 3, 'stopped after the first Short: ' + r.out);
  } finally { full.close(); t.done(); }
});
