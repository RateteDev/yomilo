import { expect, test } from "bun:test";
import { checkTweetState, parseTweetState } from "../../src/tweet-card/state.ts";
import { interpretTweetResult } from "../../src/tweet-card.ts";

const reference = (value: string) => ({ kind: "reference", value: { reference: value } });

function data(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "1",
    author: {
      name: "投稿者",
      handle: "example",
      profileHref: "https://x.com/example",
      avatar: null,
    },
    text: "取得したポスト",
    createdAt: { kind: "original", value: "2026-10-12T15:04:05Z" },
    counts: { replies: null, reposts: null, likes: 3, quotes: null, views: null, bookmarks: null },
    links: [],
    media: [],
    ...over,
  };
}

const available = (value: unknown) => ({ state: "available", value });
const link = (start: number, end: number, href = "https://example.com/x") => ({ start, end, href });
const photo = (over: Record<string, unknown> = {}) => ({
  kind: "image",
  delivery: reference("https://pbs.twimg.com/a.jpg"),
  alt: null,
  dimensions: null,
  poster: null,
  ...over,
});

function accepts(value: unknown) {
  const state = parseTweetState(value);
  checkTweetState(state);
  return state;
}

function rejection(value: unknown): string {
  try {
    accepts(value);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("The tweet state was accepted");
}

const LINKS_MESSAGE =
  "Tweet links must have ordered, nonoverlapping UTF-8 byte ranges within the original text";

test("an available tweet is accepted", () => {
  const state = available(data());
  expect(accepts(state)).toEqual(state as never);
});

test("a created time in unix seconds is accepted", () => {
  const state = available(data({ createdAt: { kind: "unix-seconds", value: 1_600_000_000 } }));
  expect(accepts(state)).toEqual(state as never);
});

test("a created time in unix milliseconds is accepted", () => {
  const state = available(
    data({ createdAt: { kind: "unix-milliseconds", value: 1_600_000_000_123 } }),
  );
  expect(accepts(state)).toEqual(state as never);
});

test("a missing tweet is accepted", () => {
  const state = { state: "unavailable", value: { reason: { kind: "missing" } } };
  expect(accepts(state)).toEqual(state as never);
});

test("a failed tweet is accepted", () => {
  const state = {
    state: "unavailable",
    value: { reason: { kind: "failed", value: { message: "Tweet fetch failed" } } },
  };
  expect(accepts(state)).toEqual(state as never);
});

test("a tweet that was not requested is accepted", () => {
  expect(accepts({ state: "not-requested" })).toEqual({ state: "not-requested" });
});

test("absent optional fields are read as null", () => {
  const state = accepts(
    available(
      data({
        author: { name: "n", handle: "h", profileHref: "https://x.com/h" },
        counts: {},
        media: [{ kind: "image", delivery: reference("a.jpg") }],
      }),
    ),
  );
  expect(state).toMatchObject({
    value: {
      author: { avatar: null },
      counts: { likes: null },
      media: [{ alt: null, dimensions: null, poster: null }],
    },
  });
});

test("links in order and adjacent to each other are accepted", () => {
  const state = available(data({ text: "one two", links: [link(0, 3), link(3, 4), link(4, 7)] }));
  expect(accepts(state)).toEqual(state as never);
});

test("overlapping links are rejected", () => {
  expect(
    rejection(available(data({ text: "link one two", links: [link(0, 8), link(5, 12)] }))),
  ).toBe(LINKS_MESSAGE);
});

test("links out of order are rejected", () => {
  expect(
    rejection(available(data({ text: "link one two", links: [link(5, 8), link(0, 4)] }))),
  ).toBe(LINKS_MESSAGE);
});

test("a link whose range is empty is rejected", () => {
  expect(rejection(available(data({ text: "abc", links: [link(1, 1)] })))).toBe(LINKS_MESSAGE);
});

test("a link that ends past the text is rejected", () => {
  expect(rejection(available(data({ text: "abc", links: [link(0, 4)] })))).toBe(LINKS_MESSAGE);
});

test("a link that ends exactly at the end of the text is accepted", () => {
  const state = available(data({ text: "abc", links: [link(0, 3)] }));
  expect(accepts(state)).toEqual(state as never);
});

test("the range of a link is counted in UTF-8 bytes, so a four-byte character fills 0 to 4", () => {
  const state = available(data({ text: "\u{1f331}", links: [link(0, 4)] }));
  expect(accepts(state)).toEqual(state as never);
});

test("a link that ends inside a four-byte character is rejected", () => {
  expect(rejection(available(data({ text: "\u{1f331}", links: [link(0, 2)] })))).toBe(
    LINKS_MESSAGE,
  );
});

test("a link that starts inside a three-byte character is rejected", () => {
  expect(rejection(available(data({ text: "日本", links: [link(1, 6)] })))).toBe(LINKS_MESSAGE);
});

test("a link with an unsafe href is rejected", () => {
  expect(
    rejection(available(data({ text: "abc", links: [link(0, 3, "javascript:alert(1)")] }))),
  ).toBe(
    'Unsafe delivery or metadata reference "javascript:alert(1)": Reference must use a safe, unambiguous URI scheme',
  );
});

test("a link with a relative href is rejected because link hrefs must be absolute", () => {
  expect(rejection(available(data({ text: "abc", links: [link(0, 3, "a/b")] })))).toStartWith(
    'Unsafe delivery or metadata reference "a/b": ',
  );
});

test("a profile href that is not absolute is rejected", () => {
  expect(
    rejection(
      available(data({ author: { name: "n", handle: "h", profileHref: "/h", avatar: null } })),
    ),
  ).toStartWith('Unsafe delivery or metadata reference "/h": ');
});

test("an avatar of a video type is rejected", () => {
  const avatar = { kind: "embedded", value: { mediaType: "video/mp4", bytes: "" } };
  expect(
    rejection(
      available(
        data({ author: { name: "n", handle: "h", profileHref: "https://x.com/h", avatar } }),
      ),
    ),
  ).toBe('Expected an image MIME type, got "video/mp4"');
});

test("media whose width is zero is rejected", () => {
  expect(
    rejection(available(data({ media: [photo({ dimensions: { width: 0, height: 360 } })] }))),
  ).toBe("Tweet media dimensions must be positive");
});

test("media whose height is zero is rejected", () => {
  expect(
    rejection(available(data({ media: [photo({ dimensions: { width: 640, height: 0 } })] }))),
  ).toBe("Tweet media dimensions must be positive");
});

test("a video delivery is checked as a video", () => {
  const delivery = { kind: "embedded", value: { mediaType: "image/png", bytes: "" } };
  expect(rejection(available(data({ media: [photo({ kind: "video", delivery })] })))).toBe(
    'Expected an video MIME type, got "image/png"',
  );
});

test("a poster is checked as an image", () => {
  const poster = { kind: "embedded", value: { mediaType: "video/mp4", bytes: "" } };
  expect(
    rejection(
      available(data({ media: [photo({ kind: "video", delivery: reference("v.mp4"), poster })] })),
    ),
  ).toBe('Expected an image MIME type, got "video/mp4"');
});

test("a count above the largest exact JavaScript integer is rejected", () => {
  expect(rejection(available(data({ counts: { likes: Number.MAX_SAFE_INTEGER + 1 } })))).toBe(
    "Invalid tweet state.value.counts.likes: expected an integer from 0 to 9007199254740991",
  );
});

test("a negative count is rejected", () => {
  expect(rejection(available(data({ counts: { likes: -1 } })))).toBe(
    "Invalid tweet state.value.counts.likes: expected an integer from 0 to 9007199254740991",
  );
});

test("a fractional count is rejected", () => {
  expect(rejection(available(data({ counts: { likes: 1.5 } })))).toStartWith(
    "Invalid tweet state.value.counts.likes: ",
  );
});

test("a field of the tweet that does not exist is rejected", () => {
  expect(rejection(available(data({ verified: true })))).toBe(
    'Invalid tweet state.value: unknown field "verified"',
  );
});

test("a tweet without its text is rejected", () => {
  expect(rejection(available(data({ text: undefined })))).toBe(
    'Invalid tweet state.value: missing field "text"',
  );
});

test("a created time of an unknown kind is rejected", () => {
  expect(rejection(available(data({ createdAt: { kind: "iso", value: "x" } })))).toBe(
    'Invalid tweet state.value.createdAt.kind: expected one of "original", "unix-seconds", "unix-milliseconds"',
  );
});

test("a media kind other than image or video is rejected", () => {
  expect(rejection(available(data({ media: [photo({ kind: "audio" })] })))).toBe(
    'Invalid tweet state.value.media[0].kind: expected "image" or "video"',
  );
});

test("a state that does not exist is rejected", () => {
  expect(rejection({ state: "deleted" })).toBe(
    'Invalid tweet state.state: expected one of "available", "unavailable", "not-requested"',
  );
});

test("a shape error is reported before an unsafe reference found earlier in the tweet", () => {
  expect(
    rejection(
      available(
        data({
          author: { name: "n", handle: "h", profileHref: "javascript:1", avatar: null },
          counts: { likes: "3" },
        }),
      ),
    ),
  ).toBe("Invalid tweet state.value.counts.likes: expected an integer from 0 to 9007199254740991");
});

const RESULT = `{
  "id_str": "20",
  "text": "a &amp; b https://t.co/x https://t.co/m",
  "created_at": "2006-03-21T20:50:14.000Z",
  "favorite_count": 5,
  "entities": {
    "urls": [{"url": "https://t.co/x", "display_url": "example.com"}],
    "media": [{"url": "https://t.co/m"}]
  },
  "user": {
    "name": "jack",
    "screen_name": "jack",
    "profile_image_url_https": "https://pbs.twimg.com/a.jpg"
  },
  "mediaDetails": [
    {"type": "video", "media_url_https": "https://pbs.twimg.com/p.jpg",
     "original_info": {"width": 640, "height": 360}, "ext_alt_text": "代替"},
    {"type": "photo", "media_url_https": "https://pbs.twimg.com/q.jpg"}
  ]
}`;

function interpreted(json: string, id = "1") {
  const state = interpretTweetResult(id, json);
  if (state.state !== "available")
    throw new Error(`Expected an available tweet: ${JSON.stringify(state)}`);
  return state.value;
}

function failure(json: string): string {
  const state = interpretTweetResult("1", json);
  if (state.state !== "unavailable" || state.value.reason.kind !== "failed") {
    throw new Error(`Expected a failure: ${JSON.stringify(state)}`);
  }
  return state.value.reason.value.message;
}

test("the id of the result wins over the requested id", () => {
  expect(interpreted(RESULT, "1").id).toBe("20");
});

test("the requested id is used when the result has none", () => {
  const json = '{"user":{"name":"a","screen_name":"b"},"created_at":"x"}';
  expect(interpreted(json, "77").id).toBe("77");
});

test("the text decodes entities, expands short links and drops the attachment link", () => {
  expect(interpreted(RESULT).text).toBe("a & b example.com");
});

test("the profile href is built from the handle", () => {
  expect(interpreted(RESULT).author.profileHref).toBe("https://x.com/jack");
});

test("the avatar is a reference to the profile image", () => {
  expect(interpreted(RESULT).author.avatar).toEqual(
    reference("https://pbs.twimg.com/a.jpg") as never,
  );
});

test("the created time keeps the original text", () => {
  expect(interpreted(RESULT).createdAt).toEqual({
    kind: "original",
    value: "2006-03-21T20:50:14.000Z",
  });
});

test("likes come from favorite_count", () => {
  expect(interpreted(RESULT).counts.likes).toBe(5);
});

test("replies are zero when the result has no conversation_count", () => {
  expect(interpreted(RESULT).counts.replies).toBe(0);
});

test("reposts are unknown", () => {
  expect(interpreted(RESULT).counts.reposts).toBeNull();
});

test("a video entry is read as an image preview with its size and alt text", () => {
  expect(interpreted(RESULT).media[0]).toEqual({
    kind: "image",
    delivery: reference("https://pbs.twimg.com/p.jpg"),
    alt: "代替",
    dimensions: { width: 640, height: 360 },
    poster: null,
  } as never);
});

test("a photo without original_info has no dimensions", () => {
  expect(interpreted(RESULT).media[1]?.dimensions).toBeNull();
});

test("the links of the text are not read", () => {
  expect(interpreted(RESULT).links).toEqual([]);
});

test("a read result passes the same check as any other tweet", () => {
  expect(() => accepts({ state: "available", value: interpreted(RESULT) })).not.toThrow();
});

test("an entity that is not a string leaves the text unchanged", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"t","entities":{"urls":[{"url":1,"display_url":"d"}]}}';
  expect(interpreted(json).text).toBe("t");
});

test("a replacement text is inserted as written, without dollar patterns", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"go https://t.co/x","entities":{"urls":[{"url":"https://t.co/x","display_url":"$&"}]}}';
  expect(interpreted(json).text).toBe("go $&");
});

test("only the first occurrence of a short link is replaced", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"u u","entities":{"urls":[{"url":"u","display_url":"D"}]}}';
  expect(interpreted(json).text).toBe("D u");
});

test("a tombstone is a missing tweet", () => {
  expect(interpretTweetResult("1", '{"__typename":"TweetTombstone","user":{}}')).toEqual({
    state: "unavailable",
    value: { reason: { kind: "missing" } },
  });
});

test("a result without a user is a missing tweet", () => {
  expect(interpretTweetResult("1", "{}")).toEqual({
    state: "unavailable",
    value: { reason: { kind: "missing" } },
  });
});

test("a result whose user is not an object is a missing tweet", () => {
  expect(interpretTweetResult("1", '{"user":"x"}')).toEqual({
    state: "unavailable",
    value: { reason: { kind: "missing" } },
  });
});

test("a result without an author name fails", () => {
  expect(failure('{"user":{"screen_name":"b"},"created_at":"x"}')).toBe(
    "Tweet result has no author name or handle",
  );
});

test("a result without created_at fails", () => {
  expect(failure('{"user":{"name":"a","screen_name":"b"}}')).toBe("Tweet result has no created_at");
});

test("text that is not JSON fails with the position of the first bad byte", () => {
  expect(failure("not json")).toBe("Invalid tweet result JSON: expected ident at line 1 column 2");
});

test("an empty response fails as the end of the input", () => {
  expect(failure("")).toBe(
    "Invalid tweet result JSON: EOF while parsing a value at line 1 column 0",
  );
});

test("a response cut inside an object fails as the end of the object", () => {
  expect(failure('{"user":{"name":"a"')).toBe(
    "Invalid tweet result JSON: EOF while parsing an object at line 1 column 19",
  );
});

test("a response cut inside a string fails as the end of the string", () => {
  expect(failure('{"user":"ab')).toBe(
    "Invalid tweet result JSON: EOF while parsing a string at line 1 column 11",
  );
});

test("a trailing comma fails", () => {
  expect(failure('{"a":1,}')).toBe("Invalid tweet result JSON: trailing comma at line 1 column 8");
});

test("characters after the document fail", () => {
  expect(failure("{} x")).toBe("Invalid tweet result JSON: trailing characters at line 1 column 4");
});

test("a key that is not a string fails", () => {
  expect(failure("{1:2}")).toBe(
    "Invalid tweet result JSON: key must be a string at line 1 column 2",
  );
});

test("a missing colon fails", () => {
  expect(failure('{"a" 1}')).toBe("Invalid tweet result JSON: expected `:` at line 1 column 6");
});

test("a missing comma between array items fails", () => {
  expect(failure("[1 2]")).toBe(
    "Invalid tweet result JSON: expected `,` or `]` at line 1 column 4",
  );
});

test("a bad escape fails", () => {
  expect(failure('"\\q"')).toBe("Invalid tweet result JSON: invalid escape at line 1 column 3");
});

test("a raw control character in a string fails", () => {
  expect(failure('"a\nb"')).toBe(
    "Invalid tweet result JSON: control character (\\u0000-\\u001F) found while parsing a string at line 2 column 0",
  );
});

test("a lone surrogate escape fails", () => {
  expect(failure('"\\ud83c"')).toBe(
    "Invalid tweet result JSON: unexpected end of hex escape at line 1 column 8",
  );
});

test("a leading zero in a number fails", () => {
  expect(failure("01")).toBe("Invalid tweet result JSON: invalid number at line 1 column 2");
});

test("a number too large for a double fails as out of range", () => {
  expect(failure("1e400")).toBe(
    "Invalid tweet result JSON: number out of range at line 1 column 5",
  );
});

test("nesting deeper than 127 levels fails", () => {
  expect(failure("[".repeat(128))).toBe(
    "Invalid tweet result JSON: recursion limit exceeded at line 1 column 128",
  );
});

test("nesting of 127 levels is read", () => {
  expect(interpretTweetResult("1", `${"[".repeat(127)}${"]".repeat(127)}`)).toEqual({
    state: "unavailable",
    value: { reason: { kind: "missing" } },
  });
});

test("a count that is not an exact JavaScript integer makes the read throw", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":9007199254740992}';
  expect(() => interpretTweetResult("1", json)).toThrow(
    "JSON integers must fit JavaScript's exact integer range",
  );
});

test("a count written as a float is read as zero", () => {
  const json = '{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":5.0}';
  expect(interpreted(json).counts.likes).toBe(0);
});

test("a negative count is read as zero", () => {
  const json = '{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":-5}';
  expect(interpreted(json).counts.likes).toBe(0);
});

test("a later duplicate key replaces the earlier one", () => {
  const json = '{"user":{"name":"a","screen_name":"b"},"created_at":"x","created_at":"y"}';
  expect(interpreted(json).createdAt).toEqual({ kind: "original", value: "y" });
});

test("the unicode escapes of a surrogate pair join into one character", () => {
  const json = '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"\\ud83c\\udf31"}';
  expect(interpreted(json).text).toBe("\u{1f331}");
});

test("zero or missing dimensions leave the dimensions out", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","mediaDetails":[{"media_url_https":"u","original_info":{"width":0,"height":9}}]}';
  expect(interpreted(json).media[0]?.dimensions).toBeNull();
});
