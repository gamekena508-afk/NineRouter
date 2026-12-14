"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { maskEmails, useEmailPrivacy } from "@/shared/components/EmailPrivacyProvider";

const REFRESH_MS = 15000;

function accountLabel(connection = {}) {
  return connection.displayName || connection.name || connection.email || connection.id?.slice(0, 8) || "Conta Codex";
}

function quotaRemaining(quota) {
  const value = Number(quota?.remaining);
  return Number.isFinite(value) ? Math.max(0, value) : null;
}

function formatReset(value) {
  if (!value) return "sem horário";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "sem horário";
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatEventTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "--:--";
  return date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function classifyRow(row) {
  if (!(row.connection.isActive ?? true)) return { key: "inactive", icon: "⚪", label: "DESLIGADA", tone: "text-text-muted" };
  if (row.error) return { key: "error", icon: "⚠️", label: "ERRO DE LEITURA", tone: "text-amber-500" };

  const session = row.raw?.quotas?.session;
  const weekly = row.raw?.quotas?.weekly;
  const sessionRemaining = quotaRemaining(session);
  const weeklyRemaining = quotaRemaining(weekly);

  if (weeklyRemaining === 0) return { key: "weekly", icon: "⛔", label: "LIMITE SEMANAL", tone: "text-red-500" };
  if (row.raw?.limitReached || sessionRemaining === 0) return { key: "session", icon: "🔴", label: "JANELA ESGOTADA", tone: "text-red-500" };
  if (sessionRemaining !== null && sessionRemaining <= 20) return { key: "warning", icon: "🟡", label: "QUASE NO LIMITE", tone: "text-amber-500" };
  return { key: "available", icon: "🟢", label: "DISPONÍVEL", tone: "text-emerald-500" };
}

function buildNarrative(details, labels) {
  const ordered = [...details].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const events = [];
  let lastLimited = null;
  let lastSuccessConnection = null;

  for (const detail of ordered) {
    const label = labels.get(detail.connectionId) || detail.connectionId?.slice(0, 8) || "conta";
    const isLimit = detail.status === "error" && Number(detail.response?.status) === 429;

    if (isLimit) {
      events.push({ key: detail.id, text: `🔴 ${formatEventTime(detail.timestamp)} · ${label} atingiu o limite da janela.` });
      lastLimited = { connectionId: detail.connectionId, label };
      continue;
    }

    if (detail.status === "success") {
      if (lastLimited && lastLimited.connectionId !== detail.connectionId) {
        events.push({ key: `${detail.id}-rotation`, text: `🔄 ${formatEventTime(detail.timestamp)} · Rotação: ${lastLimited.label} → ${label}.` });
        lastLimited = null;
      } else if (lastSuccessConnection !== detail.connectionId) {
        events.push({ key: detail.id, text: `🟢 ${formatEventTime(detail.timestamp)} · ${label} atendendo ${detail.model || "Codex"}.` });
      }
      lastSuccessConnection = detail.connectionId;
    }
  }

  return events.slice(-8).reverse();
}
export default function CodexHumanStatusCard({ onRequestReset, refreshSignal }) {
  const { masked } = useEmailPrivacy();
  const [rows, setRows] = useState([]);
  const [details, setDetails] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [dismissedPromptKey, setDismissedPromptKey] = useState(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [connectionsResponse, detailsResponse] = await Promise.all([
        fetch("/api/providers/client?provider=codex&page=1&pageSize=100&accountStatus=all&sort=priority", { cache: "no-store" }),
        fetch("/api/usage/request-details?page=1&pageSize=30&provider=codex", { cache: "no-store" }),
      ]);

      if (!connectionsResponse.ok) throw new Error("Falha ao carregar contas Codex");
      const connectionsPayload = await connectionsResponse.json();
      const codexConnections = (connectionsPayload.connections || []).filter((connection) => connection.provider === "codex");

      const nextRows = await Promise.all(codexConnections.map(async (connection) => {
        if (!(connection.isActive ?? true)) return { connection, raw: null, error: null };
        try {
          const response = await fetch(`/api/usage/${connection.id}`, { cache: "no-store" });
          const raw = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(raw.error || raw.message || `HTTP ${response.status}`);
          return { connection, raw, error: null };
        } catch (error) {
          return { connection, raw: null, error: error.message || "Falha ao ler quota" };
        }
      }));

      setRows(nextRows);
      if (detailsResponse.ok) {
        const detailPayload = await detailsResponse.json();
        setDetails(Array.isArray(detailPayload.details) ? detailPayload.details : []);
      }
      setLastUpdated(new Date());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const kick = setTimeout(refresh, 0);
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      clearTimeout(kick);
      clearInterval(timer);
    };
  }, [refresh, refreshSignal]);
  const labels = useMemo(() => new Map(rows.map((row) => [row.connection.id, maskEmails(accountLabel(row.connection), masked)])), [rows, masked]);
  const narrative = useMemo(() => buildNarrative(details, labels), [details, labels]);
  const activeRows = rows.filter((row) => row.connection.isActive ?? true);
  const classified = activeRows.map((row) => ({ row, state: classifyRow(row) }));
  const allBlocked = classified.length > 0 && classified.every(({ state }) => ["session", "weekly"].includes(state.key));
  const resetCandidates = classified
    .filter(({ row, state }) => ["session", "weekly"].includes(state.key) && Number(row.raw?.resetCredits?.availableCount || 0) > 0)
    .map(({ row }) => ({ row, count: Number(row.raw?.resetCredits?.availableCount || 0) }));
  const nowMs = lastUpdated?.getTime() || 0;
  const nextReset = classified
    .flatMap(({ row }) => [row.raw?.quotas?.session?.resetAt, row.raw?.quotas?.weekly?.resetAt])
    .filter(Boolean)
    .map((value) => new Date(value))
    .filter((date) => Number.isFinite(date.getTime()) && date.getTime() > nowMs)
    .sort((a, b) => a - b)[0];
  const blockedPromptKey = classified
    .filter(({ state }) => ["session", "weekly"].includes(state.key))
    .map(({ row }) => `${row.connection.id}:${row.raw?.quotas?.session?.resetAt || row.raw?.quotas?.weekly?.resetAt || "blocked"}`)
    .sort()
    .join("|");
  const showBlockedPrompt = allBlocked && dismissedPromptKey !== blockedPromptKey;

  if (!loading && rows.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-sky-500/20 bg-gradient-to-br from-sky-500/[0.07] via-surface to-emerald-500/[0.04] shadow-sm">
      <div className="flex flex-col gap-3 border-b border-black/10 px-4 py-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl">🧭</span>
            <h3 className="text-base font-semibold text-text-primary">Codex · Estado das contas</h3>
          </div>
          <p className="mt-1 text-xs text-text-muted">Quota humana: janela curta, semanal, rotação e créditos sem precisar interpretar HTTP 429.</p>
        </div>
        <button type="button" onClick={refresh} disabled={loading} className="h-8 rounded-lg border border-black/10 px-3 text-xs font-medium text-text-primary hover:bg-black/5 disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/5">
          {loading ? "Atualizando…" : "Atualizar agora"}
        </button>
      </div>
      <div className="grid gap-3 p-4 lg:grid-cols-2">
        {rows.map((row) => {
          const state = classifyRow(row);
          const session = row.raw?.quotas?.session;
          const weekly = row.raw?.quotas?.weekly;
          const credits = Number(row.raw?.resetCredits?.availableCount || 0);
          return (
            <div key={row.connection.id} className="rounded-xl border border-black/10 bg-white/55 p-3 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-text-primary">{maskEmails(accountLabel(row.connection), masked)}</div>
                  <div className={`mt-0.5 text-[11px] font-semibold ${state.tone}`}>{state.icon} {state.label}</div>
                </div>
                <span className="rounded-full bg-black/[0.04] px-2 py-1 text-[10px] text-text-muted dark:bg-white/[0.05]">prioridade {row.connection.priority || "—"}</span>
              </div>

              {row.error ? (
                <p className="mt-3 text-xs text-amber-500">⚠️ {row.error}</p>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-black/[0.03] p-2 dark:bg-white/[0.04]">
                    <div className="text-[10px] uppercase tracking-wide text-text-muted">Janela curta</div>
                    <div className="mt-1 font-semibold text-text-primary">{session ? `${session.used ?? "?"}% usada` : "sem dados"}</div>
                    <div className="mt-0.5 text-[10px] text-text-muted">volta {formatReset(session?.resetAt)}</div>
                  </div>
                  <div className="rounded-lg bg-black/[0.03] p-2 dark:bg-white/[0.04]">
                    <div className="text-[10px] uppercase tracking-wide text-text-muted">Semanal</div>
                    <div className="mt-1 font-semibold text-text-primary">{weekly ? `${weekly.used ?? "?"}% usada` : "sem dados"}</div>
                    <div className="mt-0.5 text-[10px] text-text-muted">resta {weekly?.remaining ?? "?"}%</div>
                  </div>
                  <div className="rounded-lg bg-black/[0.03] p-2 dark:bg-white/[0.04]">
                    <div className="text-[10px] uppercase tracking-wide text-text-muted">Reset</div>
                    <div className="mt-1 font-semibold text-text-primary">💳 {credits} crédito{credits === 1 ? "" : "s"}</div>
                    <div className="mt-0.5 text-[10px] text-text-muted">nunca automático</div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {showBlockedPrompt && (
        <div className="mx-4 mb-4 rounded-xl border border-red-500/25 bg-red-500/[0.07] p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="text-sm font-semibold text-text-primary">⏸ Todas as contas Codex estão temporariamente limitadas.</div>
              <p className="mt-1 text-xs text-text-muted">
                {nextReset ? `Próxima janela volta por volta de ${formatReset(nextReset)}.` : "Ainda não há horário de reset disponível."}
                {resetCandidates.length ? " Há crédito de reset disponível, mas ele só será usado com tua confirmação." : " Nenhum crédito de reset disponível nas contas bloqueadas."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {resetCandidates.map(({ row, count }) => (
                <button
                  key={row.connection.id}
                  type="button"
                  onClick={() => onRequestReset?.(row.connection, count)}
                  className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Usar 1 crédito · {maskEmails(accountLabel(row.connection), masked)}
                </button>
              ))}
              <button type="button" onClick={() => setDismissedPromptKey(blockedPromptKey)} className="rounded-lg border border-black/10 px-3 py-2 text-xs font-medium text-text-primary hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/5">
                Esperar reset
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="border-t border-black/10 px-4 py-3 dark:border-white/10">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div className="text-xs font-semibold text-text-primary">🧾 Linha do tempo humana</div>
          <div className="text-[10px] text-text-muted">{lastUpdated ? `atualizado ${lastUpdated.toLocaleTimeString("pt-BR")}` : "carregando"}</div>
        </div>
        <div className="space-y-1.5">
          {narrative.length ? narrative.map((event) => (
            <div key={event.key} className="rounded-lg bg-black/[0.025] px-3 py-2 text-[11px] text-text-secondary dark:bg-white/[0.03]">{event.text}</div>
          )) : (
            <div className="rounded-lg bg-black/[0.025] px-3 py-2 text-[11px] text-text-muted dark:bg-white/[0.03]">Sem eventos recentes do Codex.</div>
          )}
        </div>
      </div>
    </section>
  );
}
