import { expect, test } from "bun:test";
import { interpretTweetResult } from "../../src/tweet-card/fetch.ts";
import { checkTweetState, type TweetState } from "../../src/tweet-card/state.ts";

const reference = (value: string) => ({ type: "reference", reference: value });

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
    createdAt: { type: "original", value: "2026-10-12T15:04:05Z" },
    counts: { replies: null, reposts: null, likes: 3, quotes: null, views: null, bookmarks: null },
    media: [],
    ...over,
  };
}

const available = (value: unknown) => ({ type: "available", value });
const photo = (over: Record<string, unknown> = {}) => ({
  type: "image",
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

test("an available tweet is accepted", () => {
  const state = available(data());
  expect(() => checkTweetState(state as TweetState)).not.toThrow();
});

test("a profile href that is not absolute is rejected", () => {
  expect(
    rejection(
      available(data({ author: { name: "n", handle: "h", profileHref: "/h", avatar: null } })),
    ),
  ).toStartWith('Unsafe delivery or metadata reference "/h": ');
});

test("an avatar of a video type is rejected", () => {
  const avatar = { type: "embedded", mediaType: "video/mp4", bytes: "" };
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
  const delivery = { type: "embedded", mediaType: "image/png", bytes: "" };
  expect(rejection(available(data({ media: [photo({ type: "video", delivery })] })))).toBe(
    'Expected an video MIME type, got "image/png"',
  );
});

test("a poster is checked as an image", () => {
  const poster = { type: "embedded", mediaType: "video/mp4", bytes: "" };
  expect(
    rejection(
      available(data({ media: [photo({ type: "video", delivery: reference("v.mp4"), poster })] })),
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
  if (state.type !== "available")
    throw new Error(`Expected an available tweet: ${JSON.stringify(state)}`);
  return state.value;
}

function failure(json: string): string {
  const state = interpretTweetResult("1", json);
  if (state.type !== "failed") throw new Error(`Expected a failure: ${JSON.stringify(state)}`);
  return state.message;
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
    type: "original",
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
    type: "image",
    delivery: reference("https://pbs.twimg.com/p.jpg"),
    alt: "代替",
    dimensions: { width: 640, height: 360 },
    poster: null,
  } as never);
});

test("a photo without original_info has no dimensions", () => {
  expect(interpreted(RESULT).media[1]?.dimensions).toBeNull();
});

test("a read result passes the same check as any other tweet", () => {
  expect(() => checkTweetState({ type: "available", value: interpreted(RESULT) })).not.toThrow();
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
    type: "missing",
  });
});

test("a result without a user is a missing tweet", () => {
  expect(interpretTweetResult("1", "{}")).toEqual({ type: "missing" });
});

test("a result whose user is not an object is a missing tweet", () => {
  expect(interpretTweetResult("1", '{"user":"x"}')).toEqual({ type: "missing" });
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

test("dimensions are kept up to the largest safe integer and left out above it", () => {
  const dimensions = (width: string, height: string) =>
    interpreted(
      `{"user":{"name":"a","screen_name":"b"},"created_at":"x","mediaDetails":[{"media_url_https":"u","original_info":{"width":${width},"height":${height}}}]}`,
    ).media[0]?.dimensions;
  expect(dimensions("4294967296", "9007199254740991")).toEqual({
    width: 4294967296,
    height: 9007199254740991,
  });
  expect(dimensions("9007199254740992", "9")).toBeNull();
});
