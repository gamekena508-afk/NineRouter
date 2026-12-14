"use client";
import { getAvailableQuotaLabel, getDepletedQuotaLabel } from "./quotaBarLabels.js";

function getRemainingPercentage(quota) {
  const explicit = Number(quota?.remainingPercentage ?? quota?.remaining);
  if (Number.isFinite(explicit)) {
    return Math.max(0, Math.min(100, explicit));
  }

  const total = Number(quota?.total);
  const used = Number(quota?.used);
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(used)) return null;
  return Math.max(0, Math.min(100, ((total - used) / total) * 100));
}

function getUnsupportedProviderDetail(provider) {
  const details = {
    "byteplus": "A franquia gratuita é específica da conta/modelo; a consulta de consumo exige credenciais de gestão BytePlus, não apenas a chave de inferência.",
    "cloudflare-ai": "A leitura diária precisa de Account Analytics:Read no token Cloudflare; a franquia de 10.000 neurônios é compartilhada pela conta.",
    "gemini": "A cota grátis varia por projeto e modelo; o saldo é exibido no AI Studio, não por uma consulta com a API key.",
    "groq": "Os limites por modelo aparecem nos headers de respostas de inferência; consultar isso enviaria uma chamada que pode consumir requisição da cota.",
    "nvidia": "Os limites variam por modelo/conta e não há endpoint de saldo restante disponível para esta chave.",
    "ollama": "A consulta lê a API de saldo incluído; só exibe barra quando a franquia grátis está identificada. Créditos comprados ficam fora.",
    "opencode-zen": "A API de uso fornece histórico do workspace, mas não uma cota grátis restante para esta chave.",
  };
  return details[provider] || "Esta conexão não oferece uma consulta de cota compatível no 9Router.";
}

function formatResetCountdown(resetAt) {
  if (!resetAt) return null;
  const timestamp = new Date(resetAt).getTime();
  if (!Number.isFinite(timestamp)) return null;
  const seconds = Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
  if (seconds === 0) return "reinicia agora";
  if (seconds < 60) return `reinicia em ${seconds} s`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `reinicia em ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) return `reinicia em ${hours} h${restMinutes ? ` ${restMinutes} min` : ""}`;
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return `reinicia em ${days} d${restHours ? ` ${restHours} h` : ""}`;
}

function formatQuotaCount(value) {
  const number = Number(value);
  return Number.isFinite(number) ? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(number) : null;
}

function summarizeQuotaCounts(quotas = []) {
  const lines = quotas.flatMap((quota) => {
    const total = Number(quota?.total);
    const used = Number(quota?.used);
    const remaining = Number(quota?.remaining);
    const unit = String(quota?.unit || "");
    if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(used)) return [];
    const safeRemaining = Number.isFinite(remaining) ? remaining : Math.max(0, total - used);
    const usedText = formatQuotaCount(used);
    const totalText = formatQuotaCount(total);
    const remainingText = formatQuotaCount(safeRemaining);
    const name = String(quota?.name || "").trim();
    const prefix = name ? `${name}: ` : "";
    if (unit === "requests/day") return [`${prefix}${usedText} de ${totalText} pedidos/dia usados; ${remainingText} restantes`];
    if (unit === "tokens/minute") return [`${prefix}${usedText} de ${totalText} tokens/min usados; ${remainingText} restantes`];
    if (unit === "requests") return [`${prefix}${usedText} de ${totalText} requisições grátis usadas; ${remainingText} restantes`];
    if (unit === "tokens") return [`${prefix}${usedText} de ${totalText} tokens usados; ${remainingText} restantes`];
    if (unit === "USD") return [`${prefix}US$ ${usedText} de US$ ${totalText} da franquia usados; US$ ${remainingText} restantes`];
    if (unit === "%") return [`${prefix}${remainingText}% restantes`];
    return [`${prefix}${usedText} de ${totalText} usados; ${remainingText} restantes`];
  });
  const visible = lines.slice(0, 3);
  if (lines.length > visible.length) visible.push(`+${lines.length - visible.length} limites`);
  return visible.join(" · ");
}

export default function ConnectionQuotaBar({
  connection,
  quota,
  isLoading,
  error,
}) {
  let state = "unknown";
  let remainingPercentage = null;
  let label = "Saldo não consultável";
  let detail = "O provedor não informa um limite numérico por esta integração.";

  if (isLoading) {
    state = "loading";
    label = "Consultando cota…";
    detail = "A barra será atualizada quando a conta responder.";
  } else if (error) {
    state = "error";
    label = "Falha ao consultar";
    detail = "A cota desta conta não pôde ser confirmada agora.";
  } else if (connection?.quotaAvailable === false) {
    detail = getUnsupportedProviderDetail(connection.provider);
  } else if (quota?.message && /sem limite de gasto configurado/i.test(quota.message)) {
    detail = "A conta informa uso, mas não configurou um limite para esta chave.";
  } else {
    const measurableQuotas = (quota?.quotas || [])
      .map((item) => getRemainingPercentage(item))
      .filter((value) => value !== null);

    if (measurableQuotas.length > 0) {
      remainingPercentage = Math.round(
        measurableQuotas.reduce((sum, value) => sum + value, 0) / measurableQuotas.length,
      );
      const availableCount = measurableQuotas.filter((value) => value > 0).length;
      if (availableCount === 0) {
        state = "depleted";
        label = getDepletedQuotaLabel(connection?.provider);
        detail = `${measurableQuotas.length} de ${measurableQuotas.length} limites desta conta estão zerados.`;
      } else {
        state = "available";
        label = getAvailableQuotaLabel(connection?.provider);
        detail = `${availableCount} de ${measurableQuotas.length} limites desta conta ainda têm saldo.`;
      }
    }
  }
  if (quota?.message) detail = quota.message;

  const dotClass = {
    available: "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.16)]",
    depleted: "bg-red-500 shadow-[0_0_0_3px_rgba(239,68,68,0.16)]",
    loading: "bg-amber-400 animate-pulse",
    error: "bg-amber-400",
    unknown: "bg-slate-400 dark:bg-slate-500",
  }[state];
  const barClass = remainingPercentage === null
    ? "bg-slate-400/40 dark:bg-slate-500/40"
    : remainingPercentage <= 5
      ? "bg-red-500"
      : remainingPercentage <= 30
        ? "bg-amber-400"
        : "bg-emerald-500";
  const nextResetAt = (quota?.quotas || [])
    .map((item) => item.resetAt)
    .filter((value) => value && Number.isFinite(new Date(value).getTime()))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0];
  const resetCountdown = formatResetCountdown(nextResetAt);
  const quotaCounts = summarizeQuotaCounts(quota?.quotas || []);
  if (quotaCounts) detail = [quota?.message, quotaCounts].filter(Boolean).join(" · ");

  return (
    <div
      className="rounded-lg border border-black/5 bg-black/[0.025] px-2.5 py-2 dark:border-white/5 dark:bg-white/[0.025]"
      role="group"
      aria-label={`Cota da conta ${connection?.provider || "provedor"}`}
      title={detail}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`size-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
          <span className="truncate text-[11px] font-semibold text-text-primary">{label}</span>
        </div>
        {remainingPercentage !== null && (
          <span className="shrink-0 text-[10px] tabular-nums text-text-muted">
            {remainingPercentage}% restante
          </span>
        )}
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10"
        role="progressbar"
        aria-label="Percentual médio restante das cotas desta conta"
        aria-valuemin={remainingPercentage === null ? undefined : 0}
        aria-valuemax={remainingPercentage === null ? undefined : 100}
        aria-valuenow={remainingPercentage === null ? undefined : remainingPercentage}
        aria-valuetext={remainingPercentage === null ? detail : `${remainingPercentage}% restante`}
      >
        <div
          className={`h-full rounded-full transition-[width,background-color] duration-500 ${barClass}`}
          style={{ width: `${remainingPercentage ?? 0}%` }}
        />
      </div>
      {remainingPercentage === null ? (
        <p className="mt-1.5 text-[10px] leading-snug text-text-muted">{detail}</p>
      ) : quota?.quotas?.length ? (
        <p className="mt-1.5 text-[10px] leading-snug text-text-muted">
          {detail} · {quota.quotas.length} limites{resetCountdown ? ` · ${resetCountdown}` : ""}
        </p>
      ) : null}
    </div>
  );
}
