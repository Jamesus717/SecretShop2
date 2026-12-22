# Highlight Cutter

Turns league VODs (or replays of games nobody streamed) into:

- **one YouTube video per series**, always the same length (30:00 by default), so the runtime
  never gives away whether it went to game 3. It's built from highlight clips, your Stat Designer
  cards between games, and a padding card at the end;
- **Shorts** (9:16, under a minute): one per moment you tick, with a SecretLeague header and footer.

The clips are chosen from the match data (OpenDota), not by watching the video. The app reads the
in-game clock off the VOD so it knows where each moment is, skips pauses, and lets a clip run on
while the casters are still shouting.

---

## Setup

1. **Node.js 18+**, **ffmpeg** (`winget install Gyan.FFmpeg`) and **yt-dlp**
   (`winget install yt-dlp.yt-dlp`, only needed for Twitch downloads).
2. Double-click **`launch.bat`**. It opens <http://localhost:8735/tools/highlight-cutter/>.

Everything big goes in **`D:\Videos\SecretShop`**, not in the repo:

| Folder | What's in it |
|---|---|
| `media\` | Downloaded VODs and replay recordings. **This is the bit to delete when you're done.** |
| `output\<series>\` | The rendered YouTube video, with the Shorts in `shorts\` |
| `posting\`, `music\` | Files dragged into the Post tab, and tracks for photo posts |
| `projects\`, `assets\`, `cache\` | Series setups, cards, OpenDota data and clock scans (all small) |

To use another folder, run `launch.bat "E:\Somewhere"` (or set `HC_DATA`).

### Deleting downloads
- One file: press **Delete** next to it under **Videos**. If any series use that video, it then asks
  whether to delete those too. Cancel keeps them, e.g. to download the video again and carry on.
- All of them: double-click **`delete-downloads.bat`**. It lists what it will remove and asks first.
  Rendered videos are kept.

### Deleting a series
Open it and press **Delete series** (next to **+ Add game**). Its setup and its cards go; rendered videos
and source videos are kept. A series whose video has been deleted shows **video gone** in the list.
Note that `delete-downloads.bat` doesn't ask about series, so those ones will show **video gone** afterwards.

---

## Making a series video

**From schedule…** (next to **+ New**) makes a whole match night's series at once. Pick the night and
it lists every series played, with its games' match ids in the order played (from the site's match
cache), and the division, format and caster (from the scheduling sheet). Untick any you don't want,
fix a title if needed, and press **Create ticked series**. Each game's match data is fetched straight
away. Series that already exist are unticked and linked. Then carry on from step 1 for the videos.
Only playoff games are in the cache, so group-stage series are still made by hand. If a game is
missing, Imprint didn't parse it: add it with **+ Add game**.

**Not cast live:** games nobody streamed are ticked *Not cast live* (the schedule view pre-ticks them
when the sheet has no caster and no stream link). They show **to record** in the series list until
they have a video, and their **Record replay…** button is highlighted (see *Games that weren't
streamed* below). The tick is on each game card too.

1. **Get the video.** Paste a Twitch VOD link under **Videos** and press **Download**, or put your own
   file in `D:\Videos\SecretShop\media`. Then press **Scan**. That reads the clock and caster volume
   and takes a few minutes for a 2-hour VOD, mostly reading from disk.
2. **New series** → **+ Add game** for each game. Paste the **match id** (the league page and Imprint
   have them), and pick the video it was played in. One VOD can hold several games: the app works
   out which game is which from the game length. The badge turns green: *synced: VOD 19:56 → 51:40*.
3. **Review the clips.** Each moment has a score. The best fights are ticked for **YT** up to the length
   budget (target ÷ games in the series, at least 2 for a Bo3), and the 3 best fights per game,
   the game-winning one included, are ticked **Short**. Change any of the ticks. Press **▶** to preview.
   **−3 / +3** move a clip's start or end. Clip ends stretch while the casters are still loud, unless you
   trim the end yourself. The gold blocks on the timeline are the ticked clips.

   **✎ Short** on a moment opens it in the Short editor, to fine-tune a cool one. You get the framing,
   the **Left / right** slider, the text, team/crest/division options, and a trim with −1/+1 and
   **= playhead** for the start and end. **Use this frame for the thumbnail** picks the cover frame, and
   **Render this Short** renders just that one. Everything is saved on the moment, so **Render Shorts**
   uses it too. Moments you haven't touched keep following the series' banner and framing. A
   fine-tuned moment's button is green. **Reset to series defaults** undoes the fine-tuning; the trim stays.
   **+ Draft** adds a 30s clip of the finished draft screen, the one with all ten heroes up, which
   goes straight after the game's title card. The draft has no game clock, so its spot is guessed from
   where the clock starts. On our broadcasts that's about 2 minutes earlier. If the guess is off, see below.
   **+ Custom moment** opens the video: scrub to the bit you want, press **Mark in** and **Mark out**,
   name it and press **Add moment**. To fix a clip, press **▶** on it, re-mark, and press
   **Update moment** (custom ones) or **Save my version** (auto ones; the auto clip is unticked so
   nothing plays twice). Draft and custom moments play exactly as marked, with no caster stretch.
   They survive **Reload match** and **Auto-pick again**. They're stored as VOD times, so if you switch a
   game to a different video, mark them again.
4. **Cards.** Export from the Stat Designer in **16:9** and drop the PNGs in: a VS card as the intro,
   the Result card after each game, and so on. Empty "before game" slots get an auto **GAME 1** title
   card, and the padding card is drawn automatically too.
5. **Render.** The line above the buttons shows how long the highlights are and how much padding gets
   added. **Render YouTube video** / **Render Shorts** → files appear in `output\`.

**Shorts framing:** *Close* is taller than square (fight biggest, crops into the hero bar and HUD sides),
*Tight* is a square crop (the size big tournaments' Shorts use; loses the minimap), *Zoom* trims the side
HUD, *Full* keeps the whole frame small. The closer the framing, the smaller the header and footer bands. **Preview a Short overlay** shows the header/footer art.

### How clips are chosen
`lib/moments.mjs` groups kills less than 20s apart into one moment and scores it. Kills, extra kills in
a fight, multi-kills, Roshan, Aegis steals, barracks, comebacks against a 5k+ gold deficit and the
final push all add points, and anything after 30:00 counts a bit more. The weights are at the top of
that file. Only real fights are auto-ticked: 3+ kills (or an Aegis steal), plus the game-winning push.
Lone pick-offs, 2-kill skirmishes, and a Roshan or barracks with nobody dying stay in the list for
ticking by hand. Moments that share footage are never both ticked. Each clip starts 8–12s before the
first kill (enough to see the fight start, not the walk there).

**Caster hype** moments (purple on the timeline) come from the scan's audio instead: a loud stretch of
casting with no kill moment near it, from 10 minutes before the horn to 2 minutes after the ancient. The
label says where it is: *Draft / pre-game*, *Pause*, *Post-game*, or *Close call (no kills)*. On our VODs
the in-game ones are mostly fights where nobody died: escapes, big stuns. Banter and draft reactions are
the ones outside the game clock. They're never auto-ticked; tick the good ones. They need the game synced,
so they appear when you pick the video, and **Reload match** refreshes them after a rescan. Like
custom moments they play exactly as found, with no caster stretch. The detector is `findHype()` in
`lib/audio.mjs`.

### If a game won't sync
- *video not scanned yet*: press **Scan** next to the video.
- *No game in this video is 34:53 long (found …)*: compare with the lengths it found. If they're quite
  different, the match id is probably for a different game, or the VOD cuts off before the ancient falls.
- If the games it found **all stop at the same time** (e.g. *found 29:58, 29:59*), the clock reader is
  losing the clock there: it didn't recognise one of the digits on this stream (in October 2026 it was the
  3 in 30:00). Teach it this VOD's digits, then press **Rescan**:
  1. Pick a stretch of gameplay with no pause where the missing digit shows (e.g. 30:00–33:30). Note
     the VOD time (in seconds) where the clock shows a whole time. A fraction of a second after the
     clock ticks over is best.
  2. Run `node lib/clock.mjs calibrate <video> <vodSeconds> <clockSeconds> <length>`. For example,
     `… 3082.15 1800 210` means "at 3082.15s the clock shows 30:00, read 210s from there".
  3. It *adds* the new digit shapes to `lib/clock-templates.json`, keeping the old ones, so commit
     that file.

### If OpenDota hasn't parsed a match
Loading the game asks OpenDota to parse it; try again a few minutes later. Valve deletes replays after
about two weeks, so load each match soon after it's played.

---

## Submitted clips → Shorts

For clips people send in, with no match id needed:

1. Get the clip into **Videos**: paste the Twitch clip link and press **Download**, or copy the file into
   `D:\Videos\SecretShop\media` and reload the page.
2. Press **Make Short** next to it. The left side shows a live 9:16 preview.
3. Pick the **framing**: *Close*, *Tight*, *Zoom* or *Full frame*. If the action is off-centre, use the
   **Left / right** slider.
4. Type the **small line**, **big line** and **footer** if you want them. Any of them can be blank.
5. Optionally **trim**: play the clip and press **= playhead** for the start and end.
6. **Export Short**. The file goes to `output\clips\`.

Each clip remembers its settings in your browser, so you can come back and export it again.

### Banners and team crests
The header and footer on every Short come from a **banner preset**. **Shorts banners** in the sidebar
opens the editor, with a live preview over a real gameplay frame. A preset is:
- **Small line, big line, footer**, with placeholders: `{teamA}` `{teamB}`, `{moment}` and `{game}` (series
  Shorts), and `{league}`. A part between ` · ` whose placeholder is empty is left out, so
  `{league} · GAME {game}` on a submitted clip is just `SECRETLEAGUE`.
- **SecretLeague logo** on or off.
- **Division badge**: a pill in the division's colour (upper gold, mid teal, lower red, same as the site)
  under the header, under the logos on thumbnails, and under the teams on game title cards. There's also
  a `{division}` placeholder ("Upper Division"). Each series picks its division under **Render**. It's
  guessed from the series title ("… - Upper Div") until you change it. Clips have their own
  **Division** choice in the Text card.
- **Team crests**: beside the league logo, either side of the small line, either side of the footer, or off.
  Thumbnails put them beside the top logo. They come from the website (the captain's uploaded logo, then
  `assets/teaminfoimgs/`), so adding a crest to the site adds it here.

Presets are saved in `D:\Videos\SecretShop\banners.json`. Before you save any, *Series* and
*Community clip* are built in.
- **Series:** pick the preset under **Render** (*Shorts banner*). The game title cards get the crests too,
  unless the preset has them off. The **Crests** line shows which team got which crest. If a team's
  name in the match data doesn't find one, type its name as registered on the site in the box there.
- **Submitted clips:** choose a **Preset** in the Text card (it keeps your own big line), and type
  **Team A / Team B** to get their crests.

### Captions
Most people scroll with the sound off, so Shorts can have the casters' words burned in, a few words at
a time, on the gameplay just above the hero's ability bar, so they sit right under the fight. (If the
broadcast HUD changes, `HUD_TOP` in `lib/captions.mjs` is where they end, in 1080p source pixels.) Tick **Captions on Shorts** under
**Render** for a series, or **Captions** next to **Export Short** for a submitted clip. A Short with
captions gets a matching `.srt` next to it, which YouTube also takes as a subtitle file.
To turn them on or off for one Short in a series, use the **Captions** tick in its Short editor (**✎ Short**).
Until you change it there, a Short follows the series' setting. **Reset to series defaults** leaves it alone.

It uses Whisper, which ffmpeg 8+ has built in. One-off setup: download a model from
<https://huggingface.co/ggerganov/whisper.cpp/tree/main>, ideally `ggml-small.en.bin` (~470 MB; `ggml-base.en.bin`
is ~150 MB, quicker and rougher), into `D:\Videos\SecretShop\models`. The Status box shows which model it found.
To use one elsewhere, put `{ "whisper": { "model": "C:\\path\\ggml-small.en.bin" } }` in `config.json`.
Whisper gets player and hero names wrong sometimes, so watch a captioned Short before posting it.
Each clip's audio is transcribed from the source video first, and the captions are burned in by the
same encode that makes the Short, so captions add a quick audio pass rather than a second render.

### Thumbnails
Each Short can have a matching 1080×1920 JPG: a darkened frame with the **big line** huge in the middle.
- **Automatic:** every Short gets one, from about 70% of the way through the clip (usually the payoff),
  saved next to it (same name, `.jpg`; `…-thumb.jpg` for submitted clips). With no big line typed, it
  uses the Short's header and footer instead of the big text.
- **Picking the frame, submitted clips:** switch the preview to **Thumbnail**, pause on the frame you
  want, press **Export thumbnail**, then export the Short. A picked thumbnail is kept on later exports;
  an automatic one is made again from the new trim.
- **Picking the frame, series Shorts:** **Use this frame for the thumbnail** in the Short editor.

The thumbnail is also the Short's first three frames (a 1/20s blink). Discord and most chat apps show a
video's first frame as its preview, and clips fade in from black, so without it the preview is a black
box.

### Loudness
Every clip is levelled to -14 LUFS (true peak -1.5 dB), the level YouTube, TikTok and Instagram play
everything at, so quiet build-ups and screaming casters come out at one volume. It's done in the same
encode (`LOUDNORM` in `lib/render.mjs`; `cutSegment(…, loudnorm: false)` turns it off).

---

## Posting (TikTok, Instagram, YouTube Shorts)

**Post to TikTok / Instagram / Shorts** at the top of the sidebar opens the Post tab. It posts through
[Buffer](https://publish.buffer.com). X is still done by hand: **Copy caption**, then drag the file in.

1. **Pick what to post.** Rendered Shorts and clips are already listed (or press **Post…** next to one
   after rendering). Drag in anything else: photos (jpg, png, webp) or videos (mp4, mov). Pick one video,
   or up to ten photos.
2. **Caption, hashtags, title.** Hashtags are remembered. YouTube needs a title; blank uses the caption's
   first line. Picking a series Short fills the title and caption from its match data (moment, teams,
   game, division; `lib/postcopy.mjs`). Check them, edit if you like, and send. Anything you've typed
   is never replaced.
3. **Tick the platforms** (the channels connected in Buffer), choose **when**, and press **Send to Buffer**.
   The list at the bottom is read back from Buffer: what's queued, what went out, and any errors.
   Queued posts can be deleted there.

**Cover frame:** Buffer can't take a separate cover image, only a time in the video, and only TikTok and
Instagram use it. Shorts made here start on their thumbnail, so the default (*first frame*) is the
designed thumbnail. For anything else, pause the preview on a good frame and press **Use the frame
showing**. A video that starts on black gets a warning. YouTube picks its own; change it in the YouTube app.

### Photos and sound
Buffer can't attach a sound to a post through its API, on any platform. For photos you choose:
- **Pick one in the app.** The post goes to Buffer as a *reminder*: at the time, Buffer pings your phone
  (Buffer mobile app needed), and you post it from TikTok/Instagram with a trending sound. The "sound to
  use" note shows on the Instagram reminder.
- **Our track.** The photos become a short 9:16 video (slow push-in, blurred fill) with a track from
  `D:\Videos\SecretShop\music`, and it posts automatically. Drag music files into the Post tab to add them.
  Only use music you have the rights to: claimed tracks get muted.
- **No sound.** Photos post automatically as photos.

YouTube only takes video, so photos always reach it as that short video. PNGs are converted to JPEG
first (Instagram and TikTok only accept JPEG through their APIs).

### One-off setup
Buffer has no upload: it fetches each file from a **public link**, which has to stay up until the post
goes out. So files are first copied to a Cloudflare R2 bucket (free tier: 10 GB, no egress fees).

1. **Buffer key:** publish.buffer.com → Settings → API. Connect TikTok, Instagram and YouTube as channels.
2. **R2:** Cloudflare dashboard → R2 → *Create bucket* (e.g. `secretshop-social`). In the bucket's
   *Settings*, turn on the **Public Development URL** (`https://pub-….r2.dev`). Then R2 → *Manage API
   tokens* → *Create API token* with **Object Read & Write** on that bucket only. It shows an access key
   id, a secret and the S3 endpoint.
3. Put them in `D:\Videos\SecretShop\config.json`, which is outside the repo, so the keys are never
   committed:
   ```json
   {
     "buffer": { "apiKey": "…" },
     "storage": {
       "endpoint": "https://<account id>.r2.cloudflarestorage.com",
       "bucket": "secretshop-social",
       "accessKeyId": "…",
       "secretAccessKey": "…",
       "publicUrl": "https://pub-….r2.dev"
     }
   }
   ```
   Keep any `"obs"` settings already in there. Restart `launch.bat`. The Post tab's status line should
   go green.

Files go to `social/<year-month>/` in the bucket and are never uploaded twice. They aren't deleted
automatically: once the posts are out, the bucket can be emptied from the Cloudflare dashboard.

---

## Games that weren't streamed (experimental)

**Record replay…** plays the replay in Dota and records just the ticked clips with OBS. The recording
then goes through the same scan and render as a VOD. It has no casters, but the same highlights.

One-off setup:
1. Steam → Dota 2 → Properties → Launch options: `-netconport 2121`
2. OBS → Tools → **WebSocket Server Settings** → enable (port 4455). If you keep authentication on, put
   the password in `D:\Videos\SecretShop\config.json`:
   `{ "obs": { "password": "…" } }`
3. In OBS, have a scene showing Dota (Game Capture), at 1920×1080 output, recording to MP4 or MKV.

Then start Dota, load the match in the cutter, tick the clips, and press **Record replay…**. The app
downloads the replay, starts it in Dota, jumps to each clip by reading the HUD clock from OBS
screenshots, and pauses the recording between clips. Set the replay camera to **Directed** before you
start, and leave Dota and OBS alone until it's done.

---

## Speed

Renders use NVENC on NVIDIA cards. ffmpeg 9 needs **NVIDIA driver 610 or newer**; with an older
driver it falls back to the CPU (x264). That works, just slower. A 30-minute series video takes
around 5–10 minutes either way. The Status box says which one it's using.

---

## The night run (no page open)

`node night.mjs` makes a night's Shorts without the page, and a report to check in the morning. **It never posts.**
Post from the Post tab once you've looked.

```
node tools/highlight-cutter/night.mjs [--date 2026-11-02] [--dry-run] [--no-schedule] [--no-inbox] [--delete-vods]
node tools/highlight-cutter/night.mjs mark-posted <clip id> <post url>
```

- **Series** come from last night's games on the site (match cache + scheduling sheet, playoffs only), plus
  `<data>\night\queue.json`: `{ "series": [{ "title": "A vs B - Upper Div", "vod": "<link or file>", "matchIds": ["9023460123"], "division": "upper", "bestOf": 3 }] }`.
  The sheet's stream link only counts if it points at one video (Twitch `/videos/…`, YouTube watch/live). Without a VOD the series is reported and tried again tomorrow.
- **Per series:** check OpenDota has parsed every game (if not, it asks for a parse and retries next night, giving up after 14 days) → download the VOD → scan → pick moments → draw overlays with ffmpeg (`lib/overlay.mjs`; any overlay the page already drew is used instead) → render each Short on its own, so one failure doesn't lose the rest.
- **Queue clips:** approved clips are read from the site (`"clips": { "token": "…" }` in `config.json`, or `CLIPS_BOT_TOKEN`), rendered with the Community clip banner, and left for you. Portrait clips are refused (frame them by hand). Nothing is marked posted until you run `mark-posted`.
- **Output:** `<data>\night\night-<date>.md` (and `.json`) lists every Short with its suggested title and caption, and anything that went wrong. `state.json` remembers what's done.
- `--dry-run` makes no network calls and no files except its report. For a series whose match data is already cached, it lists the Shorts it would render, with their titles. `--delete-vods` removes only VODs this run downloaded, once every series using them is done.
- **Safety:** `night.mjs` doesn't import the posting code, and refuses Buffer, R2 and any write except OpenDota's parse request.
- **Schedule:** Windows Task Scheduler, daily 02:00, "wake the computer". `night-task.xml` is a ready template (edit the two `C:\PATH\TO\SecretShop2` paths, then `schtasks /Create /TN "SecretLeague night run" /XML night-task.xml`); it runs `night.bat`, which sets `HC_DATA` and logs to `<data folder>\night\last-run.log`. ffmpeg and yt-dlp must be on the PATH of the account the task runs as. Nothing registers it for you.
- **Settings** can go in `tools/highlight-cutter/.env` (gitignored; copy `.env.example`). Keys and tokens only ever go there or in `<data>\config.json`, never in the repo: it's public.
- **Tests:** `node --test "tools/highlight-cutter/test/*.test.mjs"` (or `npm test` in this folder; needs ffmpeg; generates its own tiny videos, no network). Not covered: real VOD download, the real Buffer and R2 (`post.mjs` is tested against a fake Buffer).

### Trying it on one series (the sample)

`sample.json` is one known series: game 2 of FarmVille vs CATWICE, 30 Sep (match `9023604453`). The sample run does the whole night on it, into `tools/highlight-cutter\.sample-data\` (gitignored), never the real data folder:

```
node tools/highlight-cutter/night.mjs --sample --dry-run
set HC_SAMPLE_SOURCE=C:\Users\james\Videos\SecretShop\media\4LgurnKiJKQ.mp4
node tools/highlight-cutter/night.mjs --sample
```

- **Dry run:** no network and no VOD. It uses the mock match in `mock-data/opendota/` and lists the 3 Shorts it would make.
- **Real run:** fetches the match from OpenDota → cuts `section` (seconds) out of `HC_SAMPLE_SOURCE` (the full VOD file, or a link, of which yt-dlp downloads only that part) → scans → picks moments → overlays → renders the Shorts → `.sample-data\night\night-2026-09-30.md`. The cut is about 1.4 GB and is refused over 2.2 GB. It's kept, so later runs go straight to the scan. Each run renders again (it clears the sample's state first).
- Set `HC_WHISPER_MODEL` to a `ggml-*.bin` for captions. Nothing is posted: the Shorts wait in `.sample-data\output\` for a look.

## Posting the night's Shorts (post.mjs)

`post.mjs` sends the Shorts the night runs made to TikTok, Instagram Reels and YouTube Shorts through
Buffer. It uses Buffer's own upload service, so it **doesn't need R2**. `night.bat` runs it after each night.

```
node tools/highlight-cutter/post.mjs --dry-run        # what would go out; sends nothing, needs no key
node tools/highlight-cutter/post.mjs --limit 1        # 1 Short as DRAFTS on every channel (the default)
node tools/highlight-cutter/post.mjs --live           # scheduled at the next free UK slots: goes public
node tools/highlight-cutter/post.mjs --sample --limit 1   # the sample run's Shorts, from .sample-data
```

- **Key:** `BUFFER_API_KEY` in `.env` (Buffer → Settings → API; give it the post scopes plus **assets:write** and **assets:read**). A 403 on upload means those scopes are missing. No key = nothing sent, and the night still runs.
- **Drafts or live:** `HC_POST` in `.env` is `drafts` (default: they wait in Buffer for a person to approve), `live` or `off`. `--live` / `--drafts` beat it for one run.
- **What it posts:** every Short in `<data>\night\night-<date>.json` that came out right (not the `**CHECK**` ones), oldest night first. Titles and captions come from the report (`lib/postcopy.mjs`). YouTube gets the title + Gaming category; Instagram goes out as a Reel shared to the feed; TikTok and Instagram get the caption plus hashtags. The cover is the Short's first frame, its thumbnail.
- **Slots (live):** 12:00, 17:00 and 20:00 UK time (`HC_POST_SLOTS` / `--slots`), the same slot on every channel, never under 20 minutes away, never a slot already taken.
- **The log:** `<data>\night\posted.csv`, one row per Short per channel. A Short never goes to a channel twice (a draft counts). If one channel fails, the next run tries only that one. `posted-<date>.md` lists each run's posts.
- **Buffer's free plan** allows 10 scheduled posts per channel at a time (`HC_BUFFER_MAX`). When a channel is full the rest wait for the next run, so a backlog drains over a few nights.
- **Queue clips** are marked posted on the site only in live mode, once every channel has them. Drafts never mark anything.
- **Size:** Buffer takes up to 100 MB in one upload, so Shorts are encoded at no more than 12 Mbit/s (`SHORT_CAP` in `lib/render.mjs`). A 59 s Short comes out at about 90 MB at most. A bigger file fails with a clear message and nothing gets posted.
- `--only youtube` posts to one service, `--file <name>.mp4` posts one Short.
- First time: `--dry-run`, then `--limit 1` (drafts), check them on all 3 channels in Buffer, then one `--live --limit 1`, then set `HC_POST=live` if the morning check isn't wanted any more.
