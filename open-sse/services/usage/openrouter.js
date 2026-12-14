import { fetchWithTimeout, U } from "./shared.js";

function getNextReset(reset) {
  if (reset === "daily") {
    const date = new Date();
    date.setUTCHours(24, 0, 0, 0);
    return date.toISOString();
  }

  if (reset === "weekly") {
    const date = new Date();
    const daysUntilMonday = (8 - date.getUTCDay()) % 7 || 7;
    date.setUTCDate(date.getUTCDate() + daysUntilMonday);
    date.setUTCHours(0, 0, 0, 0);
    return date.toISOString();
  }

  if (reset === "monthly") {
    const date = new Date();
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString();
  }

  return null;
}

/** Fetch the current key's own usage and configured spend cap. */
export async function getOpenRouterUsage(apiKey, proxyOptions = null) {
  if (!apiKey) return { message: "OpenRouter API key not available." };

  try {
    const response = await fetchWithTimeout(
      U("openrouter").url,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      },
      10000,
      proxyOptions,
    );

    if (response.status === 401 || response.status === 403) {
      return { message: "OpenRouter API key invalid or not permitted to read its usage." };
    }
    if (!response.ok) {
      return { message: `OpenRouter usage API error (${response.status}).` };
    }

    const payload = await response.json();
    const data = payload?.data;
    if (!data || typeof data !== "object") {
      return { message: "OpenRouter did not return usage details for this key." };
    }

    const usage = Number(data.usage);
    const limit = data.limit === null || data.limit === undefined ? null : Number(data.limit);
    const remaining = data.limit_remaining === null || data.limit_remaining === undefined
      ? null
      : Number(data.limit_remaining);
    const quotas = {};

    if (Number.isFinite(limit) && limit > 0) {
      const safeUsage = Number.isFinite(usage) ? Math.max(0, usage) : Math.max(0, limit - (remaining ?? limit));
      const safeRemaining = Number.isFinite(remaining) ? Math.max(0, remaining) : Math.max(0, limit - safeUsage);
      quotas["Gasto da chave (USD)"] = {
        used: safeUsage,
        total: limit,
        remaining: safeRemaining,
        remainingPercentage: Math.max(0, Math.min(100, (safeRemaining / limit) * 100)),
        resetAt: getNextReset(data.limit_reset),
        unlimited: false,
      };
    } else if (Number.isFinite(usage)) {
      const formatUsd = (amount) => new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "USD",
      }).format(Math.max(0, amount));
      const usagePeriods = [
        ["hoje", data.usage_daily],
        ["na semana", data.usage_weekly],
        ["no mês", data.usage_monthly],
      ]
        .filter(([, amount]) => Number.isFinite(Number(amount)))
        .map(([period, amount]) => `${period}: ${formatUsd(Number(amount))}`);

      return {
        plan: data.is_free_tier ? "Free tier" : "OpenRouter",
        message: `Uso acumulado desta chave: ${formatUsd(usage)}. Sem limite de gasto configurado${usagePeriods.length ? `; ${usagePeriods.join(" · ")}` : ""}.`,
      };
    }

    if (Object.keys(quotas).length === 0) {
      return { message: "OpenRouter returned no spend or usage values for this key." };
    }

    return {
      plan: data.is_free_tier ? "Free tier" : "OpenRouter",
      quotas,
    };
  } catch (error) {
    return { message: `OpenRouter usage lookup failed: ${error.message}` };
  }
}
