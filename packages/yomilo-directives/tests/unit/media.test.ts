import { expect, test } from "bun:test";
import { acceptMediaDelivery, type MediaKind } from "../../src/media.ts";

const reference = (value: string) => ({ kind: "reference", value: { reference: value } });
const embedded = (mediaType: string, bytes = "QUJD") => ({
  kind: "embedded",
  value: { mediaType, bytes },
});

function rejection(value: unknown, kind: MediaKind = "image"): string {
  try {
    acceptMediaDelivery(value, kind);
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("The delivery was accepted");
}

test("an https reference is accepted for an image", () => {
  const delivery = reference("https://example.com/reference.png");
  expect(acceptMediaDelivery(delivery, "image")).toEqual(delivery as never);
});

test("a relative reference is accepted for a video", () => {
  const delivery = reference("clips/reference.mp4");
  expect(acceptMediaDelivery(delivery, "video")).toEqual(delivery as never);
});

test("an embedded image whose MIME type carries parameters is accepted", () => {
  const delivery = embedded("image/svg+xml; charset=utf-8");
  expect(acceptMediaDelivery(delivery, "image")).toEqual(delivery as never);
});

test("the major type of an embedded delivery is compared without regard to ASCII case", () => {
  const delivery = embedded("VIDEO/mp4");
  expect(acceptMediaDelivery(delivery, "video")).toEqual(delivery as never);
});

test("an embedded delivery with empty bytes is accepted", () => {
  const delivery = embedded("image/png", "");
  expect(acceptMediaDelivery(delivery, "image")).toEqual(delivery as never);
});

test("a javascript reference is rejected with the reference and the reason", () => {
  expect(rejection(reference("javascript:alert(1)"))).toBe(
    'Unsafe delivery or metadata reference "javascript:alert(1)": Reference must use a safe, unambiguous URI scheme',
  );
});

test("a protocol-relative reference is rejected", () => {
  expect(rejection(reference("//example.com/a.png"))).toStartWith(
    'Unsafe delivery or metadata reference "//example.com/a.png": ',
  );
});

test("a data reference is rejected", () => {
  expect(rejection(reference("data:image/png;base64,AAAA"))).toStartWith(
    "Unsafe delivery or metadata reference ",
  );
});

test("an embedded video type is rejected for an image", () => {
  expect(rejection(embedded("video/mp4"))).toBe('Expected an image MIME type, got "video/mp4"');
});

test("an embedded image type is rejected for a video", () => {
  expect(rejection(embedded("image/png"), "video")).toBe(
    'Expected an video MIME type, got "image/png"',
  );
});

test("a media type without a slash is rejected as invalid", () => {
  expect(rejection(embedded("image"))).toBe('Invalid media type "image"');
});

test("a media type with an empty subtype is rejected", () => {
  expect(rejection(embedded("image/"))).toBe('Expected an image MIME type, got "image/"');
});

test("a media type with a space inside the subtype is rejected", () => {
  expect(rejection(embedded("image/p ng"))).toBe('Expected an image MIME type, got "image/p ng"');
});

test("a media type with a second slash in the subtype is rejected", () => {
  expect(rejection(embedded("image/png/x"))).toBe('Expected an image MIME type, got "image/png/x"');
});

test("a media type with a non-ASCII parameter is rejected", () => {
  expect(rejection(embedded("image/png; name=é"))).toBe(
    'Expected an image MIME type, got "image/png; name=é"',
  );
});

test("a media type with a control character in a parameter is rejected", () => {
  expect(rejection(embedded("image/png;\u0001"))).toBe(
    'Expected an image MIME type, got "image/png;\\u{1}"',
  );
});

test("bytes that are not base64 are rejected", () => {
  expect(rejection(embedded("image/png", "!!!!"))).toBe(
    "Invalid media delivery.value.bytes: expected canonical base64",
  );
});

test("base64 without its padding is rejected", () => {
  expect(rejection(embedded("image/png", "QQ"))).toBe(
    "Invalid media delivery.value.bytes: expected canonical base64",
  );
});

test("base64 whose last symbol carries nonzero spare bits is rejected", () => {
  expect(rejection(embedded("image/png", "QR=="))).toBe(
    "Invalid media delivery.value.bytes: expected canonical base64",
  );
});

test("a delivery of an unknown kind is rejected", () => {
  expect(rejection({ kind: "stream", value: { reference: "a.png" } })).toBe(
    'Invalid media delivery.kind: expected one of "reference", "embedded"',
  );
});

test("a reference delivery without its reference is rejected", () => {
  expect(rejection({ kind: "reference", value: {} })).toBe(
    'Invalid media delivery.value: missing field "reference"',
  );
});

test("a delivery that is not an object is rejected", () => {
  expect(rejection("https://example.com/a.png")).toBe("Invalid media delivery: expected an object");
});

test("a reference with a lone surrogate is rejected", () => {
  expect(rejection(reference("a\ud800"))).toBe(
    "Invalid media delivery.value.reference: expected a string without lone surrogates",
  );
});
