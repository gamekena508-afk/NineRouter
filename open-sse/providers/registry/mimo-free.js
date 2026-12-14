export default {
  id: "mimo-free",
  priority: 50,
  // Mission 03: the provider's free trial ended on 2026-07-26;
  // a historical real call returned HTTP 502. Archive, do not label it paid.
  hasFree: false,
  catalogTier: "retired",
  catalogStatus: "Oferta MiMo Code Free encerrada em 26/07/2026. Teste histórico HTTP 502; causa técnica exata não comprovada.",
  archivedModelCount: 1,
  alias: "mmf",
  uiAlias: "mmf",
  display: {
    name: "MiMo Code Free",
    icon: "smart_toy",
    color: "#FF6900",
    textIcon: "MF",
  },
  category: "free",
  noAuth: true,
  transport: {
    baseUrl: "https://api.xiaomimimo.com/api/free-ai/openai/chat",
    noAuth: true,
  },
  models: [
    { id: "mimo-auto", name: "MiMo Auto" },
  ],
  modelsFetcher: { url: "https://models.dev/api.json", type: "mimo-free" },
  passthroughModels: true,
};
