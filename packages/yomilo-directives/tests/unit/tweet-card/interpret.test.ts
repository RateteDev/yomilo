import { expect, test } from "bun:test";
import { interpretTweetResult } from "../../../src/tweet-card/interpret.ts";
import { checkTweetState } from "../../../src/tweet-card/state.ts";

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
     "original_info": {"width": 640, "height": 360}, "ext_alt_text": "代替"}
  ]
}`;

function interpreted(json: string) {
  const state = interpretTweetResult("1", json);
  if (state.type !== "available") {
    throw new Error(`Expected an available tweet: ${JSON.stringify(state)}`);
  }
  return state.value;
}

test("a result is read into the author, time, likes and media of the tweet", () => {
  expect(interpreted(RESULT)).toMatchObject({
    id: "20",
    author: {
      name: "jack",
      handle: "jack",
      profileHref: "https://x.com/jack",
      avatar: { type: "reference", reference: "https://pbs.twimg.com/a.jpg" },
    },
    createdAt: { type: "original", value: "2006-03-21T20:50:14.000Z" },
    counts: { likes: 5 },
    media: [
      {
        type: "image",
        delivery: { type: "reference", reference: "https://pbs.twimg.com/p.jpg" },
        alt: "代替",
        dimensions: { width: 640, height: 360 },
      },
    ],
  });
});

test("the text decodes entities, expands short links and drops the attachment link", () => {
  expect(interpreted(RESULT).text).toBe("a & b example.com");
});

test("a replacement text is inserted as written, without dollar patterns", () => {
  const json =
    '{"user":{"name":"a","screen_name":"b"},"created_at":"x","text":"go https://t.co/x","entities":{"urls":[{"url":"https://t.co/x","display_url":"$&"}]}}';
  expect(interpreted(json).text).toBe("go $&");
});

test("a read result passes the same check as any other tweet", () => {
  expect(() => checkTweetState({ type: "available", value: interpreted(RESULT) })).not.toThrow();
});

test("a tombstone or a result without a user is a missing tweet", () => {
  for (const json of ['{"__typename":"TweetTombstone","user":{}}', "{}", '{"user":"x"}']) {
    expect(interpretTweetResult("1", json)).toEqual({ type: "missing" });
  }
});

test("a result without an author or a time, or that is not JSON, fails", () => {
  for (const json of [
    '{"user":{"screen_name":"b"},"created_at":"x"}',
    '{"user":{"name":"a","screen_name":"b"}}',
    "not json",
  ]) {
    expect(interpretTweetResult("1", json).type).toBe("failed");
  }
});
