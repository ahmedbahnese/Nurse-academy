import { describe, expect, it } from "vitest";
import { settingsTabFromHash } from "../lib/settings-tabs";

describe("settingsTabFromHash", () => {
  it("maps Sahty tab hashes", () => {
    expect(settingsTabFromHash("#personal")).toBe("personal");
    expect(settingsTabFromHash("#security")).toBe("security");
    expect(settingsTabFromHash("#preferences")).toBe("preferences");
  });
  it("keeps old aliases working", () => {
    expect(settingsTabFromHash("#profile")).toBe("personal");
    expect(settingsTabFromHash("#password")).toBe("security");
    expect(settingsTabFromHash("#settings")).toBe("preferences");
  });
  it("defaults unknown/empty to personal (no fake delete tab)", () => {
    expect(settingsTabFromHash("")).toBe("personal");
    expect(settingsTabFromHash("#delete")).toBe("personal");
    expect(settingsTabFromHash("#nope")).toBe("personal");
  });
});
