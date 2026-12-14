export default {
  id: "byteplus",
  priority: 70,
  alias: "byteplus",
  aliases: [
    "bpm",
  ],
  uiAlias: "bpm",
  // Free-only mode and remaining trial credits were not verified on the account.
  // This is not proof that all BytePlus models require payment.
  // Expose under API Key Providers, never in the advertised Free section.
  catalogSection: "apiProviders",
  catalogTier: "unverified",
  catalogStatus: "Gratuidade não comprovada nesta conta; evitar inferência cobrável sem Free Tokens Only e saldo verificados.",
  display: {
    name: "BytePlus ModelArk",
    icon: "cloud",
    color: "#2563EB",
    textIcon: "BP",
    website: "https://console.byteplus.com/ark",
    notice: {
      text: "Trial credits can apply to eligible accounts, but free-only mode and remaining quota were not verified for the connected 9Router account. Some endpoints may charge.",
      apiKeyUrl: "https://console.byteplus.com/ark/region:ark+ap-southeast-1/apiKey",
    },
  },
  category: "apikey",
  transport: {
    baseUrl: "https://ark.ap-southeast.bytepluses.com/api/coding/v3/chat/completions",
    headers: {},
  },
  models: [
    { id: "seed-2-0-pro-260328", name: "Seed 2.0 Pro" },
    { id: "seed-2-0-code-preview-260328", name: "Seed 2.0 Code Preview" },
    { id: "seed-2-0-mini-260215", name: "Seed 2.0 Mini" },
    { id: "seed-2-0-lite-260228", name: "Seed 2.0 Lite" },
    { id: "kimi-k2-thinking-251104", name: "Kimi K2 Thinking" },
    { id: "glm-4-7-251222", name: "GLM 4.7" },
    { id: "gpt-oss-120b-250805", name: "GPT-OSS-120B" },
  ],
  serviceKinds: ["llm"],
};
