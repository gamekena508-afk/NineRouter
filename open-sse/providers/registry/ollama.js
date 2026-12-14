export default {
  id: "ollama",
  priority: 30,
  // Archived: free access has not been validated.
  // Preserve connector definitions and historical records; no active model offer.
  hasFree: false,
  hidden: true,
  catalogTier: "retired",
  archivedModelCount: 3,
  catalogStatus: "Arquivado a pedido do usuário: Ollama Cloud cobrada por token; duas rotas deram HTTP 402. Nenhum modelo anunciado como Free.",
  alias: "ollama",
  display: {
    name: "Ollama Cloud",
    icon: "cloud",
    color: "#ffffffff",
    textIcon: "OL",
    website: "https://ollama.com",
    notice: {
      text: "Ollama Cloud is billed per token. Free monthly subscription does not guarantee free requests; verify included credits before calling. Recent 9Router probes returned HTTP 402.",
      apiKeyUrl: "https://ollama.com/settings/keys",
    },
  },
  category: "apikey",
  transport: {
    baseUrl: "https://ollama.com/api/chat",
    validateUrl: "https://ollama.com/api/tags",
    usage: { url: "https://ollama.com/api/balance" },
    format: "ollama",
  },
  // Archived static IDs: gpt-oss:120b, minimax-m2.5, minimax-m3.
  // Account connections, keys and runtime gateway state are not deleted.
  models: [],
  serviceKinds: ["llm"],
  features: {
    usage: true,
    usageApikey: true,
  },
};
