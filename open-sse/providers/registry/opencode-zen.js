export default {
  id: "opencode-zen",
  priority: 44,
  hasFree: true,
  alias: "oz",
  uiAlias: "oz",
  display: {
    name: "OpenCode Zen Free",
    icon: "terminal",
    color: "#E87040",
    textIcon: "OZ",
    website: "https://opencode.ai",
    notice: {
      apiKeyUrl: "https://opencode.ai/auth",
    },
  },
  category: "freeTier",
  transport: {
    baseUrl: "https://opencode.ai/zen/v1/chat/completions",
    timeout: 60000,
    retry: {
      maxRetries: 3,
      backoff: "exponential",
      initialDelayMs: 1000,
      maxDelayMs: 10000,
      retryOn: ["ResponseAborted", "Timeout", "429", "503"],
    },
  },
  models: [
    { id: "deepseek-v4-flash-free", name: "DeepSeek V4 Flash Free" },
  ],
  serviceKinds: ["llm"],
};
