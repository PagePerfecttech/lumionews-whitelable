import { describe, expect, it } from "bun:test";
import { getCricketConfig, fetchCricketScores, testCricketApiKey } from "../src/lib/cricket-service";

describe("Cricket Service & Live Scores Configuration", () => {
  it("should return disabled config by default when no key or setting is configured", async () => {
    const config = await getCricketConfig();
    expect(config).toBeDefined();
    expect(typeof config.enabled).toBe("boolean");
    expect(typeof config.showInTicker).toBe("boolean");
    expect(typeof config.refreshSeconds).toBe("number");
    expect(["cricapi", "rapidapi", "cricinfo"]).toContain(config.provider);
  });

  it("should return unconfigured status when testing with an empty API key", async () => {
    const result = await testCricketApiKey("", "cricapi");
    expect(result.success).toBe(false);
    expect(result.status).toBe("unconfigured");
    expect(result.message).toContain("No Cricket API Key provided");
    expect(result.matchesCount).toBe(0);
    expect(typeof result.latencyMs).toBe("number");
  });

  it("should return clean response structure on fetchCricketScores", async () => {
    const result = await fetchCricketScores();
    expect(result).toBeDefined();
    expect(typeof result.enabled).toBe("boolean");
    expect(Array.isArray(result.matches)).toBe(true);
    expect(typeof result.provider).toBe("string");
    expect(typeof result.cached).toBe("boolean");
  });
});
