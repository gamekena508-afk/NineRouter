import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../../open-sse/utils/proxyFetch.js", () => ({
  proxyAwareFetch: vi.fn(),
}));

import { proxyAwareFetch } from "../../open-sse/utils/proxyFetch.js";
import { getUsageForProvider } from "../../open-sse/services/usage.js";
import { PROVIDERS } from "../../open-sse/providers/index.js";
import { USAGE_APIKEY_PROVIDERS } from "../../src/shared/constants/providers.js";

const ACCOUNT_ID = "a1b2c3d4e5f60123456789abcdef0123";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Cloudflare Workers AI quota", () => {
  beforeEach(() => vi.clearAllMocks());

  it("registers the API-key quota handler and reads today's account neurons", async () => {
    expect(PROVIDERS["cloudflare-ai"].usage.url).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect(USAGE_APIKEY_PROVIDERS).toContain("cloudflare-ai");
    proxyAwareFetch.mockResolvedValueOnce(jsonResponse({
      data: {
        viewer: {
          accounts: [{ aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: 2450 } }] }],
        },
      },
    }));

    const usage = await getUsageForProvider({
      provider: "cloudflare-ai",
      apiKey: "test-token",
      providerSpecificData: { accountId: ACCOUNT_ID },
    }, null);

    expect(usage.quotas["Workers AI grátis (neurônios/dia)"]).toMatchObject({
      used: 2450,
      total: 10_000,
      remaining: 7550,
      remainingPercentage: 75.5,
      resetAt: expect.any(String),
      recurring: true,
    });
    const [url, options] = proxyAwareFetch.mock.calls[0];
    expect(url).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect(options.method).toBe("POST");
    expect(options.headers.Authorization).toBe("Bearer test-token");
    expect(options.body).toContain(ACCOUNT_ID);
  });

  it("caps the displayed free allowance at zero instead of counting paid usage", async () => {
    proxyAwareFetch.mockResolvedValueOnce(jsonResponse({
      data: {
        viewer: {
          accounts: [{ aiInferenceAdaptiveGroups: [{ sum: { totalNeurons: 12_500 } }] }],
        },
      },
    }));

    const usage = await getUsageForProvider({
      provider: "cloudflare-ai",
      apiKey: "test-token",
      providerSpecificData: { accountId: ACCOUNT_ID },
    });

    expect(usage.quotas["Workers AI grátis (neurônios/dia)"]).toMatchObject({
      used: 10_000,
      total: 10_000,
      remaining: 0,
      remainingPercentage: 0,
    });
  });

  it("does not call Cloudflare without a valid account ID", async () => {
    const usage = await getUsageForProvider({
      provider: "cloudflare-ai",
      apiKey: "test-token",
      providerSpecificData: { accountId: "invalid" },
    });

    expect(usage.message).toMatch(/Account ID/);
    expect(proxyAwareFetch).not.toHaveBeenCalled();
  });

  it("reports missing analytics permission without exposing provider details", async () => {
    proxyAwareFetch.mockResolvedValueOnce(jsonResponse({ errors: [{ message: "permission denied" }] }));

    const usage = await getUsageForProvider({
      provider: "cloudflare-ai",
      apiKey: "test-token",
      providerSpecificData: { accountId: ACCOUNT_ID },
    });

    expect(usage.message).toContain("Account Analytics:Read");
  });
});
