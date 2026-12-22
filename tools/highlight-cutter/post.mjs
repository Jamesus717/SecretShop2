// Sends the Shorts a night run made to Buffer: TikTok, Instagram Reels and YouTube Shorts.
// See "Posting" in the README. A separate script from night.mjs on purpose: the night
// run itself still can't post.
//
//   node post.mjs                 drafts in Buffer (the default): a person approves them there
//   node post.mjs --live          scheduled at the next free UK time slots: goes public
//   node post.mjs --dry-run       lists what would go out, sends nothing, needs no key
//   options: --limit <n>  --only tiktok|instagram|youtube  --slots 12:00,17:00,20:00
//            --file <name.mp4>  --sample (the sample run's folder)  --drafts
//
// HC_POST in .env sets the default: drafts (default), live, or off. A flag beats it.
// Reads every night-<date>.json in <data>\night, oldest first, and skips what
// night\posted.csv says has gone out, so Shorts held back by a full queue go on a later night.

import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, stat, writeFile } from 'node:fs/promises';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const log = (s) => console.log(`[${new Date().toTimeString().slice(0, 8)}] ${s}`);
try { process.loadEnvFile(join(HERE, '.env')); } catch {}

const VALUED = new Set(['--limit', '--only', '--slots', '--file']);
const FLAGS = new Set(['--live', '--drafts', '--dry-run', '--sample']);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

async function main() {
  const bad = args.filter((a, i) => !FLAGS.has(a) && !VALUED.has(a) && !VALUED.has(args[i - 1]));
  if (bad.length || [...VALUED].some((v) => args.includes(v) && !opt(v))) throw new Error(`Bad arguments: ${bad.join(' ') || 'a flag is missing its value'}. Options: --dry-run --live --drafts --limit <n> --only <service> --slots <hh:mm,...> --file <name.mp4> --sample (see README)`);
  if (args.includes('--sample')) process.env.HC_DATA = process.env.HC_SAMPLE_DATA || join(HERE, '.sample-data');
  const B = await import('./lib/buffer.mjs');
  const { DATA, readJSON } = await import('./lib/util.mjs');

  const mode = args.includes('--live') ? 'live' : args.includes('--drafts') ? 'drafts' : (process.env.HC_POST || 'drafts').trim().toLowerCase();
  if (!['live', 'drafts', 'off'].includes(mode)) throw new Error(`HC_POST must be drafts, live or off, not "${mode}"`);
  if (mode === 'off') { log('HC_POST=off: nothing posted'); return 0; }
  const dryRun = args.includes('--dry-run');
  const only = opt('--only');
  if (only && !B.SERVICES.includes(only)) throw new Error(`--only takes ${B.SERVICES.join(', ')}`);
  const limit = opt('--limit') ? +opt('--limit') : Infinity;
  if (!(limit > 0)) throw new Error('--limit takes a number over 0');
  const slots = B.parseSlots(opt('--slots') || process.env.HC_POST_SLOTS || '12:00,17:00,20:00');

  // Everything the night runs made that came out right, oldest night first.
  const night = join(DATA, 'night');
  const reports = (await readdir(night).catch(() => [])).filter((f) => /^night-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  const seen = new Set();
  let shorts = [];
  for (const f of reports) {
    const n = await readJSON(join(night, f), {});
    for (const s of [...(n.series || []).flatMap((x) => x.shorts || []), ...(n.clips || [])]) {
      if (!s.ok || !s.file || !s.title || !s.caption || seen.has(s.file)) continue;
      seen.add(s.file);
      if (await stat(s.file).catch(() => null)) shorts.push({ file: s.file, title: s.title, caption: s.caption, clipId: s.clipId, night: n.date });
    }
  }
  if (opt('--file')) shorts = shorts.filter((s) => s.file === opt('--file') || basename(s.file) === opt('--file'));

  const done = await B.readLog();
  const touched = (file) => done.some((r) => r.file === file && !B.failed(r));
  if (dryRun) {
    const todo = shorts.filter((s) => !touched(s.file)).slice(0, limit);
    const when = mode === 'live' ? B.freeSlots(slots, B.usedSlots(done)) : null;
    for (const s of todo) log(`would post as ${mode === 'live' ? `live at ${when.next().value.toISOString()}` : 'draft'}: ${basename(s.file)}  ${s.title}`);
    log(`${todo.length} Short(s) would go out${todo.length ? '' : ' (nothing new)'}. Dry run: nothing sent.`);
    return 0;
  }

  const key = await B.apiKey();
  if (!key) { log('No BUFFER_API_KEY in .env (or "buffer": { "apiKey" } in config.json): nothing posted'); return 0; }
  const bf = B.client(key);
  const org = await bf.organization();
  const chans = (await bf.channels(org)).filter((c) => !only || c.service === only);
  if (!chans.length) throw new Error(`No connected ${only || 'TikTok / Instagram / YouTube'} channel in Buffer`);
  log(`Channels: ${chans.map((c) => `${c.service} (${c.name})`).join(', ')}. Posting as ${mode === 'live' ? 'scheduled posts (public)' : 'drafts'}.`);

  const when = B.freeSlots(slots, B.usedSlots(done));
  const lines = [];
  let sent = 0, problems = 0, full = '';
  const { markPosted } = mode === 'live' ? await import('./lib/inbox.mjs') : {};
  for (const s of shorts) {
    if (sent >= limit || full) break;
    const targets = chans.filter((c) => !B.doneOn(done, s.file, c.id));
    if (targets.length) {
      const at = targets.find((c) => B.waiting(done, c.id) >= B.QUEUE_MAX);
      if (mode === 'live' && at) { full = `${at.service} has ${B.QUEUE_MAX} posts waiting`; break; }
      let dueAt = '';
      const row = (c, extra) => ({ at: new Date().toISOString(), file: s.file, service: c.service, channel_id: c.id, channel: c.name, mode, title: s.title, due_at: dueAt, ...extra });
      const rows = [];
      let asset = null;
      try { asset = await bf.upload(org, s.file); }
      catch (e) { for (const c of targets) rows.push(row(c, { status: `failed: ${e.message}`, due_at: '' })); }
      // Take the slot only once the upload worked, so a failed file doesn't leave a gap.
      if (asset && mode === 'live') dueAt = when.next().value.toISOString();
      if (asset) for (const c of targets) {
        try {
          const p = await bf.post(B.postInput(c, s, asset, { draft: mode !== 'live', dueAt }));
          rows.push(row(c, { post_id: p.id, status: p.status || 'ok', due_at: p.dueAt || dueAt }));
        } catch (e) {
          rows.push(row(c, { status: `failed: ${e.message}`, due_at: '' }));
          // Only queue-full wording stops the run; any other error (a caption too long, say) fails just this post.
          if (/queue is full|queue limit|(scheduled )?posts? limit|too many (scheduled )?posts/i.test(e.message)) full = `${c.service}: ${e.message}`;
        }
      }
      await B.writeLog(rows);
      done.push(...rows);
      sent++;
      for (const r of rows) {
        if (B.failed(r)) problems++;
        lines.push(`- ${B.failed(r) ? '**FAILED** ' : ''}${r.service}: ${s.title}${r.due_at ? ` (${r.due_at})` : ''}${B.failed(r) ? `: ${r.status.slice(8)}` : ''}`);
        log(`${basename(s.file)} → ${r.service}: ${r.status}${r.due_at ? ` at ${r.due_at}` : ''}`);
      }
    }
    // A community clip is marked posted on the site once every channel has it scheduled.
    if (mode === 'live' && s.clipId && chans.every((c) => B.doneOn(done, s.file, c.id)) && !B.doneOn(done, s.file, 'site')) {
      const r = { at: new Date().toISOString(), file: s.file, service: 'queue', channel_id: 'site', channel: `clip ${s.clipId}`, mode, title: s.title };
      try { await markPosted(s.clipId, []); r.status = 'marked posted'; }
      catch (e) { r.status = `failed: ${e.message}`; problems++; }
      await B.writeLog([r]);
      done.push(r);
      lines.push(`- Clip #${s.clipId} ${r.status}`);
    }
  }
  const left = shorts.filter((s) => chans.some((c) => !B.doneOn(done, s.file, c.id))).length;
  if (full) { lines.push(`- Stopped: ${full}. ${left} Short(s) wait for a later run.`); log(`Stopped: ${full}. The rest wait for a later run.`); }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date());
  if (lines.length) {
    const report = join(night, `posted-${today}.md`);
    const head = `# Posted ${today} (${mode === 'live' ? 'scheduled, public' : 'drafts: approve them in Buffer'})\n\n`;
    await writeFile(report, `${head}${lines.join('\n')}\n`, { flag: 'a' });
    log(`Report: ${report}`);
  }
  log(`${sent} Short(s) sent, ${problems} problem(s), ${left} still to go.`);
  return problems ? 1 : 0;
}

main().then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(1); });
