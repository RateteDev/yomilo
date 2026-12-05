import { expect, test } from "bun:test";
import { acceptMediaDelivery, type MediaDelivery } from "../../src/media.ts";

const reference = (value: string): MediaDelivery => ({
  type: "reference",
  reference: value,
});
const embedded = (mediaType: string, bytes = "QUJD"): MediaDelivery => ({
  type: "embedded",
  mediaType,
  bytes,
});

test("https, relative and embedded deliveries of the right kind are accepted", () => {
  for (const delivery of [
    reference("https://example.com/reference.png"),
    reference("images/reference.png"),
    embedded("image/svg+xml; charset=utf-8"),
  ]) {
    expect(acceptMediaDelivery(delivery, "image")).toEqual(delivery);
  }
});

test("script, protocol-relative and data references are rejected", () => {
  for (const value of [
    "javascript:alert(1)",
    "//example.com/a.png",
    "data:image/png;base64,AAAA",
  ]) {
    expect(() => acceptMediaDelivery(reference(value), "image")).toThrow(
      `Unsafe delivery or metadata reference ${JSON.stringify(value)}`,
    );
  }
});

test("an embedded delivery of the other kind is rejected", () => {
  expect(() => acceptMediaDelivery(embedded("video/mp4"), "image")).toThrow(
    'Expected an image MIME type, got "video/mp4"',
  );
});

test("media types that are not a plain type and subtype are rejected", () => {
  for (const mediaType of [
    "image",
    "image/",
    "image/p ng",
    "image/png/x",
    "image/png; name=é",
    "image/png;\u0001",
  ]) {
    expect(() => acceptMediaDelivery(embedded(mediaType), "image")).toThrow();
  }
});

test("embedded bytes that are not base64 are rejected", () => {
  expect(() => acceptMediaDelivery(embedded("image/png", '"><x'), "image")).toThrow(
    "Embedded media bytes must be canonical base64",
  );
});
