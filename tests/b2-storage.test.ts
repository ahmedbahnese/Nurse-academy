import { describe, expect, it } from "vitest";
import {
  assertValidObjectPath,
  canonicalUri,
  getB2Config,
  isB2Configured,
  isB2MediaEnabled,
  presignUrl,
  uriEncode,
  type B2Config,
} from "../lib/b2-storage";

const config: B2Config = {
  keyId: "test-key-id",
  applicationKey: "test-application-key",
  bucket: "nurse-academy-media",
  endpoint: "s3.eu-central-003.backblazeb2.com",
  region: "eu-central-003",
};

describe("getB2Config / isB2Configured", () => {
  it("is unconfigured when any required var is missing", () => {
    expect(isB2Configured({})).toBe(false);
    expect(getB2Config({ B2_KEY_ID: "k", B2_APPLICATION_KEY: "s", B2_BUCKET: "b" })).toBeNull();
  });

  it("derives the region from a B2 endpoint and strips the scheme", () => {
    const parsed = getB2Config({
      B2_KEY_ID: "k",
      B2_APPLICATION_KEY: "s",
      B2_BUCKET: "b",
      B2_ENDPOINT: "https://s3.eu-central-003.backblazeb2.com/",
    });
    expect(parsed).toEqual({ keyId: "k", applicationKey: "s", bucket: "b", endpoint: "s3.eu-central-003.backblazeb2.com", region: "eu-central-003" });
  });

  it("explicit B2_REGION wins; unknown endpoint without region is unconfigured", () => {
    expect(
      getB2Config({ B2_KEY_ID: "k", B2_APPLICATION_KEY: "s", B2_BUCKET: "b", B2_ENDPOINT: "s3.example.com", B2_REGION: "eu-1" })?.region
    ).toBe("eu-1");
    expect(getB2Config({ B2_KEY_ID: "k", B2_APPLICATION_KEY: "s", B2_BUCKET: "b", B2_ENDPOINT: "s3.example.com" })).toBeNull();
  });
});

describe("isB2MediaEnabled", () => {
  const env = {
    B2_KEY_ID: "k",
    B2_APPLICATION_KEY: "s",
    B2_BUCKET: "b",
    B2_ENDPOINT: "s3.eu-central-003.backblazeb2.com",
  };
  it("needs BOTH full config and the explicit flag", () => {
    expect(isB2MediaEnabled(env)).toBe(false);
    expect(isB2MediaEnabled({ ...env, B2_MEDIA_ENABLED: "0" })).toBe(false);
    expect(isB2MediaEnabled({ ...env, B2_MEDIA_ENABLED: "1" })).toBe(true);
    expect(isB2MediaEnabled({ B2_MEDIA_ENABLED: "1" })).toBe(false);
  });
});

describe("presignUrl SigV4", () => {
  it("matches the AWS documentation presigned-URL test vector", () => {
    // AWS SigV4 docs example: GET examplebucket/test.txt, AKIAIOSFODNN7EXAMPLE,
    // 2013-05-24T00:00:00Z, expires 86400, us-east-1.
    const aws: B2Config = {
      keyId: "AKIAIOSFODNN7EXAMPLE",
      applicationKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      bucket: "examplebucket",
      endpoint: "s3.amazonaws.com",
      region: "us-east-1",
    };
    const url = presignUrl(aws, "GET", "test.txt", { expiresInSeconds: 86400, now: new Date("2013-05-24T00:00:00Z") });
    expect(url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt" +
        "?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
        "&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request" +
        "&X-Amz-Date=20130524T000000Z" +
        "&X-Amz-Expires=86400" +
        "&X-Amz-SignedHeaders=host" +
        "&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404"
    );
  });

  it("presigns a B2 GET for the existing storage_path scheme", () => {
    const url = new URL(
      presignUrl(config, "GET", "course/11111111-2222-4333-8444-555555555555/lesson-abc-video.mp4", {
        expiresInSeconds: 300,
        now: new Date("2026-12-30T12:00:00Z"),
      })
    );
    expect(url.host).toBe("nurse-academy-media.s3.eu-central-003.backblazeb2.com");
    expect(url.pathname).toBe("/course/11111111-2222-4333-8444-555555555555/lesson-abc-video.mp4");
    expect(url.searchParams.get("X-Amz-Credential")).toBe("test-key-id/20261230/eu-central-003/s3/aws4_request");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
    // The secret itself never appears in the URL.
    expect(url.href).not.toContain("test-application-key");
  });

  it("binds content-type into PUT signatures and clamps expiry", () => {
    const put = new URL(presignUrl(config, "PUT", "media/x-file.pdf", { contentType: "application/pdf", expiresInSeconds: 99999999 }));
    expect(put.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host");
    expect(put.searchParams.get("X-Amz-Expires")).toBe("604800");
    const get = new URL(presignUrl(config, "GET", "media/x-file.pdf", { expiresInSeconds: 0 }));
    expect(get.searchParams.get("X-Amz-Expires")).toBe("1");
    // Different method/content-type must not share a signature.
    expect(put.searchParams.get("X-Amz-Signature")).not.toBe(get.searchParams.get("X-Amz-Signature"));
  });

  it("is deterministic for the same inputs and clock", () => {
    const now = new Date("2026-12-30T12:00:00Z");
    expect(presignUrl(config, "GET", "a/b.mp4", { now })).toBe(presignUrl(config, "GET", "a/b.mp4", { now }));
  });
});

describe("path encoding + validation", () => {
  it("encodes segments but keeps slashes", () => {
    expect(canonicalUri("course/id/my file (1).mp4")).toBe("/course/id/my%20file%20%281%29.mp4");
    expect(uriEncode("a+b")).toBe("a%2Bb");
  });

  it("rejects traversal / absolute / empty-segment paths", () => {
    for (const bad of ["", "/etc/passwd", "../secret", "course/../secret", "course//file.mp4", "course\\file.mp4"]) {
      expect(() => assertValidObjectPath(bad)).toThrow();
    }
    expect(() => assertValidObjectPath("course/uuid/lesson-uuid-file.mp4")).not.toThrow();
  });
});
