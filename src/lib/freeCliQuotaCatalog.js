// Public free-tier policies. These are NOT account balances.
// Verified against vendor documentation on 2026-11-23.
export const FREE_CLI_QUOTA_CATALOG = [
  { id: "kilo", name: "Kilo Code", cli: "kilo", routers: ["kilocode", "kilo"],
    allowance: "Até 200 solicitações/hora/IP (Auto Free)", reset: "janela de 1 hora",
    numericLimit: 200, numericUnit: "requests/hour/IP",
    source: "https://kilo.ai/docs/getting-started/rate-limits-and-costs",
    caveat: "Teto do gateway; limites adicionais do provedor podem valer." },
  { id: "freebuff", name: "Freebuff", cli: "freebuff", routers: ["freebuff"],
    allowance: "5 horas/dia em acesso limitado (4 h via VPN/proxy); modelos experimentais a custo zero",
    reset: "diária", numericLimit: 5, numericUnit: "hours/day (limited region)",
    source: "https://github.com/CodebuffAI/freebuff",
    caveat: "Horas ponderadas pelo modelo. CLI interativa; sem headless oficial." },
  { id: "kiro", name: "Kiro", cli: "kiro-cli", routers: ["kiro"],
    allowance: "50 créditos/mês", reset: "mensal",
    numericLimit: 50, numericUnit: "credits/month",
    source: "https://kiro.dev/pricing/",
    caveat: "Cada tarefa pode consumir frações ou múltiplos créditos; saldo só na conta." },
  { id: "junie", name: "Junie Lite", cli: "junie", routers: ["junie"],
    allowance: "Praticamente ilimitado; não há número público fixo", reset: "capacidade dinâmica",
    numericLimit: null, numericUnit: null,
    source: "https://junie.jetbrains.com/docs/junie-lite.html",
    caveat: "Modelo/teto variam; uso gratuito na CLI com conta JetBrains." },
  { id: "opencode", name: "OpenCode Free", cli: "opencode", routers: ["opencode", "opencode-zen", "opencode-go"],
    allowance: "Modelos Free com teto diário não divulgado", reset: "diária",
    numericLimit: null, numericUnit: null,
    source: "https://opencode.ai/docs/console/models/",
    caveat: "Não confundir modelos Free com modelos de preço por token." },
  { id: "hermes", name: "Hermes / Nous Portal", cli: "hermes", routers: ["hermes", "nous"],
    allowance: "Plano gratuito: modelos Free, taxa padrão não numerada", reset: "não publicado",
    numericLimit: null, numericUnit: null,
    source: "https://portal.nousresearch.com/",
    caveat: "Agente gratuito não significa acesso irrestrito a modelos. Saldo Nous não tem endpoint documentado no comando hermes usage." },
  { id: "vibe", name: "Mistral Vibe", cli: "vibe", routers: ["mistral", "vibe"],
    allowance: "Franquia Free para Vibe (quantidade não publicada)", reset: "orçamento do plano",
    numericLimit: null, numericUnit: null,
    source: "https://mistral.ai/pricing/",
    caveat: "Acompanhar orçamento na conta; não configurar uso pago automático." },
  { id: "copilot", name: "GitHub Copilot CLI", cli: "copilot", routers: ["github", "copilot"],
    allowance: "Créditos de IA mensais limitados no Copilot Free", reset: "mensal",
    numericLimit: null, numericUnit: null,
    source: "https://github.com/features/copilot/plans",
    caveat: "Créditos variam por modelo/tarefa; consultar dashboard GitHub." },
  { id: "antigravity", name: "Google Antigravity CLI", cli: "agy", routers: ["antigravity"],
    allowance: "Plano Free com limites semanais de uso, sem quantidade pública fixa", reset: "semanal",
    numericLimit: null, numericUnit: null,
    source: "https://antigravity.google/",
    caveat: "A cota pode já estar esgotada; consultar o painel oficial da conta. Não garante cota nova ao usar a CLI." },
  { id: "cursor", name: "Cursor CLI", cli: "cursor", routers: ["cursor"],
    allowance: "Plano Free com uso limitado dos modelos Cursor", reset: "conforme plano",
    numericLimit: null, numericUnit: null,
    source: "https://prod.cursor.com/help/account-and-billing/pricing",
    caveat: "O Free não inclui acesso geral aos modelos de terceiros." },
  { id: "cline", name: "Cline CLI", cli: "cline", routers: ["cline"],
    allowance: "Modelos Free rotativos; cota da conta não publicada", reset: "variável",
    numericLimit: null, numericUnit: null,
    source: "https://docs.cline.bot/core-workflows/task-management",
    caveat: "Só os modelos explicitamente sinalizados Free; outras APIs podem ser pagas." },
];

// Local session histories are usage telemetry, not provider balances or public free quotas.
export const LOCAL_CLI_SESSION_CATALOG = [
  { id: "antigravity", name: "Google Antigravity", cli: "Antigravity", sourceLabel: "Histórico local de conversas" },
  { id: "codex", name: "OpenAI Codex", cli: "Codex CLI", sourceLabel: "Sessões locais do Codex" },
  { id: "claude-code", name: "Claude Code", cli: "Claude Code", sourceLabel: "Sessões locais do Claude Code" },
];

export function aggregateRoutedFreeCliUsage(byProvider = {}) {
  return FREE_CLI_QUOTA_CATALOG.map((entry) => {
    const matched = Object.entries(byProvider).filter(([key]) =>
      entry.routers.includes(String(key).toLowerCase())
    );
    return {
      ...entry,
      routedToday: matched.reduce((n, [, v]) => n + (Number(v?.requests) || 0), 0),
      tokensToday: matched.reduce((n, [, v]) => n + (Number(v?.promptTokens) || 0) + (Number(v?.completionTokens) || 0), 0),
      balanceSource: "unavailable",
    };
  });
}
