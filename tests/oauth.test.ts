import { describe, expect, it } from "vitest";
import { OAUTH_PROVIDER_IDS, oauthProviderBrand, parseOAuthProvider } from "../lib/oauth";

describe("parseOAuthProvider", () => {
  it("accepts the two supported providers", () => {
    expect(parseOAuthProvider("google")).toBe("google");
    expect(parseOAuthProvider("azure")).toBe("azure");
  });

  it("rejects anything else, including Apple (removed Batch 9) and the display name Microsoft", () => {
    expect(parseOAuthProvider("apple")).toBeNull();
    expect(parseOAuthProvider("microsoft")).toBeNull();
    expect(parseOAuthProvider("Google")).toBeNull();
    expect(parseOAuthProvider("facebook")).toBeNull();
    expect(parseOAuthProvider("")).toBeNull();
    expect(parseOAuthProvider(null)).toBeNull();
    expect(parseOAuthProvider(undefined)).toBeNull();
  });
});

describe("oauth provider list", () => {
  it("lists exactly google and azure", () => {
    expect([...OAUTH_PROVIDER_IDS]).toEqual(["google", "azure"]);
  });

  it("labels azure as Microsoft for users", () => {
    expect(oauthProviderBrand("azure")).toBe("Microsoft");
    expect(oauthProviderBrand("google")).toBe("Google");
  });
});
