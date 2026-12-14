"use client";

import { useCallback, useEffect, useState } from "react";

export default function FreeCliQuotasPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/free-cli-quotas", { cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível consultar o uso local.");
      setData(await response.json());
    } catch (err) {
      setError(err?.message || "Consulta indisponível.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, data?.sessionHistory?.status === "scanning" ? 5_000 : 60_000);
    return () => clearInterval(timer);
  }, [refresh, data?.sessionHistory?.status]);

  const sessionHistory = data?.sessionHistory;
  const formatCount = value => Number(value || 0).toLocaleString("pt-BR");
  const formatTime = value => value ? new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";

  return (
    <section className="rounded-xl border border-[var(--border)] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-lg">Catálogo de cotas e uso</h2>
          <p className="text-xs opacity-75">
            Limite público do serviço versus uso que passou pelo 9Router. Saldo real só quando o provedor disponibiliza.
          </p>
        </div>
        <button type="button" className="rounded-lg border px-3 py-1.5 text-sm"
          onClick={refresh} disabled={loading}>
          {loading ? "Consultando..." : "Atualizar uso local"}
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      {data?.items?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs opacity-80">
              <tr>
                <th className="py-2 pr-3">Agente</th>
                <th className="py-2 pr-3">Cota gratuita publicada</th>
                <th className="py-2 pr-3">Reset</th>
                <th className="py-2 pr-3">Pedidos no 9Router hoje</th>
                <th className="py-2">Saldo da conta</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map(item => (
                <tr key={item.id} className="border-b border-[var(--border)] align-top">
                  <td className="py-3 pr-3 font-medium">
                    <a className="underline underline-offset-2" href={item.source}
                      target="_blank" rel="noopener noreferrer">{item.name}</a>
                    <div className="font-mono text-xs opacity-60">{item.cli}</div>
                  </td>
                  <td className="py-3 pr-3">
                    {item.allowance}
                    <p className="mt-1 text-xs opacity-60">{item.caveat}</p>
                  </td>
                  <td className="py-3 pr-3">{item.reset}</td>
                  <td className="py-3 pr-3">
                    {item.routedToday.toLocaleString("pt-BR")}
                    <div className="text-xs opacity-60">
                      {item.tokensToday.toLocaleString("pt-BR")} tokens observados
                    </div>
                  </td>
                  <td className="py-3 text-xs">Não disponível pela API pública</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="border-t border-[var(--border)] pt-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-semibold">Histórico local das sessões CLI</h3>
            <p className="text-xs opacity-70">Uso encontrado nos arquivos locais do Antigravity, Codex CLI e Claude Code. Não é o saldo da conta.</p>
          </div>
          <span className="text-xs opacity-60">
            {sessionHistory?.status === "scanning"
              ? `Indexando ${formatCount(sessionHistory.progress?.filesDone)} de ${formatCount(sessionHistory.progress?.filesTotal)} arquivos`
              : sessionHistory?.checkedAt ? `Lido ${formatTime(sessionHistory.checkedAt)}` : "Preparando leitura local"}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {(sessionHistory?.items || []).map(item => {
            const hasTokens = item.tokensAvailable !== false && item.totals;
            return (
              <article key={item.id} className="min-w-0 rounded-xl border border-[var(--border)] bg-black/[0.02] p-3 dark:bg-white/[0.025]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-medium">{item.name}</h4>
                    <p className="text-xs opacity-60">{item.cli} · {item.sourceLabel}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] ${item.available ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"}`}>
                    {item.available ? "Local" : "Sem histórico"}
                  </span>
                </div>
                {hasTokens ? (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-black/[0.035] p-2 dark:bg-white/[0.04]">
                        <div className="text-[10px] uppercase tracking-wide opacity-60">Hoje · tokens</div>
                        <div className="mt-1 text-lg font-semibold">{formatCount(item.today?.totalTokens)}</div>
                        <div className="text-[10px] opacity-60">{formatCount(item.today?.requests)} chamadas com uso</div>
                      </div>
                      <div className="rounded-lg bg-black/[0.035] p-2 dark:bg-white/[0.04]">
                        <div className="text-[10px] uppercase tracking-wide opacity-60">Histórico · tokens</div>
                        <div className="mt-1 text-lg font-semibold">{formatCount(item.totals.totalTokens)}</div>
                        <div className="text-[10px] opacity-60">{formatCount(item.sessions)} sessões · {formatCount(item.events)} chamadas</div>
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      <div className="flex justify-between gap-2"><dt className="opacity-65">Entrada</dt><dd className="font-mono">{formatCount(item.totals.inputTokens)}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="opacity-65">Cache lido</dt><dd className="font-mono">{formatCount(item.totals.cacheReadInputTokens)}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="opacity-65">Cache criado</dt><dd className="font-mono">{formatCount(item.totals.cacheWriteInputTokens)}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="opacity-65">Saída</dt><dd className="font-mono">{formatCount(item.totals.outputTokens)}</dd></div>
                      {item.totals.reasoningOutputTokens > 0 && (
                        <div className="col-span-2 flex justify-between gap-2"><dt className="opacity-65">Raciocínio (incluído na saída)</dt><dd className="font-mono">{formatCount(item.totals.reasoningOutputTokens)}</dd></div>
                      )}
                    </dl>
                    <p className="mt-2 text-[10px] opacity-55">Última atividade: {formatTime(item.lastAt)}{item.scanStatus === "scanning" ? " · atualização em andamento" : ""}</p>
                  </>
                ) : item.id === "antigravity" && item.available ? (
                  <div className="mt-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-black/[0.035] p-2 dark:bg-white/[0.04]"><div className="text-[10px] uppercase tracking-wide opacity-60">Conversas locais</div><div className="mt-1 text-lg font-semibold">{formatCount(item.sessions)}</div></div>
                      <div className="rounded-lg bg-black/[0.035] p-2 dark:bg-white/[0.04]"><div className="text-[10px] uppercase tracking-wide opacity-60">Últimos 7 dias</div><div className="mt-1 text-lg font-semibold">{formatCount(item.last7Days)}</div></div>
                    </div>
                    <p className="text-xs opacity-65">O histórico do Antigravity não registra contagens de tokens. O painel de cotas das contas conectadas continua abaixo.</p>
                    <p className="text-[10px] opacity-55">Última conversa alterada: {formatTime(item.lastAt)}</p>
                  </div>
                ) : (
                  <p className="mt-3 text-xs opacity-65">{sessionHistory?.status === "scanning" ? "Lendo as sessões locais; os totais aparecem conforme o histórico é indexado." : "Nenhum histórico local disponível neste perfil."}</p>
                )}
              </article>
            );
          })}
        </div>
        <p className="text-[10px] opacity-60">Os dados são agregados localmente; nenhum prompt, resposta, nome de arquivo ou credencial é enviado pela API do painel. Cache de entrada e raciocínio são detalhamentos, não devem ser somados novamente ao total.</p>
      </div>
      <p className="text-xs opacity-70">
        Não subtraímos solicitações roteadas da cota do provedor: uma tarefa pode disparar
        várias chamadas, a cota pode ser compartilhada com o site/IDE e parte do uso não passa
        por este 9Router. Para conexões com endpoint de quota, veja a tabela de contas abaixo.
      </p>
    </section>
  );
}
