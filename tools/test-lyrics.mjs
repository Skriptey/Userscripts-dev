// Offline tests for the lyrics code in scripts/deezer/deezer.user.js (word/line/static
// lyrics, internal-data layer) and scripts/tidal/tidal.user.js (LRC parser, lyrics
// requests, session-capture hook).
// Run: node tools/test-lyrics.mjs   (or: npm test)
//
// WHY THIS FILE EXISTS: the userscripts ship verbatim with no build step, so there
// is nothing to `import`. Instead of copying the functions into the test (which would
// test a copy that can drift), this file reads the real userscript, cuts out the
// named top-level pieces it needs, and runs THOSE. A rename or a deleted helper in
// the script therefore fails here loudly.
//
// All lyrics below are MADE UP (never real lyrics — copyright). Dependency-free:
// Node built-ins only. Needs the `unzip` command for the ZIP integrity check; if it
// is missing that one check is skipped with a notice.
// SPDX-License-Identifier: GPL-3.0-or-later

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEEZER_PATH = join(ROOT, 'scripts/deezer/deezer.user.js');
const TIDAL_PATH = join(ROOT, 'scripts/tidal/tidal.user.js');
const SRC = readFileSync(DEEZER_PATH, 'utf8');
const LINES = SRC.split('\n');
const TIDAL_SRC = readFileSync(TIDAL_PATH, 'utf8');
const TIDAL_LINES = TIDAL_SRC.split('\n');

// ---------------------------------------------------------------------------
//  Extraction: cut a top-level (2-space indented) declaration out of the IIFE.
// ---------------------------------------------------------------------------

/** Return the source text of the top-level declaration called `name`
 *  (function, async function, const or let). Fails loudly when it is missing. */
function extract(name, lines = LINES) {
  const re = new RegExp(
    `^  (?:async function ${name}\\(|function ${name}\\(|(?:const|let) ${name}\\b)`,
  );
  const start = lines.findIndex((l) => re.test(l));
  assert.ok(start >= 0, `declaration not found in userscript: ${name}`);
  const first = lines[start];
  const blockStyle = /^ {2}(?:async )?function /.test(first) || /[{([]\s*$/.test(first);
  for (let j = start; j < lines.length; j++) {
    const l = lines[j];
    if (blockStyle) {
      if (j > start && /^ {2}(?:\}|\};|\}\)\(\);|\]\);|\];)$/.test(l))
        return lines.slice(start, j + 1).join('\n');
    } else if (/;\s*(\/\/.*)?$/.test(l) && (j === start || /^ {4}/.test(l))) {
      return lines.slice(start, j + 1).join('\n');
    }
  }
  throw new Error(`end of declaration not found: ${name}`);
}

/** Build a sandbox from the named pieces. `env` supplies the page-side things the
 *  pieces use (settings, fetchJson, …); `exports` lists the names to hand back. */
function load(names, exports, env = {}, lines = LINES) {
  const body = names.map((n) => extract(n, lines)).join('\n\n');
  const keys = Object.keys(env);
  const fn = new Function(...keys, `${body}\nreturn { ${exports.join(', ')} };`);
  return fn(...keys.map((k) => env[k]));
}

const LYRIC_FILES = [
  'CRC_TABLE',
  'crc32',
  'buildStoreZip',
  'secToLrc',
  'lyricsToWordLrc',
  'lyricsToLineLrc',
  'lyricsToPlain',
  'safeName',
  'lyricsFileStem',
  'TIER_RANK',
];
const LYRIC_PARSE = ['LYRICS_SLACK_SEC', 'msToSec', 'timingOverruns', 'parseDeezerLyrics'];

// ---------------------------------------------------------------------------
//  Tiny test runner
// ---------------------------------------------------------------------------

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------------------------------------------------------------------------
//  Made-up sample data (times in milliseconds, like Deezer's reply)
// ---------------------------------------------------------------------------

const WORD_LINES = [
  {
    start: 12340,
    end: 14000,
    words: [
      { start: 12340, end: 12800, word: 'Blue' },
      { start: 12800, end: 13100, word: '' }, // empty word → dropped
      { start: 13100, end: 14000, word: ' lanterns ' }, // padded → trimmed
    ],
  },
  { start: 15000, end: 15500, words: [{ start: 15000, end: 15500, word: 'Hum' }] },
  { start: 16000, end: 17000, words: [{ start: 16000, end: 17000, word: '   ' }] }, // all empty → line dropped
];
const SYNC_LINES = [
  { lrcTimestamp: '[00:20.00]', line: 'Second made-up line', milliseconds: 20000, duration: 2000 },
  {
    lrcTimestamp: '[00:12.34]',
    line: 'First made-up line',
    milliseconds: '12340',
    duration: '1500',
  },
  { lrcTimestamp: '[00:30.00]', line: '   ', milliseconds: 30000, duration: 1000 }, // blank → dropped
];
const RAW = {
  id: '1',
  text: 'First made-up line\r\nSecond made-up line\r\n',
  synchronizedLines: SYNC_LINES,
  synchronizedWordByWordLines: WORD_LINES,
};

// ---------------------------------------------------------------------------
//  Parsers and writers
// ---------------------------------------------------------------------------

test('word tier: spaces added between words, empties dropped, A2 LRC format', () => {
  const { parseDeezerLyrics, lyricsToWordLrc } = load(
    [...LYRIC_FILES, ...LYRIC_PARSE],
    ['parseDeezerLyrics', 'lyricsToWordLrc'],
  );
  const parsed = parseDeezerLyrics(RAW, 200);
  assert.ok(parsed.word);
  assert.equal(parsed.word.lines.length, 2);
  assert.equal(
    lyricsToWordLrc(parsed.word),
    '[00:12.34]<00:12.34>Blue <00:13.10>lanterns\n[00:15.00]<00:15.00>Hum',
  );
});

test('line tier: sorted by time, blank lines dropped, uses milliseconds + duration', () => {
  const { parseDeezerLyrics, lyricsToLineLrc } = load(
    [...LYRIC_FILES, ...LYRIC_PARSE],
    ['parseDeezerLyrics', 'lyricsToLineLrc'],
  );
  const parsed = parseDeezerLyrics(RAW, 200);
  assert.equal(
    lyricsToLineLrc(parsed.line),
    '[00:12.34]First made-up line\n[00:20.00]Second made-up line',
  );
  assert.equal(parsed.line.lines[0].end, 12.34 + 1.5);
});

test('static tier: text split on CRLF; falls back to timed text when text is missing', () => {
  const { parseDeezerLyrics, lyricsToPlain } = load(
    [...LYRIC_FILES, ...LYRIC_PARSE],
    ['parseDeezerLyrics', 'lyricsToPlain'],
  );
  assert.equal(
    lyricsToPlain(parseDeezerLyrics(RAW, 200).static),
    'First made-up line\nSecond made-up line',
  );
  const noText = { ...RAW, text: null };
  assert.equal(
    lyricsToPlain(parseDeezerLyrics(noText, 200).static),
    'First made-up line\nSecond made-up line',
  );
});

test('timing that runs past the track length drops that tier (word → line → static)', () => {
  const { parseDeezerLyrics } = load(LYRIC_PARSE.concat(LYRIC_FILES), ['parseDeezerLyrics']);
  // Track is 10 s long; the word timing ends at 15.5 s and the lines at 22 s.
  const parsed = parseDeezerLyrics(RAW, 10);
  assert.equal(parsed.word, null);
  assert.equal(parsed.line, null);
  assert.ok(parsed.static, 'static text is never dropped');
  // Within 2 s of the end is still fine.
  assert.ok(parseDeezerLyrics(RAW, 21).line);
  // Unknown length (0) disables the check.
  assert.ok(parseDeezerLyrics(RAW, 0).word);
});

test('null / empty lyrics give no tiers', () => {
  const { parseDeezerLyrics } = load(LYRIC_PARSE.concat(LYRIC_FILES), ['parseDeezerLyrics']);
  assert.deepEqual(parseDeezerLyrics(null, 100), { word: null, line: null, static: null });
  assert.deepEqual(parseDeezerLyrics({ text: '', synchronizedLines: [] }, 100), {
    word: null,
    line: null,
    static: null,
  });
});

test('file stem and timestamps', () => {
  const { lyricsFileStem, secToLrc } = load(LYRIC_FILES, ['lyricsFileStem', 'secToLrc']);
  assert.equal(lyricsFileStem({ disc: 2, track: 3, name: 'A/B: C' }), '2 - 03 - A_B_ C');
  assert.equal(secToLrc(63.48), '[01:03.48]');
});

// ---------------------------------------------------------------------------
//  Token + request logic with a fake fetchJson
// ---------------------------------------------------------------------------

const LYRICS_NAMES = [
  'AUTH_RENEW_URL',
  'AUTH_ANON_URL',
  'PIPE_URL',
  'JWT_TTL_MS',
  'LYRICS_QUERY',
  'jwtState',
  'jwtInflight',
  'mintJwt',
  'getLyricsJwt',
  'graphqlErrorTypes',
  'fetchDeezerLyrics',
];

/** Fake network. `script.renew` / `script.anon` / `script.pipe` are functions. */
function lyricsEnv(script, settings = { lyricsAnonymous: false }) {
  const calls = [];
  const fetchJson = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.includes('login/renew')) return script.renew(init);
    if (url.includes('login/anonymous')) return script.anon(init);
    if (url.startsWith('https://pipe.deezer.com')) return script.pipe(init, calls);
    throw new Error(`unexpected url ${url}`);
  };
  const mod = load(LYRICS_NAMES, ['fetchDeezerLyrics', 'getLyricsJwt'], {
    fetchJson,
    settings,
    console: { log() {}, warn() {} },
  });
  return { ...mod, calls };
}
const bearer = (init) => init.headers.Authorization;

test('lyrics request: uses the login token and the GraphQL shape', async () => {
  const env = lyricsEnv({
    renew: () => ({ jwt: 'tok-1' }),
    pipe: () => ({ data: { track: { lyrics: { text: 'x' } } } }),
  });
  const r = await env.fetchDeezerLyrics(42);
  assert.equal(r.text, 'x');
  const pipe = env.calls.find((c) => c.url.includes('pipe.deezer.com'));
  assert.equal(bearer(pipe.init), 'Bearer tok-1');
  const body = JSON.parse(pipe.init.body);
  assert.equal(body.operationName, 'GetLyrics');
  assert.equal(body.variables.trackId, '42', 'track id is sent as a string');
  assert.equal(pipe.init.credentials, 'omit');
  const renew = env.calls.find((c) => c.url.includes('login/renew'));
  assert.equal(renew.init.credentials, 'include');
});

test('lyrics request: expired token is replaced once and retried once', async () => {
  let n = 0;
  const env = lyricsEnv({
    renew: () => ({ jwt: `tok-${++n}` }),
    pipe: (init) =>
      bearer(init) === 'Bearer tok-1'
        ? { errors: [{ message: 'x', extensions: { type: 'JwtTokenExpiredError' } }] }
        : { data: { track: { lyrics: { text: 'ok' } } } },
  });
  assert.equal((await env.fetchDeezerLyrics(1)).text, 'ok');
  assert.equal(n, 2, 'exactly one replacement token');
});

test('lyrics request: a second expiry does not loop', async () => {
  const env = lyricsEnv({
    renew: () => ({ jwt: 'tok' + Math.random() }),
    pipe: () => ({ errors: [{ type: 'JwtTokenInvalidError' }] }),
  });
  await assert.rejects(() => env.fetchDeezerLyrics(1), /token rejected/);
  assert.equal(env.calls.filter((c) => c.url.includes('pipe.deezer.com')).length, 2);
});

test('lyrics request: HTTP 401 also gets one retry; 429 is passed on with its status', async () => {
  let n = 0;
  const env = lyricsEnv({
    renew: () => ({ jwt: `t${++n}` }),
    pipe: (init) => {
      if (bearer(init) === 'Bearer t1') throw Object.assign(new Error('HTTP 401'), { status: 401 });
      throw Object.assign(new Error('HTTP 429'), { status: 429 });
    },
  });
  await assert.rejects(
    () => env.fetchDeezerLyrics(1),
    (err) => err.status === 429,
  );
});

test('lyrics request: "no lyrics" error types (either location) return null', async () => {
  for (const errors of [
    [{ type: 'LyricsNotFoundError' }],
    [{ extensions: { type: 'TrackNotFoundError' } }],
  ]) {
    const env = lyricsEnv({ renew: () => ({ jwt: 't' }), pipe: () => ({ errors }) });
    assert.equal(await env.fetchDeezerLyrics(1), null);
  }
  const env = lyricsEnv({
    renew: () => ({ jwt: 't' }),
    pipe: () => ({ data: { track: { lyrics: null } } }),
  });
  assert.equal(await env.fetchDeezerLyrics(1), null);
});

test('lyrics request: an unknown GraphQL error is a real error', async () => {
  const env = lyricsEnv({
    renew: () => ({ jwt: 't' }),
    pipe: () => ({ errors: [{ type: 'SomethingNewError', message: 'boom' }] }),
  });
  await assert.rejects(() => env.fetchDeezerLyrics(1), /SomethingNewError/);
});

test('token: logged out + anonymous OFF fails with status "login", anon route not called', async () => {
  const env = lyricsEnv({
    renew: () => {
      throw Object.assign(new Error('HTTP 401'), { status: 401 });
    },
    anon: () => ({ jwt: 'anon' }),
    pipe: () => ({}),
  });
  await assert.rejects(
    () => env.getLyricsJwt(),
    (err) => err.status === 'login',
  );
  assert.equal(
    env.calls.some((c) => c.url.includes('anonymous')),
    false,
  );
});

test('token: anonymous ON falls back to the anonymous token; concurrent callers share one request', async () => {
  const env = lyricsEnv(
    {
      renew: () => ({}), // logged out: no jwt
      anon: () => ({ jwt: 'anon-tok' }),
      pipe: () => ({}),
    },
    { lyricsAnonymous: true },
  );
  const toks = await Promise.all([env.getLyricsJwt(), env.getLyricsJwt(), env.getLyricsJwt()]);
  assert.deepEqual(toks, ['anon-tok', 'anon-tok', 'anon-tok']);
  assert.equal(env.calls.filter((c) => c.url.includes('anonymous')).length, 1);
});

// ---------------------------------------------------------------------------
//  trackLyrics: tier fallback
// ---------------------------------------------------------------------------

test('trackLyrics: word → line → static fallback and raw json option', async () => {
  const build = (raw, settings = { lyricsRawJson: false }) =>
    load([...LYRIC_FILES, ...LYRIC_PARSE, 'trackLyrics'], ['trackLyrics'], {
      fetchDeezerLyrics: async () => raw,
      settings,
    }).trackLyrics;
  const t = { id: 1, duration: 200 };

  const word = await build(RAW, { lyricsRawJson: true })(t, 'word');
  assert.equal(word.kind, 'word');
  assert.equal(word.ext, 'lrc');
  assert.ok(Array.isArray(word.rawWords));
  assert.equal((await build(RAW)(t, 'word')).rawWords, null, 'raw json is opt-in');

  const noWords = { ...RAW, synchronizedWordByWordLines: null };
  assert.equal((await build(noWords)(t, 'word')).kind, 'line');
  assert.equal((await build(RAW)(t, 'line')).kind, 'line');

  const textOnly = { text: 'Only made-up text' };
  const st = await build(textOnly)(t, 'word');
  assert.deepEqual([st.kind, st.ext, st.text], ['static', 'txt', 'Only made-up text']);
  assert.equal((await build(RAW)(t, 'static')).kind, 'static');

  assert.equal(await build(null)(t, 'word'), null);
});

// ---------------------------------------------------------------------------
//  gw-light layer
// ---------------------------------------------------------------------------

const GW_NAMES = [
  'GW_URL',
  'GW_METHODS',
  'gwToken',
  'gwTokenInflight',
  'GW_ROLE_LABELS',
  'gwRoleLabel',
  'gwErrorKeys',
  'gwRaw',
  'getGwToken',
  'gwCall',
  'fetchGwAlbum',
  'fetchGwTrack',
  'pickGwSong',
  'mergeGw',
];

const SECRET_SONG = {
  SNG_ID: '111',
  SNG_TITLE: 'Made Up Song',
  TRACK_TOKEN: 'SECRET-TRACK-TOKEN',
  MD5_ORIGIN: 'SECRET-MD5',
  MEDIA: [{ TYPE: 'MP3_128', HREF: 'https://secret.example/stream' }],
  MEDIA_VERSION: '9',
  RIGHTS: { STREAM_ADS: true },
  USER_TOKEN: 'SECRET-USER',
  FILESIZE_FLAC: '31457280',
  FILESIZE_MP3_320: '0',
  FILESIZE_MP3_128: '4000000',
  FILESIZE_MP4_RA1: '0',
  FILESIZE_MP4_RA2: '0',
  FILESIZE_MP4_RA3: '0',
  LYRICS_ID: 777,
  SNG_CONTRIBUTORS: {
    main_artist: ['Test Artist'],
    author: ['Writer One', 'Writer Two'],
    composer: ['Writer One'],
    'music publisher': ['Pub Co'],
    custom_role_x: ['Someone'],
    empty_role: [],
  },
};

function gwEnv(handler) {
  const calls = [];
  const fetchJson = async (url, init = {}) => {
    const u = new URL(url);
    const call = {
      method: u.searchParams.get('method'),
      token: u.searchParams.get('api_token'),
      body: JSON.parse(init.body || '{}'),
      credentials: init.credentials,
    };
    calls.push(call);
    return handler(call, calls);
  };
  const mod = load(GW_NAMES, ['gwCall', 'fetchGwAlbum', 'fetchGwTrack', 'pickGwSong', 'mergeGw'], {
    fetchJson,
    URLSearchParams,
  });
  return { ...mod, calls };
}

test('gw-light: pickGwSong copies only named fields (no tokens or stream data)', () => {
  const { pickGwSong } = gwEnv(() => ({}));
  const picked = pickGwSong(SECRET_SONG);
  assert.deepEqual(Object.keys(picked).sort(), ['credits', 'hasLyrics', 'id', 'quality']);
  const text = JSON.stringify(picked);
  for (const bad of ['SECRET', 'TRACK_TOKEN', 'MD5_ORIGIN', 'MEDIA', 'RIGHTS', 'secret.example'])
    assert.ok(!text.includes(bad), `leaked: ${bad}`);
  assert.deepEqual(picked.quality, { flac: true, mp3_320: false, mp3_128: true, ra360: false });
  assert.equal(picked.hasLyrics, true);
  assert.equal(pickGwSong({ SNG_ID: 1 }).hasLyrics, undefined, 'missing LYRICS_ID is "unknown"');
  assert.equal(pickGwSong({ SNG_ID: 2, LYRICS_ID: '0' }).hasLyrics, false);
  assert.equal(pickGwSong({}), null);
});

test('gw-light: FILESIZE strings become flags; all-zero is all-false', () => {
  const { pickGwSong } = gwEnv(() => ({}));
  const zero = pickGwSong({
    SNG_ID: 1,
    FILESIZE_FLAC: '0',
    FILESIZE_MP3_320: '0',
    FILESIZE_MP3_128: '0',
    FILESIZE_MP4_RA2: '0',
  });
  assert.deepEqual(zero.quality, { flac: false, mp3_320: false, mp3_128: false, ra360: false });
  assert.equal(pickGwSong({ SNG_ID: 1, FILESIZE_MP4_RA3: '12' }).quality.ra360, true);
});

test('gw-light: credits get readable labels, unknown roles Title Case, empties dropped', () => {
  const { pickGwSong } = gwEnv(() => ({}));
  const roles = Object.fromEntries(pickGwSong(SECRET_SONG).credits.map((c) => [c.role, c.names]));
  assert.deepEqual(roles['Lyricist'], ['Writer One', 'Writer Two']);
  assert.deepEqual(roles['Main artist'], ['Test Artist']);
  assert.deepEqual(roles['Music publisher'], ['Pub Co']);
  assert.deepEqual(roles['Custom Role X'], ['Someone']);
  assert.ok(!('Empty Role' in roles));
});

test('gw-light: mergeGw unions formats, merges credits without duplicates, keeps only picked data', () => {
  const { mergeGw } = gwEnv(() => ({}));
  const model = { tracks: [{ id: 111 }, { id: 222 }, { id: 333 }] };
  mergeGw(model, [
    SECRET_SONG,
    {
      SNG_ID: '222',
      FILESIZE_MP3_320: '5',
      LYRICS_ID: 0,
      SNG_CONTRIBUTORS: { author: ['Writer Two', 'Writer Three'] },
    },
  ]);
  assert.equal(model.gw, true);
  assert.deepEqual(model.gwQuality, { flac: true, mp3_320: true, mp3_128: true, ra360: false });
  const lyricist = model.gwCredits.find((c) => c.role === 'Lyricist');
  assert.deepEqual(lyricist.names.sort(), ['Writer One', 'Writer Three', 'Writer Two']);
  assert.equal(model.tracks[1].hasLyrics, false);
  assert.equal(model.tracks[2].quality, undefined, 'unmatched track untouched');
  assert.ok(!JSON.stringify(model).includes('SECRET'));
  assert.throws(() => mergeGw({ tracks: [{ id: 9 }] }, [SECRET_SONG]), /no tracks matched/);
});

test('gw-light: a method that is not on the allow-list is refused before any request', async () => {
  const env = gwEnv(() => {
    throw new Error('network must not be touched');
  });
  for (const m of ['song.updateData', 'user.addFavorite', 'deezer.pageTrack', 'playlist.delete'])
    await assert.rejects(() => env.gwCall(m, {}), /not allowed/);
  assert.equal(env.calls.length, 0);
});

test('gw-light: token flow — getUserData first, same-origin cookies, token reused', async () => {
  const env = gwEnv((call) =>
    call.method === 'deezer.getUserData'
      ? { error: [], results: { checkForm: 'CSRF-1', USER: { USER_ID: 0 } } }
      : { error: [], results: { data: [SECRET_SONG] } },
  );
  const songs = await env.fetchGwAlbum(5);
  assert.equal(songs.length, 1);
  assert.deepEqual(
    env.calls.map((c) => c.method),
    ['deezer.getUserData', 'song.getListByAlbum'],
  );
  assert.equal(env.calls[0].token, 'null');
  assert.equal(env.calls[1].token, 'CSRF-1');
  assert.deepEqual(env.calls[1].body, { ALB_ID: '5', nb: -1 });
  assert.ok(env.calls.every((c) => c.credentials === 'same-origin'));
  await env.fetchGwTrack(7);
  assert.equal(env.calls.filter((c) => c.method === 'deezer.getUserData').length, 1);
  assert.deepEqual(env.calls.at(-1).body, { SNG_ID: '7' });
});

test('gw-light: invalid-token reply refreshes once, then gives up', async () => {
  let n = 0;
  const env = gwEnv((call) => {
    if (call.method === 'deezer.getUserData')
      return { error: [], results: { checkForm: `CSRF-${++n}` } };
    return call.token === 'CSRF-1'
      ? { error: { VALID_TOKEN_REQUIRED: 'Invalid CSRF token' }, results: [] }
      : { error: [], results: { data: [] } };
  });
  assert.deepEqual(await env.fetchGwAlbum(1), []);
  assert.equal(n, 2);

  const stuck = gwEnv((call) =>
    call.method === 'deezer.getUserData'
      ? { error: [], results: { checkForm: 'X' } }
      : { error: { GATEWAY_ERROR: 'invalid api token' }, results: [] },
  );
  await assert.rejects(() => stuck.fetchGwAlbum(1), /GATEWAY_ERROR/);
  assert.equal(stuck.calls.filter((c) => c.method === 'song.getListByAlbum').length, 2);
});

test('gw-light: other errors surface only their KEYS, not values', async () => {
  const env = gwEnv((call) =>
    call.method === 'deezer.getUserData'
      ? { error: [], results: { checkForm: 'X' } }
      : { error: { SOME_KEY: 'value with details' }, results: [] },
  );
  await assert.rejects(
    () => env.fetchGwAlbum(1),
    (err) => err.message.includes('SOME_KEY') && !err.message.includes('details'),
  );
});

// ---------------------------------------------------------------------------
//  ZIP writer: build a real archive and let `unzip -t` verify it
// ---------------------------------------------------------------------------

test('buildStoreZip output passes unzip -t and round-trips file contents', async () => {
  const { buildStoreZip } = load(['CRC_TABLE', 'crc32', 'buildStoreZip'], ['buildStoreZip'], {
    TextEncoder,
    Blob,
  });
  const files = [
    { name: '1 - 01 - Made Up One.lrc', text: '[00:12.34]<00:12.34>Blue <00:13.10>lanterns' },
    { name: '1 - 02 - Made Up Two.txt', text: 'Only made-up text\nSecond line — ünïcode ✓' },
    { name: '1 - 01 - Made Up One.json', text: JSON.stringify(WORD_LINES, null, 2) },
  ];
  const blob = buildStoreZip(files);
  assert.equal(blob.type, 'application/zip');
  const dir = mkdtempSync(join(tmpdir(), 'dze-zip-'));
  try {
    const zipPath = join(dir, 'lyrics.zip');
    writeFileSync(zipPath, Buffer.from(await blob.arrayBuffer()));
    const probe = spawnSync('unzip', ['-v'], { encoding: 'utf8' });
    if (probe.error) {
      console.log('    (unzip not installed — integrity check skipped)');
      return;
    }
    const t = spawnSync('unzip', ['-t', zipPath], { encoding: 'utf8' });
    assert.equal(t.status, 0, `unzip -t failed:\n${t.stdout}\n${t.stderr}`);
    assert.match(t.stdout, /No errors detected/);
    for (const f of files) {
      const p = spawnSync('unzip', ['-p', zipPath, f.name], { encoding: 'utf8' });
      assert.equal(p.stdout, f.text);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
//  Code-reading guards
// ---------------------------------------------------------------------------

test('every network call goes through the timed helpers', () => {
  const code = LINES.filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  // Plain fetch( appears only in fetchJson, plus the existing cover-art download.
  const plainFetch = code.match(/\bawait fetch\(|\(await fetch\(|[^.\w]fetch\(/g) || [];
  assert.ok(plainFetch.length <= 2, `unexpected plain fetch( calls: ${plainFetch.length}`);
  // GM_xmlhttpRequest only inside gmRequest, which always sets a timeout.
  assert.equal((code.match(/GM_xmlhttpRequest\(/g) || []).length, 1);
  assert.match(extract('gmRequest'), /timeout: ms/);
  assert.match(extract('gmRequest'), /ontimeout/);
  assert.match(extract('gmRequest'), /onabort/);
  assert.match(extract('gmRequest'), /onerror/);
});

test('secrets and lyric text are never written to the console or GM storage', () => {
  const logLines = LINES.filter((l) => /console\.(log|warn|error)/.test(l));
  // A console call runs until the line that closes it with `);` — join those lines.
  const logText = LINES.map((l, i) => {
    if (!/console\.(log|warn|error)/.test(l)) return '';
    let j = i;
    while (j < LINES.length && !/\);\s*$/.test(LINES[j])) j++;
    return LINES.slice(i, j + 1).join(' ');
  }).join('\n');
  assert.ok(logLines.length > 0);
  assert.ok(
    !/\bjwt\b|gwToken|checkForm|Bearer|\braw\b|\br\.text|\blyr\b|\.rawWords/.test(logText),
    'a log line mentions a token or lyric text',
  );
  // The token variables are never passed to GM_setValue.
  assert.ok(!/GM_setValue\([^)]*(jwt|gwToken)/i.test(SRC));
  // Opt-in defaults requested by the owner.
  const defaults = extract('DEFAULTS');
  for (const k of ['downloadLyrics', 'lyricsAnonymous', 'lyricsRawJson', 'gwEnrich'])
    assert.match(defaults, new RegExp(`${k}: false`));
  for (const k of ['gwLossless', 'gwCredits']) assert.match(defaults, new RegExp(`${k}: true`));
});

// ---------------------------------------------------------------------------
//  Tidal: LRC parser, lyrics requests, session-capture hook (made-up data only)
// ---------------------------------------------------------------------------

const tload = (names, exports, env = {}) => load(names, exports, env, TIDAL_LINES);

const TIDAL_PARSE = [
  'LRC_STAMP_RE',
  'LRC_LEAD_RE',
  'LRC_WORD_TAG_RE',
  'parseLrc',
  'parseStaticText',
  'pickTidalLyrics',
  'secToLrc',
  'lyricsToLineLrc',
  'lyricsToPlain',
];
const tparse = () => tload(TIDAL_PARSE, ['parseLrc', 'parseStaticText', 'pickTidalLyrics']);

test('tidal LRC parser: unsorted lines are sorted by time, text trimmed, CRLF ok', () => {
  const { parseLrc } = tparse();
  const m = parseLrc(
    '[00:20.00]Second made-up line\r\n[00:12.34]First made-up line  \r\n[00:30.5]Third\r\n',
  );
  assert.equal(m.lineTimed, true);
  assert.equal(m.wordTimed, false);
  assert.deepEqual(
    m.lines.map((l) => [l.begin, l.text]),
    [
      [12.34, 'First made-up line'],
      [20, 'Second made-up line'],
      [30.5, 'Third'],
    ],
  );
  assert.equal(m.lines[0].end, 20); // a line ends where the next begins
});

test('tidal LRC parser: several stamps on one line give one entry per stamp, sorted', () => {
  const { parseLrc } = tparse();
  const m = parseLrc('[01:02.34][02:18.56]Made-up hook\n[00:05.00]Intro line');
  assert.deepEqual(
    m.lines.map((l) => [l.begin, l.text]),
    [
      [5, 'Intro line'],
      [62.34, 'Made-up hook'],
      [138.56, 'Made-up hook'],
    ],
  );
});

test('tidal LRC parser: [mm:ss.xxx] and [mm:ss] stamps, tag lines skipped, blank timed lines kept', () => {
  const { parseLrc } = tparse();
  const m = parseLrc(
    '[ar:Made Up Artist]\n[ti:Made Up Title]\n[00:01.250]One\n[00:03]\n[00:04.5]Two\n\nnot a lyric line',
  );
  assert.deepEqual(
    m.lines.map((l) => [l.begin, l.text]),
    [
      [1.25, 'One'],
      [3, ''], // instrumental gap kept
      [4.5, 'Two'],
    ],
  );
});

test('tidal LRC parser: enhanced word tags are stripped; no timed line gives null', () => {
  const { parseLrc } = tparse();
  assert.equal(
    parseLrc('[00:01.00]<00:01.00>Blue <00:01.40>lanterns').lines[0].text,
    'Blue lanterns',
  );
  assert.equal(parseLrc(''), null);
  assert.equal(parseLrc(null), null);
  assert.equal(parseLrc('[ar:Nobody]\nplain words only'), null);
});

test('tidal lyrics choice: line tier writes tidy LRC, static writes text, fallbacks work', () => {
  const { pickTidalLyrics } = tparse();
  const raw = {
    text: 'First made-up line\r\nSecond made-up line\r\n',
    lrc: '[00:20.00]Second made-up line\n[00:12.34]First made-up line',
  };
  const line = pickTidalLyrics(raw, 'line');
  assert.equal(line.ext, 'lrc');
  assert.equal(line.kind, 'line');
  assert.equal(line.text, '[00:12.34]First made-up line\n[00:20.00]Second made-up line');
  const stat = pickTidalLyrics(raw, 'static');
  assert.deepEqual([stat.ext, stat.kind], ['txt', 'static']);
  assert.equal(stat.text, 'First made-up line\nSecond made-up line');
  // No timing → line request falls back to static.
  const fb = pickTidalLyrics({ text: 'Only text\n\nVerse two', lrc: '' }, 'line');
  assert.deepEqual([fb.ext, fb.kind, fb.text], ['txt', 'static', 'Only text\n\nVerse two']);
  // No plain text → static is built from the timed lines.
  const fromTimed = pickTidalLyrics({ text: '', lrc: '[00:01.00]Alpha\n[00:02.00]Beta' }, 'static');
  assert.equal(fromTimed.text, 'Alpha\nBeta');
  assert.equal(pickTidalLyrics({ text: '  \n', lrc: '' }, 'static'), null);
  assert.equal(pickTidalLyrics(null, 'line'), null);
});

const TIDAL_FETCH = [
  'API',
  'TOKEN',
  'LYRICS_V2',
  'TOKEN_HOSTS',
  'LYRICS_HOSTS',
  'capturedToken',
  'capturedCountry',
  'allowedTidalUrl',
  'lyricsCountry',
  'lyricsGet',
  'fetchLyricsV2',
  'fetchLyricsV1',
  'fetchTidalLyrics',
];
/** Fake network for the lyrics requests. `route(url, init)` returns a body or throws. */
function tidalFetchEnv(route, { token = 'TESTTOKEN123', country = null } = {}) {
  const calls = [];
  const fetchJson = async (url, init = {}) => {
    calls.push({ url, init });
    return route(url, init);
  };
  const mod = tload(
    TIDAL_FETCH,
    [
      'fetchTidalLyrics',
      'setToken: (v) => { capturedToken = v; }',
      'getToken: () => capturedToken',
      'setCountry: (v) => { capturedCountry = v; }',
    ],
    {
      fetchJson,
      settings: { country: 'US' },
      location: { href: 'https://listen.tidal.com/' },
      URL,
    },
  );
  mod.setToken(token);
  if (country) mod.setCountry(country);
  return { ...mod, calls };
}
const httpErr = (status) => Object.assign(new Error(`HTTP ${status}`), { status });
const V2_OK = {
  data: [{ id: '9', type: 'lyrics' }],
  included: [
    {
      id: '9',
      type: 'lyrics',
      attributes: {
        text: 'Made up text',
        lrcText: '[00:01.00]Made up text',
        technicalStatus: 'OK',
      },
    },
  ],
};

test('tidal lyrics request: v2 first, with the Bearer token and the player storefront', async () => {
  const env = tidalFetchEnv(() => V2_OK, { country: 'GB' });
  assert.deepEqual(await env.fetchTidalLyrics('123'), {
    text: 'Made up text',
    lrc: '[00:01.00]Made up text',
  });
  assert.equal(env.calls.length, 1);
  const { url, init } = env.calls[0];
  assert.match(
    url,
    /^https:\/\/openapi\.tidal\.com\/v2\/tracks\/123\/relationships\/lyrics\?include=lyrics&countryCode=GB$/,
  );
  assert.equal(init.headers.Authorization, 'Bearer TESTTOKEN123');
  assert.equal(init.headers.Accept, 'application/vnd.api+json');
});

test('tidal lyrics request: country setting is used until the player storefront is seen', async () => {
  const env = tidalFetchEnv(() => V2_OK);
  await env.fetchTidalLyrics('1');
  assert.match(env.calls[0].url, /countryCode=US/);
});

test('tidal lyrics request: empty list, non-OK status and 404 mean "no lyrics" with no v1 retry', async () => {
  for (const body of [
    { data: [] },
    { data: [], included: [] },
    {
      included: [{ type: 'lyrics', attributes: { text: 'x', technicalStatus: 'PROCESSING' } }],
    },
  ]) {
    const env = tidalFetchEnv(() => body);
    assert.equal(await env.fetchTidalLyrics('1'), null);
    assert.equal(env.calls.length, 1);
  }
  const env404 = tidalFetchEnv(() => {
    throw httpErr(404);
  });
  assert.equal(await env404.fetchTidalLyrics('1'), null);
  assert.equal(env404.calls.length, 1);
});

test('tidal lyrics request: v2 failure outright falls back to v1 (and v1 404 = none)', async () => {
  for (const fail of [
    httpErr(500),
    Object.assign(new Error('timeout'), { status: 'timeout' }),
    new SyntaxError('bad json'),
  ]) {
    const env = tidalFetchEnv((url) => {
      if (url.includes('openapi.tidal.com')) throw fail;
      return { lyrics: 'Made up v1', subtitles: '[00:02.00]Made up v1' };
    });
    assert.deepEqual(await env.fetchTidalLyrics('7'), {
      text: 'Made up v1',
      lrc: '[00:02.00]Made up v1',
    });
    const v1 = env.calls[1];
    assert.match(
      v1.url,
      /^https:\/\/api\.tidal\.com\/v1\/tracks\/7\/lyrics\?countryCode=US&deviceType=BROWSER$/,
    );
    assert.equal(v1.init.headers.Authorization, 'Bearer TESTTOKEN123');
  }
  const env = tidalFetchEnv((url) => {
    if (url.includes('openapi.tidal.com')) throw httpErr(502);
    throw httpErr(404);
  });
  assert.equal(await env.fetchTidalLyrics('7'), null);
});

test('tidal lyrics request: 401 forgets the token, 403/429 are passed on, none of them retry on v1', async () => {
  const e401 = tidalFetchEnv(() => {
    throw httpErr(401);
  });
  await assert.rejects(() => e401.fetchTidalLyrics('1'), { status: 401 });
  assert.equal(e401.getToken(), null, 'expired token must be forgotten');
  assert.equal(e401.calls.length, 1);
  for (const st of [403, 429]) {
    const env = tidalFetchEnv(() => {
      throw httpErr(st);
    });
    await assert.rejects(() => env.fetchTidalLyrics('1'), { status: st });
    assert.equal(env.calls.length, 1);
    assert.equal(env.getToken(), 'TESTTOKEN123');
  }
});

test('tidal lyrics request: no captured token fails with status "login" before any request', async () => {
  const env = tidalFetchEnv(() => V2_OK, { token: null });
  await assert.rejects(() => env.fetchTidalLyrics('1'), { status: 'login' });
  assert.equal(env.calls.length, 0);
});

test('tidal lyrics request: the token is only ever sent to the two lyrics hosts', async () => {
  const env = tidalFetchEnv(() => V2_OK);
  await env.fetchTidalLyrics('1');
  await env.fetchTidalLyrics('../../evil'); // id is URL-encoded, cannot change the host
  for (const c of env.calls) assert.ok(/^https:\/\/(openapi|api)\.tidal\.com\//.test(c.url), c.url);
  const src = extract('lyricsGet', TIDAL_LINES);
  assert.match(src, /allowedTidalUrl\(url, LYRICS_HOSTS\)/);
});

test('tidal lyrics request: redirects are refused (redirect: "error") and fail like a network error', async () => {
  const env = tidalFetchEnv(() => V2_OK);
  await env.fetchTidalLyrics('1');
  assert.ok(env.calls.length > 0);
  for (const c of env.calls) assert.equal(c.init.redirect, 'error', c.url);
  // fetchJson forwards init (incl. redirect) to fetch ...
  const seen = [];
  const run = (fakeFetch) =>
    load(
      ['fetchJson'],
      ['fetchJson'],
      {
        fetch: fakeFetch,
        REQUEST_TIMEOUT_MS: 1000,
        AbortController,
        setTimeout,
        clearTimeout,
      },
      TIDAL_LINES,
    ).fetchJson;
  await run(async (u, init) => {
    seen.push(init);
    return { ok: true, json: async () => ({}) };
  })('https://api.tidal.com/x', {
    redirect: 'error',
    headers: { Authorization: 'Bearer SECRET-REDIR-1' },
  });
  assert.equal(seen[0].redirect, 'error');
  // ... and a redirect rejection (a TypeError) surfaces as a plain failure with no token.
  const redirected = run(async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(
    () => redirected('https://api.tidal.com/x', { redirect: 'error' }),
    (e) => e.status === 'network' && !/SECRET|Bearer/.test(String(e.message)),
  );
});

// --- session capture ---------------------------------------------------------

const CAPTURE_NAMES = [
  'TOKEN_HOSTS',
  'capturedToken',
  'capturedCountry',
  'wrappedFns',
  'xhrUrls',
  'requestUrlText',
  'allowedTidalUrl',
  'readHeader',
  'noteAuthValue',
  'noteCountry',
  'captureFromFetchArgs',
  'exportWrapper',
  'installTokenCapture',
  'maybeInstallTokenCapture',
];
function captureEnv(extra = {}) {
  return tload(
    CAPTURE_NAMES,
    [
      'installTokenCapture',
      'maybeInstallTokenCapture',
      'captureFromFetchArgs',
      'allowedTidalUrl',
      'getToken: () => capturedToken',
      'getCountry: () => capturedCountry',
    ],
    {
      location: { href: 'https://listen.tidal.com/browse/album/1' },
      URL,
      WeakSet,
      WeakMap,
      GM_getValue: () => true,
      ...extra,
    },
  );
}
/** A fake page window whose fetch / XHR record how they were called. */
function fakeWindow() {
  const log = { fetch: [], open: [], set: [], send: [] };
  const retPromise = Promise.resolve('page-response');
  function XHR() {}
  XHR.prototype.open = function () {
    log.open.push({ self: this, args: [...arguments] });
    return 'open-result';
  };
  XHR.prototype.setRequestHeader = function () {
    log.set.push({ self: this, args: [...arguments] });
    return 'set-result';
  };
  XHR.prototype.send = function (body) {
    log.send.push(body);
  };
  const w = {
    fetch: function () {
      log.fetch.push({ self: this, args: [...arguments] });
      return retPromise;
    },
    XMLHttpRequest: XHR,
  };
  return { w, log, retPromise, XHR };
}

test('token capture: reads Bearer + countryCode only from the explicit Tidal host list', () => {
  const cap = captureEnv();
  const { w } = fakeWindow();
  cap.installTokenCapture(w);
  const bad = [
    'https://evil.example/v1/x?countryCode=FR',
    'https://tidal.com.evil.example/v1/x?countryCode=FR',
    'https://eviltidal.com/v1/x?countryCode=FR',
    'https://tidal.com@evil.example/v1/x?countryCode=FR', // userinfo trick: host is evil.example
    'http://api.tidal.com/v1/x?countryCode=FR', // not https
    'https://login.tidal.com/v1/x?countryCode=FR', // not on the list
    'https://api.spotify.com/v1/x?countryCode=FR',
  ];
  for (const url of bad) {
    w.fetch(url, { headers: { Authorization: 'Bearer OTHERSITE-TOKEN-1' } });
    assert.equal(cap.getToken(), null, `captured from ${url}`);
    assert.equal(cap.getCountry(), null, `country from ${url}`);
  }
  w.fetch('https://api.tidal.com/v1/tracks/1?countryCode=gb', {
    headers: { authorization: 'Bearer REALTOKEN-0001' },
  });
  assert.equal(cap.getToken(), 'REALTOKEN-0001');
  assert.equal(cap.getCountry(), 'GB');
  for (const h of ['api.tidal.com', 'openapi.tidal.com', 'listen.tidal.com', 'tidal.com'])
    assert.ok(cap.allowedTidalUrl(`https://${h}/x`), h);
});

test('token capture: skipped unless Download Lyrics is on at document-start', () => {
  for (const off of [false, undefined, 'yes', 1]) {
    const cap = captureEnv({ GM_getValue: () => off });
    const { w } = fakeWindow();
    const origFetch = w.fetch;
    const origOpen = w.XMLHttpRequest.prototype.open;
    assert.equal(cap.maybeInstallTokenCapture(w), false);
    assert.equal(w.fetch, origFetch, 'fetch must stay untouched when off');
    assert.equal(w.XMLHttpRequest.prototype.open, origOpen);
  }
  const throwing = captureEnv({
    GM_getValue: () => {
      throw new Error('no storage');
    },
  });
  const t = fakeWindow().w;
  assert.equal(throwing.maybeInstallTokenCapture(t), false);
  const cap = captureEnv({ GM_getValue: (k, d) => (k === 'downloadLyrics' ? true : d) });
  const { w } = fakeWindow();
  assert.equal(cap.maybeInstallTokenCapture(w), true);
  w.fetch('https://api.tidal.com/x', { headers: { Authorization: 'Bearer ON-TOKEN-00001' } });
  assert.equal(cap.getToken(), 'ON-TOKEN-00001');
  // The start-up line goes through the gate, never straight to installTokenCapture.
  assert.match(TIDAL_SRC, /^ {2}maybeInstallTokenCapture\(/m);
  assert.ok(!/^ {2}installTokenCapture\(/m.test(TIDAL_SRC));
});

test('token capture: non-string / non-URL inputs are never captured; Headers are duck-typed', () => {
  const cap = captureEnv(); // note: no Headers class is provided to the code
  const { w } = fakeWindow();
  cap.installTokenCapture(w);
  const auth = { headers: { Authorization: 'Bearer BOGUS-INPUT-0001' } };
  const weird = [
    {}, // would stringify to "[object Object]"
    { toString: () => 'https://api.tidal.com/x?countryCode=FR' },
    { url: 42 },
    undefined,
    null,
    42,
    '',
    ['https://api.tidal.com/x'],
  ];
  for (const input of weird) {
    w.fetch(input, auth);
    assert.equal(cap.getToken(), null, `captured for input ${String(input)}`);
    assert.equal(cap.getCountry(), null);
  }
  assert.equal(cap.allowedTidalUrl(undefined), null);
  assert.equal(cap.allowedTidalUrl({ toString: () => 'https://api.tidal.com/x' }), null);
  assert.equal(cap.allowedTidalUrl(''), null);
  // URL-like objects from another window (no instanceof) still work.
  w.fetch({ href: 'https://api.tidal.com/v1/x?countryCode=SE' }, auth);
  assert.equal(cap.getToken(), 'BOGUS-INPUT-0001');
  assert.equal(cap.getCountry(), 'SE');
  // A Headers-like object from "another window": only .get exists, not our Headers class.
  const foreign = { get: (k) => (k === 'authorization' ? 'Bearer FOREIGN-HDRS-001' : null) };
  w.fetch('https://api.tidal.com/y', { headers: foreign });
  assert.equal(cap.getToken(), 'FOREIGN-HDRS-001');
  const codeOnly = TIDAL_LINES.filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  assert.ok(!/instanceof (URL|Headers)/.test(codeOnly), 'no cross-window-fragile instanceof');
});

test('token capture: handles Headers objects, pair arrays, Request inputs and ignores non-Bearer', () => {
  const cap = captureEnv();
  const { w } = fakeWindow();
  cap.installTokenCapture(w);
  w.fetch('https://api.tidal.com/a', {
    headers: new Headers({ Authorization: 'Bearer HEADERS-OBJ-1' }),
  });
  assert.equal(cap.getToken(), 'HEADERS-OBJ-1');
  w.fetch('https://api.tidal.com/a', { headers: [['AUTHORIZATION', 'Bearer PAIR-ARRAY-001']] });
  assert.equal(cap.getToken(), 'PAIR-ARRAY-001');
  w.fetch(
    new Request('https://openapi.tidal.com/v2/x?countryCode=DE', {
      headers: { Authorization: 'Bearer REQUEST-OBJ-01' },
    }),
  );
  assert.equal(cap.getToken(), 'REQUEST-OBJ-01');
  assert.equal(cap.getCountry(), 'DE');
  w.fetch('https://api.tidal.com/a', { headers: { Authorization: 'Basic dXNlcjpwYXNz' } });
  assert.equal(cap.getToken(), 'REQUEST-OBJ-01', 'non-Bearer must not replace the token');
  w.fetch('https://api.tidal.com/a?countryCode=ZZZ');
  assert.equal(cap.getCountry(), 'DE', 'a malformed countryCode is ignored');
});

test('token capture: fetch wrapper behaves exactly like the original', async () => {
  const cap = captureEnv();
  const { w, log, retPromise } = fakeWindow();
  const original = w.fetch;
  cap.installTokenCapture(w);
  assert.notEqual(w.fetch, original);
  const self = { marker: 1 };
  const init = { headers: { Authorization: 'Bearer PASSTHRU-0001' }, method: 'POST', body: 'x' };
  const r = w.fetch.call(self, 'https://api.tidal.com/p', init, 'extra');
  assert.equal(r, retPromise, 'must return the very same promise');
  assert.equal(log.fetch.length, 1);
  assert.equal(log.fetch[0].self, self, 'this is passed through');
  assert.equal(log.fetch[0].args.length, 3, 'all arguments are passed through');
  assert.equal(log.fetch[0].args[1], init, 'init object is passed unchanged');
  assert.equal(init.body, 'x');
  // A failure inside the capture code must not become a failure of the call.
  const weird = {
    get url() {
      throw new Error('boom');
    },
  };
  assert.equal(w.fetch(weird), retPromise);
  // A throwing original still throws the same error (no added failure modes, none hidden).
  const w2 = fakeWindow().w;
  const boom = new Error('original failure');
  w2.fetch = () => {
    throw boom;
  };
  cap.installTokenCapture(w2);
  assert.throws(
    () => w2.fetch('https://api.tidal.com/x'),
    (e) => e === boom,
  );
});

test('token capture: installing twice does not wrap the wrapper again', () => {
  const cap = captureEnv();
  const { w, log } = fakeWindow();
  cap.installTokenCapture(w);
  const first = w.fetch;
  const firstOpen = w.XMLHttpRequest.prototype.open;
  cap.installTokenCapture(w);
  assert.equal(w.fetch, first);
  assert.equal(w.XMLHttpRequest.prototype.open, firstOpen);
  w.fetch('https://api.tidal.com/x');
  assert.equal(log.fetch.length, 1);
});

test('token capture: XHR open/setRequestHeader are read-only pass-throughs; send is not wrapped', () => {
  const cap = captureEnv();
  const { w, log, XHR } = fakeWindow();
  const origSend = XHR.prototype.send;
  cap.installTokenCapture(w);
  assert.equal(XHR.prototype.send, origSend, 'send (where bodies live) must stay untouched');
  const ok = new XHR();
  assert.equal(ok.open('GET', 'https://api.tidal.com/v1/x?countryCode=NL', true), 'open-result');
  assert.deepEqual(log.open[0].args, ['GET', 'https://api.tidal.com/v1/x?countryCode=NL', true]);
  assert.equal(log.open[0].self, ok);
  assert.equal(ok.setRequestHeader('Authorization', 'Bearer XHR-TOKEN-0001'), 'set-result');
  assert.deepEqual(log.set[0].args, ['Authorization', 'Bearer XHR-TOKEN-0001']);
  assert.equal(cap.getToken(), 'XHR-TOKEN-0001');
  assert.equal(cap.getCountry(), 'NL');
  // An XHR opened to another host is never read, even for the same header.
  const other = new XHR();
  other.open('GET', 'https://evil.example/x');
  other.setRequestHeader('Authorization', 'Bearer STOLEN-TOKEN-001');
  assert.equal(cap.getToken(), 'XHR-TOKEN-0001');
  // setRequestHeader on an XHR that was never opened to Tidal is also ignored.
  const never = new XHR();
  never.setRequestHeader('Authorization', 'Bearer STOLEN-TOKEN-002');
  assert.equal(cap.getToken(), 'XHR-TOKEN-0001');
});

test('token capture: wrappers go through exportFunction when present, plain assignment otherwise', () => {
  // Without exportFunction (Chrome etc.): the plain wrapper is assigned.
  assert.equal(typeof globalThis.exportFunction, 'undefined');
  const a = captureEnv();
  const wa = fakeWindow().w;
  const origA = wa.fetch;
  a.installTokenCapture(wa);
  assert.notEqual(wa.fetch, origA);
  // With exportFunction (Firefox): fetch, open and setRequestHeader are all exported
  // into the page window, and the exported copies are what gets assigned.
  const calls = [];
  globalThis.exportFunction = (fn, target) => {
    calls.push(target);
    const exported = function () {
      return fn.apply(this, arguments);
    };
    return exported;
  };
  try {
    const b = captureEnv();
    const { w, XHR } = fakeWindow();
    const origs = [w.fetch, XHR.prototype.open, XHR.prototype.setRequestHeader];
    b.installTokenCapture(w);
    assert.equal(calls.length, 3);
    assert.ok(calls.every((t) => t === w));
    assert.notEqual(w.fetch, origs[0]);
    assert.notEqual(XHR.prototype.open, origs[1]);
    assert.notEqual(XHR.prototype.setRequestHeader, origs[2]);
    // Still works end to end, and a second install does not wrap the exported copy.
    const exportedFetch = w.fetch;
    b.installTokenCapture(w);
    assert.equal(w.fetch, exportedFetch);
    assert.equal(calls.length, 3);
    w.fetch('https://api.tidal.com/x', { headers: { Authorization: 'Bearer EXPORTED-TOK-001' } });
    assert.equal(b.getToken(), 'EXPORTED-TOK-001');
    // A failing exportFunction degrades silently (nothing thrown, page untouched).
    globalThis.exportFunction = () => {
      throw new Error('denied');
    };
    const c = captureEnv();
    const wc = fakeWindow().w;
    const origC = wc.fetch;
    assert.doesNotThrow(() => c.installTokenCapture(wc));
    assert.equal(wc.fetch, origC);
  } finally {
    delete globalThis.exportFunction;
  }
});

test('token capture: an XHR re-opened to another host is no longer captured', () => {
  const cap = captureEnv();
  const { w, XHR } = (() => fakeWindow())();
  cap.installTokenCapture(w);
  const x = new XHR();
  x.open('GET', 'https://api.tidal.com/v1/x');
  x.open('GET', 'https://evil.example/y'); // re-opened elsewhere
  x.setRequestHeader('Authorization', 'Bearer REOPENED-TOKEN-1');
  assert.equal(cap.getToken(), null);
  // And re-opening back to Tidal works again.
  x.open('GET', 'https://api.tidal.com/v1/z');
  x.setRequestHeader('Authorization', 'Bearer REOPENED-TOKEN-2');
  assert.equal(cap.getToken(), 'REOPENED-TOKEN-2');
});

test('token capture: hooking failures degrade silently', () => {
  const cap = captureEnv();
  assert.doesNotThrow(() => cap.installTokenCapture({}));
  assert.doesNotThrow(() => cap.installTokenCapture({ fetch: 5, XMLHttpRequest: null }));
  const locked = {};
  Object.defineProperty(locked, 'fetch', {
    get: () => () => 1,
    set() {
      throw new Error('locked');
    },
  });
  assert.doesNotThrow(() => cap.installTokenCapture(locked));
});

test('token capture: the hook never reads a request body (only url and headers)', () => {
  const cap = captureEnv();
  const touched = new Set();
  const spy = (target) =>
    new Proxy(target, {
      get(t, prop) {
        touched.add(String(prop));
        return Reflect.get(t, prop);
      },
      has(t, prop) {
        touched.add(String(prop));
        return Reflect.has(t, prop);
      },
    });
  const input = spy({
    url: 'https://api.tidal.com/v1/x',
    headers: { Authorization: 'Bearer SPY-TOKEN-00001' },
    body: 'secret',
    json() {},
    text() {},
    blob() {},
    arrayBuffer() {},
    formData() {},
    clone() {},
  });
  const init = spy({ headers: undefined, method: 'POST', body: 'secret', signal: null });
  cap.captureFromFetchArgs(input, init);
  const allowed = new Set(['url', 'headers']);
  for (const p of touched) assert.ok(allowed.has(p), `hook touched property "${p}"`);
  assert.equal(cap.getToken(), 'SPY-TOKEN-00001');
  // A real Request with a body is left unconsumed.
  const req = new Request('https://api.tidal.com/v1/x', {
    method: 'POST',
    body: 'payload',
    headers: { Authorization: 'Bearer REQ-BODY-TOKEN-1' },
  });
  cap.captureFromFetchArgs(req, undefined);
  assert.equal(req.bodyUsed, false);
});

test('token capture: source never reads bodies or responses and never stores/logs/exports the token', () => {
  const capture =
    extract('captureFromFetchArgs', TIDAL_LINES) + extract('installTokenCapture', TIDAL_LINES);
  assert.ok(
    !/\.body\b|\.json\(|\.text\(|\.blob\(|\.arrayBuffer\(|\.formData\(|\.clone\(|\.send\b|responseText|\.then\(/.test(
      capture,
    ),
    'capture code touches a body or a response',
  );
  assert.match(capture, /origFetch\.apply\(this, arguments\)/);
  assert.match(capture, /origOpen\.apply\(this, arguments\)/);
  assert.match(capture, /origSet\.apply\(this, arguments\)/);
  const code = TIDAL_LINES.filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  // Logs: any console call (joined to its closing line) must not mention the token or lyric text.
  const logText = TIDAL_LINES.map((l, i) => {
    if (!/console\.(log|warn|error)/.test(l)) return '';
    let j = i;
    while (j < TIDAL_LINES.length && !/\);\s*$/.test(TIDAL_LINES[j])) j++;
    return TIDAL_LINES.slice(i, j + 1).join(' ');
  }).join('\n');
  assert.ok(/console\./.test(logText));
  assert.ok(
    !/capturedToken|Bearer|\btoken\b|\blyr\b|\.text\b|\.lrc\b|\braw\b/i.test(logText),
    'a log line mentions the token or lyric text',
  );
  // Never saved, never exported, never in an error message or toast.
  assert.ok(!/GM_setValue\([^)]*(capturedToken|token)/i.test(code));
  assert.ok(!/GM_setClipboard\([^)]*capturedToken/.test(code));
  assert.ok(!/JSON\.stringify\([^)]*capturedToken/.test(code));
  assert.ok(!/(?:toast|new Error)\([^)]*capturedToken/.test(code));
  // It is used in exactly one outgoing place: the Authorization header of lyricsGet.
  const uses = code.match(/\$\{capturedToken\}/g) || [];
  assert.equal(uses.length, 1);
  assert.match(extract('lyricsGet', TIDAL_LINES), /Bearer \$\{capturedToken\}/);
});

test('tidal: start-up flags, defaults and network guards', () => {
  assert.match(TIDAL_SRC, /^\/\/ @run-at\s+document-start$/m);
  assert.match(TIDAL_SRC, /^\/\/ @grant\s+unsafeWindow$/m);
  assert.match(extract('DEFAULTS', TIDAL_LINES), /downloadLyrics: false/);
  const code = TIDAL_LINES.filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  // Plain fetch( appears only in fetchJson, the cover-art download and the catalog apiGet.
  const plainFetch = code.match(/\bawait fetch\(|\(await fetch\(|[^.\w]fetch\(/g) || [];
  assert.ok(plainFetch.length <= 3, `unexpected plain fetch( calls: ${plainFetch.length}`);
  assert.equal((code.match(/GM_xmlhttpRequest\(/g) || []).length, 1);
  const gm = extract('gmRequest', TIDAL_LINES);
  for (const re of [/timeout: ms/, /ontimeout/, /onabort/, /onerror/]) assert.match(gm, re);
  assert.match(extract('fetchJson', TIDAL_LINES), /AbortController/);
});

// ---------------------------------------------------------------------------
//  Run
// ---------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed++;
    console.log(
      `  FAIL ${name}\n       ${String(err.stack || err)
        .split('\n')
        .join('\n       ')}`,
    );
  }
}
console.log(`\n${tests.length - failed}/${tests.length} test(s) passed.`);
process.exit(failed ? 1 : 0);
