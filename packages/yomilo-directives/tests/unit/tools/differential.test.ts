import { describe, expect, test } from "bun:test";
import * as wasm from "@yomilo/wasm";
import { acceptMediaDelivery, type MediaKind } from "../../../src/media.ts";
import { checkTweetState, parseTweetState } from "../../../src/tweet-card/state.ts";
import { interpretTweetResult } from "../../../src/tweet-card.ts";
import { checkPageFetch, parsePageFetch } from "../../../src/url-card/page.ts";
import { interpretPageTitle } from "../../../src/url-card.ts";

type Outcome = { readonly returned: unknown } | { readonly thrown: string };

function attempt(run: () => unknown): Outcome {
  try {
    return { returned: run() };
  } catch (error) {
    return { thrown: error instanceof Error ? error.message : String(error) };
  }
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return item;
    return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
}

const SHAPE_ERROR = /^Invalid [^:]+: (?:expected|unknown field|missing field)/;
const REJECTION = [
  /^Unsafe delivery or metadata reference /,
  /^Expected an (?:image|video) MIME type, got /,
  /^Invalid media type /,
  /^Tweet links must have ordered/,
  /^Tweet media dimensions must be positive$/,
];

const tally = { agreed: 0, bothThrew: 0, shapeOnly: 0, returned: 0 };

function agree(label: string, expected: Outcome, actual: Outcome): void {
  if ("returned" in expected && "returned" in actual) {
    expect(canonical(actual.returned), label).toBe(canonical(expected.returned));
    tally.returned += 1;
    return;
  }
  if ("thrown" in expected && "thrown" in actual) {
    if (SHAPE_ERROR.test(actual.thrown)) {
      expect(
        REJECTION.some((pattern) => pattern.test(expected.thrown)),
        `${label}: the port found a shape error where WASM rejected: ${expected.thrown}`,
      ).toBe(false);
      tally.shapeOnly += 1;
      return;
    }
    expect(actual.thrown, label).toBe(expected.thrown);
    tally.bothThrew += 1;
    return;
  }
  throw new Error(`${label}: WASM ${canonical(expected)} but the port ${canonical(actual)}`);
}

function snippet(value: unknown): string {
  const text = typeof value === "string" ? value : (JSON.stringify(value) ?? "undefined");
  return text.length > 200 ? `${text.slice(0, 200)}...` : text;
}

const ref = (reference: string) => ({ kind: "reference", value: { reference } });
const embedded = (mediaType: string, bytes: string) => ({
  kind: "embedded",
  value: { mediaType, bytes },
});

const SVG_BYTES = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
).toString("base64");
const MP4_BYTES = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109]).toString(
  "base64",
);

const REFERENCES = [
  "https://example.com/reference.png",
  "https://example.com/reference.mp4",
  "http://example.com/a?b#c",
  "HTTPS://EXAMPLE.COM",
  "figure.png",
  "./a/b.png",
  "../up?x=1#y",
  "#anchor",
  "?query",
  "/absolute/path",
  "日本語/画像.png",
  "",
  " ",
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  " javascript:alert(1)",
  "\tjavascript:alert(1)",
  "java\nscript:alert(1)",
  "java\tscript:alert(1)",
  "data:text/html,x",
  "data:image/png;base64,AAAA",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
  "blob:https://example.com/x",
  "mailto:a@example.com",
  "ftp://example.com",
  "//example.com/x",
  "///x",
  "https:example.com",
  "https:/example.com",
  "https://",
  "https:///path",
  "https://?x",
  "http://#x",
  ":x",
  "a:b",
  "a b:c",
  "x:y/z",
  "\u0000javascript:1",
  "javascript\u0000:1",
  "\u00a0javascript:1",
  "javascript\u2028:1",
  "http\u212a://x",
  "https://exa mple.com",
  "https://user:pass@example.com",
  "https://example.com:99999",
  "\\\\server\\share",
  "\\evil.com",
  "ｊavascript:1",
  "a".repeat(5000),
];

const MEDIA_TYPES = [
  "image/png",
  "image/svg+xml",
  "video/mp4",
  "IMAGE/PNG",
  "Image/Png",
  "image/png; charset=utf-8",
  "image/png;",
  ";image/png",
  " image/png ",
  "\timage/png\t",
  "image/png\n",
  "image/png\r\n",
  "image/png\u0000",
  "\u0000image/png",
  "image/png\u007f",
  "image",
  "image/",
  "/png",
  "/",
  "",
  " ",
  ";",
  "image//png",
  "image/png/x",
  "image/p ng",
  "image/p\tng",
  "image/é",
  "imagé/png",
  "\u00a0image/png",
  "\ufeffimage/png",
  "\u0085image/png",
  "image/png\u0085",
  "image/png\u2003",
  "image/png\u00a0",
  "ｉmage/png",
  "İmage/png",
  "ımage/png",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/a!#$%&'*+-.^_`|~b",
  'image/png; x="y;z"',
  'image/"png"',
  "image/(png)",
  "image/png,video/mp4",
  "image/<png>",
  "image/p@ng",
  "image/p[ng]",
  "image/p{ng}",
  "image/p\\ng",
  "video/webm",
  "VIDEO/MP4",
  "Video/Mp4 ; codecs=avc1",
  "audio/mpeg",
  "text/html",
  "application/octet-stream",
  "image/png".repeat(400),
  "image/\u{1f331}",
  "im\u{1f331}age/png",
  "image/png\ud800",
];

const BYTES = [
  "",
  "QQ==",
  "QUJD",
  SVG_BYTES,
  MP4_BYTES,
  "QR==",
  "QQ=",
  "QQ",
  "Q",
  "====",
  "QUJ=",
  "QUI=",
  "-_-_",
  "QUJD\n",
  " QUJD",
  "QUJD====",
  "AAAA AAAA",
  "é",
  "A".repeat(4000),
];

function deliveries(): unknown[] {
  const found: unknown[] = [];
  for (const reference of REFERENCES) found.push(ref(reference));
  for (const mediaType of MEDIA_TYPES) found.push(embedded(mediaType, "QUJD"));
  for (const bytes of BYTES) found.push(embedded("image/png", bytes));
  found.push(embedded("image/svg+xml", SVG_BYTES), embedded("video/mp4", MP4_BYTES));
  return found;
}

const FOREIGN_VALUES: unknown[] = [
  null,
  0,
  -1,
  1,
  1.5,
  "x",
  "",
  true,
  [],
  {},
  ["a"],
  Number.MAX_SAFE_INTEGER,
  Number.MAX_SAFE_INTEGER + 1,
  2 ** 32,
  2 ** 32 - 1,
  -(2 ** 53),
  1e21,
  "\ud800",
];

function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function visit(value: unknown, path: (string | number)[], found: (string | number)[][]): void {
  found.push(path);
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) visit(item, [...path, index], found);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, item] of Object.entries(value)) visit(item, [...path, key], found);
  }
}

function at(root: unknown, path: (string | number)[]): Record<string | number, unknown> {
  let current = root as Record<string | number, unknown>;
  for (const key of path) current = current[key] as Record<string | number, unknown>;
  return current;
}

function mutants(base: unknown): unknown[] {
  const found: unknown[] = [base];
  const paths: (string | number)[][] = [];
  visit(base, [], paths);
  for (const path of paths) {
    const replacements: unknown[] = [...FOREIGN_VALUES];
    for (const replacement of replacements) {
      if (path.length === 0) {
        found.push(replacement);
        continue;
      }
      const copy = clone(base);
      const parent = at(copy, path.slice(0, -1));
      parent[path[path.length - 1] as string | number] = replacement;
      found.push(copy);
    }
    if (path.length > 0) {
      const removed = clone(base);
      const parent = at(removed, path.slice(0, -1));
      const key = path[path.length - 1] as string | number;
      if (Array.isArray(parent)) parent.splice(key as number, 1);
      else delete parent[key];
      found.push(removed);
    }
    const target = at(base, path);
    if (typeof target === "object" && target !== null && !Array.isArray(target)) {
      const extra = clone(base);
      const holder = path.length === 0 ? extra : at(extra, path);
      (holder as Record<string, unknown>).unexpectedField = 1;
      found.push(extra);
    }
  }
  return found;
}

const RESULT_TWEET = {
  id_str: "20",
  text: "a &amp; b https://t.co/x https://t.co/m",
  created_at: "2006-03-21T20:50:14.000Z",
  favorite_count: 5,
  entities: {
    urls: [{ url: "https://t.co/x", display_url: "example.com" }],
    media: [{ url: "https://t.co/m" }],
  },
  user: {
    name: "jack",
    screen_name: "jack",
    profile_image_url_https: "https://pbs.twimg.com/a.jpg",
  },
  mediaDetails: [
    {
      type: "video",
      media_url_https: "https://pbs.twimg.com/p.jpg",
      original_info: { width: 640, height: 360 },
      ext_alt_text: "代替",
    },
    { type: "photo", media_url_https: "https://pbs.twimg.com/q.jpg" },
  ],
};

function tweetData(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "1",
    author: {
      name: "テスト投稿者",
      handle: "example",
      profileHref: "https://x.com/example",
      avatar: null,
    },
    text: "取得したポスト🌱",
    createdAt: { kind: "original", value: "2026-10-12T15:04:05Z" },
    counts: { replies: null, reposts: null, likes: 3, quotes: null, views: null, bookmarks: null },
    links: [],
    media: [],
    ...over,
  };
}

const available = (data: unknown) => ({ state: "available", value: data });
const link = (start: number, end: number, href = "https://example.com/x") => ({ start, end, href });
const picture = (over: Record<string, unknown> = {}) => ({
  kind: "image",
  delivery: ref("https://pbs.twimg.com/a.jpg"),
  alt: "代替",
  dimensions: { width: 640, height: 360 },
  poster: null,
  ...over,
});

function tweetStates(): unknown[] {
  const found: unknown[] = [
    available(tweetData()),
    available(tweetData({ createdAt: { kind: "unix-seconds", value: 1_600_000_000 } })),
    available(tweetData({ createdAt: { kind: "unix-milliseconds", value: 1_600_000_000_123 } })),
    available(tweetData({ createdAt: { kind: "unix-seconds", value: -(2 ** 53 - 1) } })),
    available(tweetData({ createdAt: { kind: "unix-seconds", value: 2 ** 53 } })),
    { state: "unavailable", value: { reason: { kind: "missing" } } },
    {
      state: "unavailable",
      value: { reason: { kind: "failed", value: { message: "Tweet fetch failed" } } },
    },
    { state: "not-requested" },
  ];
  const texts: [string, [number, number][]][] = [
    [
      "link one two",
      [
        [0, 8],
        [5, 12],
      ],
    ],
    [
      "link one two",
      [
        [0, 4],
        [5, 8],
        [9, 12],
      ],
    ],
    [
      "link one two",
      [
        [0, 4],
        [4, 8],
      ],
    ],
    [
      "link one two",
      [
        [4, 8],
        [0, 4],
      ],
    ],
    ["link one two", [[0, 12]]],
    ["link one two", [[0, 13]]],
    ["link one two", [[12, 12]]],
    ["link one two", [[5, 4]]],
    ["link one two", [[0, 0]]],
    [
      "link one two",
      [
        [0, 4],
        [4, 4],
      ],
    ],
    ["link one two", [[3, 3]]],
    ["日本語🌱x", [[0, 3]]],
    ["日本語🌱x", [[0, 4]]],
    ["日本語🌱x", [[1, 3]]],
    ["日本語🌱x", [[9, 13]]],
    ["日本語🌱x", [[9, 12]]],
    ["日本語🌱x", [[9, 14]]],
    ["日本語🌱x", [[10, 13]]],
    ["日本語🌱x", [[0, 13]]],
    ["日本語🌱x", [[13, 14]]],
    [
      "日本語🌱x",
      [
        [0, 3],
        [3, 6],
        [6, 9],
        [9, 13],
      ],
    ],
    ["a\ud800b", [[0, 5]]],
    ["a\ud800b", [[0, 3]]],
    ["", [[0, 0]]],
    ["", []],
    ["x", [[0, 1]]],
    ["x", [[0, 2 ** 32 - 1]]],
    ["x", [[0, 2 ** 32]]],
    ["x", [[2 ** 32, 2 ** 32 + 1]]],
    [
      "x",
      [
        [0, 1],
        [2 ** 53, 2 ** 53 + 1],
      ],
    ],
  ];
  for (const [text, ranges] of texts) {
    found.push(
      available(tweetData({ text, links: ranges.map(([start, end]) => link(start, end)) })),
    );
  }
  for (const href of REFERENCES) {
    found.push(available(tweetData({ links: [link(0, 1, href)] })));
    found.push(
      available(tweetData({ author: { name: "n", handle: "h", profileHref: href, avatar: null } })),
    );
  }
  for (const delivery of deliveries()) {
    found.push(
      available(
        tweetData({
          author: { name: "n", handle: "h", profileHref: "https://x.com/h", avatar: delivery },
        }),
      ),
    );
    for (const kind of ["image", "video"]) {
      found.push(available(tweetData({ media: [picture({ kind, delivery })] })));
      found.push(available(tweetData({ media: [picture({ kind, poster: delivery })] })));
    }
  }
  for (const dimensions of [
    { width: 0, height: 1 },
    { width: 1, height: 0 },
    { width: 0, height: 0 },
    { width: 1, height: 1 },
    { width: 2 ** 32 - 1, height: 2 ** 32 - 1 },
    { width: 2 ** 32, height: 1 },
    { width: -1, height: 1 },
    { width: 1.5, height: 1 },
    { width: "1", height: 1 },
    { width: 1 },
    {},
    null,
  ]) {
    found.push(available(tweetData({ media: [picture({ dimensions })] })));
  }
  for (const count of [0, 1, 2 ** 53 - 1, 2 ** 53, 2 ** 60, -1, 1.5, "1", null, undefined]) {
    found.push(
      available(
        tweetData({
          counts: {
            replies: count,
            reposts: count,
            likes: count,
            quotes: count,
            views: count,
            bookmarks: count,
          },
        }),
      ),
    );
  }
  found.push(
    available(
      tweetData({
        media: [
          picture(),
          picture({ kind: "video", poster: ref("p.png"), delivery: ref("v.mp4") }),
        ],
      }),
    ),
  );
  found.push(available(tweetData({ text: "https://a 🌱 x", links: [link(0, 9), link(10, 11)] })));
  return found;
}

function pageFetches(): unknown[] {
  const states = <T>(value: T): unknown[] => [
    { state: "available", value },
    { state: "missing" },
    { state: "failed", value: { message: "Title fetch failed" } },
    { state: "not-requested" },
  ];
  const found: unknown[] = [];
  for (const title of states("取得したタイトル")) {
    for (const icon of states(ref("https://example.com/icon.png"))) found.push({ title, icon });
  }
  for (const delivery of deliveries()) {
    found.push({
      title: { state: "not-requested" },
      icon: { state: "available", value: delivery },
    });
  }
  found.push({ title: { state: "available", value: "\ud800" }, icon: { state: "missing" } });
  found.push({ title: { state: "failed", value: { message: 1 } }, icon: { state: "missing" } });
  return found;
}

describe("the TypeScript media, page and tweet tools agree with WASM", () => {
  test("media deliveries of every kind", () => {
    let count = 0;
    const inputs = [
      ...deliveries(),
      ...mutants(ref("https://example.com/a.png")),
      ...mutants(embedded("image/png", "QUJD")),
    ];
    for (const delivery of inputs) {
      for (const kind of ["image", "video"] as MediaKind[]) {
        const expected = attempt(() => wasm.checkMediaDelivery(delivery as never, kind));
        const actual = attempt(() => acceptMediaDelivery(delivery, kind));
        if ("returned" in expected && "returned" in actual) {
          tally.agreed += 1;
        } else {
          agree(`${kind} ${snippet(delivery)}`, expected, actual);
        }
        count += 1;
      }
    }
    expect(count).toBeGreaterThan(500);
    console.error(`media cases: ${count}`);
  });

  test("a media kind outside image and video is refused by WASM and by the type", () => {
    expect(
      attempt(() => wasm.checkMediaDelivery(ref("a") as never, "audio" as never)),
    ).toHaveProperty("thrown");
  });

  test("page fetches", () => {
    const inputs = [
      ...pageFetches(),
      ...mutants(pageFetches()[0]),
      ...mutants({
        title: { state: "failed", value: { message: "m" } },
        icon: { state: "available", value: embedded("image/png", "QUJD") },
      }),
    ];
    for (const fetch of inputs) {
      const expected = attempt(() => wasm.checkPageFetch(fetch as never));
      const actual = attempt(() => {
        const parsed = parsePageFetch(fetch);
        checkPageFetch(parsed);
      });
      agree(snippet(fetch), expected, actual);
    }
    console.error(`page fetch cases: ${inputs.length}`);
  });

  test("tweet states", () => {
    const inputs = [
      ...tweetStates(),
      ...mutants(
        available(
          tweetData({
            text: "link 🌱 two",
            links: [link(0, 4), link(10, 13)],
            media: [
              picture(),
              picture({
                kind: "video",
                delivery: embedded("video/mp4", MP4_BYTES),
                poster: ref("p.png"),
              }),
            ],
            author: {
              name: "n",
              handle: "h",
              profileHref: "https://x.com/h",
              avatar: ref("a.png"),
            },
          }),
        ),
      ),
      ...mutants({
        state: "unavailable",
        value: { reason: { kind: "failed", value: { message: "m" } } },
      }),
      ...mutants({ state: "unavailable", value: { reason: { kind: "missing" } } }),
      ...mutants({ state: "not-requested" }),
    ];
    for (const state of inputs) {
      const expected = attempt(() => wasm.checkTweetState(state as never));
      const actual = attempt(() => {
        const parsed = parseTweetState(state);
        checkTweetState(parsed);
      });
      agree(snippet(state), expected, actual);
    }
    console.error(`tweet state cases: ${inputs.length}`);
  });
});

const TITLE_FRAGMENTS = [
  "<title>",
  "</title>",
  "<TITLE >",
  "<title lang=ja>",
  "<title>Plain</title>",
  "<title>\n  Page &lt;1&gt;  </title>",
  "<title>  </title>",
  "<title>\u0085x\u0085</title>",
  "<title>\ufeffx\ufeff</title>",
  "<title>\u2003x\u3000</title>",
  "<title>\u00a0</title>",
  "<title><b>x</b></title>",
  '<meta property="og:title" content="A &amp; B">',
  "<meta property='og:title' content='A &amp; B'>",
  '<meta name="og:title" content="by name">',
  "<META CONTENT='&#x3042;' NAME='og:title'>",
  '<meta content="first" property="og:title">',
  "<meta content=\"first\" name='og:title'>",
  '<meta property="og:title" content="">',
  '<meta property="og:title" content="it\'s">',
  "<meta property='og:title' content=\"mixed'>",
  '<meta property="og:title"\ncontent="multi\nline">',
  '<meta property="og:TITLE" content="upper">',
  '<meta property="og:title" content=nospace>',
  '<meta property="og:title">',
  '<meta property="og:description" content="other">',
  '<meta property="og:title" content="a" /><meta property="og:title" content="b">',
  "<meta",
  "<meta>",
  "<meta >",
  'property="og:title"',
  'content="x"',
  "&amp;",
  "&AMP;",
  "&Amp;",
  "&lt;",
  "&GT;",
  "&quot;",
  "&apos;",
  "&nbsp;",
  "&#38;",
  "&#x26;",
  "&#X26;",
  "&#x2F;",
  "&#0;",
  "&#x0;",
  "&#00000000000000000000065;",
  "&#x00000000000000000000041;",
  "&#xD800;",
  "&#xdfff;",
  "&#xE000;",
  "&#x10FFFF;",
  "&#x110000;",
  "&#1114111;",
  "&#1114112;",
  "&#4294967295;",
  "&#4294967296;",
  "&#99999999999999999999999;",
  "&#xFFFFFFFFFFFFFFFFFFFF;",
  "&#x;",
  "&#;",
  "&#x1g;",
  "&#12a;",
  "&amp",
  "&amp ;",
  "& amp;",
  "&unknown;",
  "&ſ;",
  "&\u212a;",
  "&amp;amp;",
  "&&amp;",
  "&#38;amp;",
  "&#x1F331;",
  "&#128049;",
  "&copy;",
  "&AMP",
  "\ud800",
  "\u{1f331}",
  "日本語",
  " ",
  "\n",
  "<",
  ">",
  '"',
  "'",
  "=",
];

const SCALE = Number(process.env.FUZZ ?? 1);

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function htmlCases(): string[] {
  const found = [...TITLE_FRAGMENTS];
  const random = seeded(7);
  for (let index = 0; index < 4000 * SCALE; index += 1) {
    const length = 1 + Math.floor(random() * 6);
    let html = "";
    for (let part = 0; part < length; part += 1) {
      html += TITLE_FRAGMENTS[Math.floor(random() * TITLE_FRAGMENTS.length)];
    }
    found.push(html);
  }
  found.push(
    `<title>${"a ".repeat(20000)}</title>`,
    `<meta ${"x".repeat(20000)}`,
    `<title>Fallback</title><meta property="og:title" content="A &amp; B">`,
    `<p>no title</p>`,
    "",
  );
  return found;
}

describe("the TypeScript page title agrees with WASM", () => {
  test("every fragment and random concatenation", () => {
    const inputs = htmlCases();
    for (const html of inputs) {
      const expected = attempt(() => wasm.interpretPageTitle(html));
      const actual = attempt(() => interpretPageTitle(html));
      agree(snippet(html), expected, actual);
    }
    console.error(`page title cases: ${inputs.length}`);
  }, 600000);
});

function resultCases(): [string, string][] {
  const found: [string, string][] = [];
  const text = JSON.stringify(RESULT_TWEET);
  found.push(["1", text], ["1", JSON.stringify(RESULT_TWEET, null, 2)]);
  for (let end = 0; end <= text.length; end += 1) found.push(["9", text.slice(0, end)]);
  for (let start = 0; start < text.length; start += 7) found.push(["9", text.slice(start)]);
  const random = seeded(11);
  const glyphs = [
    '"',
    "\\",
    "{",
    "}",
    "[",
    "]",
    ",",
    ":",
    " ",
    "\n",
    "0",
    "1",
    "-",
    ".",
    "e",
    "E",
    "+",
    "t",
    "n",
    "u",
    "\u00e9",
    "\u{1f331}",
    "\u0000",
    "\u001f",
    "/",
    "x",
  ];
  for (let index = 0; index < 6000 * SCALE; index += 1) {
    let mutated = text;
    const edits = 1 + Math.floor(random() * 3);
    for (let edit = 0; edit < edits; edit += 1) {
      const position = Math.floor(random() * (mutated.length + 1));
      const glyph = glyphs[Math.floor(random() * glyphs.length)] as string;
      const mode = Math.floor(random() * 3);
      if (mode === 0) mutated = mutated.slice(0, position) + glyph + mutated.slice(position);
      else if (mode === 1) mutated = mutated.slice(0, position) + mutated.slice(position + 1);
      else mutated = mutated.slice(0, position) + glyph + mutated.slice(position + 1);
    }
    found.push(["9", mutated]);
  }
  const numbers = [
    "0",
    "1",
    "5",
    "5.0",
    "5.5",
    "-5",
    "-0",
    "1e3",
    "1E3",
    "1e-3",
    "0.5",
    "1e400",
    "-1e400",
    "0e999999999999",
    "1e999999999999",
    "1e-999999999999",
    "9007199254740991",
    "9007199254740992",
    "18446744073709551615",
    "18446744073709551616",
    "99999999999999999999",
    `1${"0".repeat(308)}`,
    `1${"0".repeat(309)}`,
    "4294967295",
    "4294967296",
    "01",
    "1.",
    ".5",
    "-",
    "+1",
    "1e",
    "1e+",
    "1ee1",
    "0x10",
    "NaN",
    "Infinity",
    "1.5e",
    "-.5",
    "00",
    "-01",
    "1e0000000001",
    "123456789012345678901234567890e-5",
  ];
  for (const number of numbers) {
    for (const key of ["favorite_count", "conversation_count"]) {
      found.push(["9", text.replace(/"favorite_count":5/, `"${key}":${number}`)]);
    }
    found.push(["9", text.replace('"width":640', `"width":${number}`)]);
    found.push(["9", text.replace('"height":360', `"height":${number}`)]);
  }
  found.push(
    ["1", "{}"],
    ["1", "[]"],
    ["1", "null"],
    ["1", "5"],
    ["1", '"x"'],
    ["1", ""],
    ["1", " "],
    ["1", "not json"],
    ["1", "\ufeff{}"],
    ["1", '{"__typename":"TweetTombstone","user":{}}'],
    ["1", '{"__typename":"TweetTombstone","user":5}'],
    ["1", '{"user":{"name":"a","screen_name":"b"}}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"t"}'],
    ["id\ud800", '{"user":{"name":"a","screen_name":"b"},"created_at":"x"}'],
    ["", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","id_str":5}'],
    ["", '{"user":{"name":"a","screen_name":"b/../c"},"created_at":"x"}'],
    [
      "1",
      '{"user":{"name":"a","screen_name":"b"},"created_at":"x","user":{"name":"c","screen_name":"d"}}',
    ],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\ud800"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\ud800"}'],
    [
      "1",
      '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\ud83c\\udf31 &amp;lt; &#x1F331;"}',
    ],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\udf31"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\ud83c"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\ud83c\\u0041"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\ud83cx"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\u00zz"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\u00"}'],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\q"}'],
    [
      "1",
      `{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"  $& $1 $$ \${x} \u3000  "}`,
    ],
    [
      "1",
      '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"a https://t.co/x b https://t.co/x","entities":{"urls":[{"url":"https://t.co/x","display_url":"$&"}]}}',
    ],
    [
      "1",
      '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"a","entities":{"urls":[{"url":"","display_url":"Z"}],"media":[{"url":""}]}}',
    ],
    [
      "1",
      '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"a","entities":{"urls":[5,{"url":1,"display_url":2},{"url":"a"}],"media":"x"}}',
    ],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"a","entities":[]}'],
    [
      "1",
      '{"user":{"name":"a","screen_name":"b"},"created_at":"x","mediaDetails":[5,null,{"media_url_https":5},{"media_url_https":"u","original_info":{"width":4294967296,"height":1}},{"media_url_https":"u","original_info":{"width":1,"height":1}},{"media_url_https":"u","original_info":[]},{"media_url_https":"u","original_info":{"width":0,"height":1}}]}',
    ],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","mediaDetails":{}}'],
    [
      "1",
      `{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":${2 ** 53},"conversation_count":0}`,
    ],
    ["1", '{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":"5"}'],
    ["1", `${"[".repeat(126)}${"]".repeat(126)}`],
    ["1", `${"[".repeat(127)}${"]".repeat(127)}`],
    ["1", `${"[".repeat(128)}${"]".repeat(128)}`],
    ["1", `${"[".repeat(200)}`],
    ["1", `{"a":${"[".repeat(125)}${"]".repeat(125)}}`],
    ["1", `{"a":${"[".repeat(126)}${"]".repeat(126)}}`],
    ["1", `{"a":${'{"a":'.repeat(126)}1${"}".repeat(126)}}`],
    ["1", `{"a":${'{"a":'.repeat(127)}1${"}".repeat(127)}}`],
    ["1", '{\n\n  "a": tru\n}'],
    ["1", '{\r\n"a":\r\n}'],
    ["1", '{"user":{"name":"é","screen_name":"b"},"created_at":"x"} x'],
    ["1", '{"user":{"name":"é","screen_name":"b"},"created_at":"x"}\n\n  \n'],
    ["1", '{"a":1,}'],
    ["1", "[1,]"],
    ["1", "[1 2]"],
    ["1", '{"a" 1}'],
    ["1", '{"a":1 "b":2}'],
    ["1", "{1:2}"],
    ["1", "{'a':1}"],
    ["1", '{"a":1,,}'],
    ["1", "{,}"],
    ["1", "[,]"],
    ["1", "nul"],
    ["1", "nulx"],
    ["1", "tru"],
    ["1", "truex"],
    ["1", "f"],
    ["1", "falsey"],
    ["1", '"abc'],
    ["1", '"a\nb"'],
    ["1", '"a\u0001b"'],
    ["1", '"a\\'],
    ["1", '"\\u12'],
    ["1", '"\\ud83c\\'],
    ["1", '"\\ud83c\\u'],
    ["1", '"\\ud83c\\u00'],
  );
  return found;
}

describe("the TypeScript tweet result reader agrees with WASM", () => {
  test("a valid result, every prefix, random mutations, numbers and hostile documents", () => {
    const inputs = resultCases();
    let failed = 0;
    for (const [id, json] of inputs) {
      const expected = attempt(() => wasm.interpretTweetResult(id, json));
      const actual = attempt(() => interpretTweetResult(id, json));
      if (
        "returned" in expected &&
        JSON.stringify(expected.returned).includes("Invalid tweet result JSON")
      )
        failed += 1;
      expect(canonical(actual), snippet(json)).toBe(canonical(expected));
    }
    expect(failed).toBeGreaterThan(1000);
    console.error(`tweet result cases: ${inputs.length} (${failed} malformed documents)`);
  }, 600000);
});

test("the corpus tally", () => {
  console.error(JSON.stringify(tally));
});
