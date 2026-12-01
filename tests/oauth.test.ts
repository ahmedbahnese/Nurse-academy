import { describe, expect, it } from "vitest";
import { OAUTH_PROVIDER_IDS, oauthProviderBrand, parseOAuthProvider } from "../lib/oauth";

describe("parseOAuthProvider", () => {
  it("accepts the three supported providers", () => {
    expect(parseOAuthProvider("google")).toBe("google");
    expect(parseOAuthProvider("apple")).toBe("apple");
    expect(parseOAuthProvider("azure")).toBe("azure");
  });

  it("rejects anything else, including the display name Microsoft", () => {
    expect(parseOAuthProvider("microsoft")).toBeNull();
    expect(parseOAuthProvider("Google")).toBeNull();
    expect(parseOAuthProvider("facebook")).toBeNull();
    expect(parseOAuthProvider("")).toBeNull();
    expect(parseOAuthProvider(null)).toBeNull();
    expect(parseOAuthProvider(undefined)).toBeNull();
  });
});

describe("oauth provider list", () => {
  it("lists exactly google, apple and azure", () => {
    expect([...OAUTH_PROVIDER_IDS]).toEqual(["google", "apple", "azure"]);
  });

  it("labels azure as Microsoft for users", () => {
    expect(oauthProviderBrand("azure")).toBe("Microsoft");
    expect(oauthProviderBrand("google")).toBe("Google");
    expect(oauthProviderBrand("apple")).toBe("Apple");
  });
});
