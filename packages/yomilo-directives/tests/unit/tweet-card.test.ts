import { expect, test } from "bun:test";
import { interpretTweetResult } from "../../src/tweet-card/fetch.ts";
import { checkTweetState, type TweetState } from "../../src/tweet-card/state.ts";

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

function rejection(value: unknown): string {
  try {
    checkTweetState(value as TweetState);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("The tweet state was accepted");
}

const LINKS_MESSAGE =
  "Tweet links must have ordered, nonoverlapping UTF-8 byte ranges within the original text";

test("an available tweet is accepted", () => {
  const state = available(data());
  expect(() => checkTweetState(state as TweetState)).not.toThrow();
});

test("links in order and adjacent to each other are accepted", () => {
  const state = available(data({ text: "one two", links: [link(0, 3), link(3, 4), link(4, 7)] }));
  expect(() => checkTweetState(state as TweetState)).not.toThrow();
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
  expect(() => checkTweetState(state as TweetState)).not.toThrow();
});

test("the range of a link is counted in UTF-8 bytes, so a four-byte character fills 0 to 4", () => {
  const state = available(data({ text: "\u{1f331}", links: [link(0, 4)] }));
  expect(() => checkTweetState(state as TweetState)).not.toThrow();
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
  expect(() => checkTweetState({ state: "available", value: interpreted(RESULT) })).not.toThrow();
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

test("text that is not JSON fails as an invalid tweet result", () => {
  expect(failure("not json")).toStartWith("Invalid tweet result JSON: ");
});

test("a count that is not an exact JavaScript integer makes the read throw", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":9007199254740992}';
  expect(() => interpretTweetResult("1", json)).toThrow(
    "JSON integers must fit JavaScript's exact integer range",
  );
});

test("a negative count is read as zero", () => {
  const json = '{"user":{"name":"a","screen_name":"b"},"created_at":"x","favorite_count":-5}';
  expect(interpreted(json).counts.likes).toBe(0);
});

test("zero or missing dimensions leave the dimensions out", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","mediaDetails":[{"media_url_https":"u","original_info":{"width":0,"height":9}}]}';
  expect(interpreted(json).media[0]?.dimensions).toBeNull();
});
