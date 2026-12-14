import { describe, it, expect } from "vitest";
import { openaiResponsesToOpenAIResponse } from "../../open-sse/translator/response/openai-responses.js";

describe("Codex terminal service tier telemetry", () => {
  it.each(["priority", "default", undefined])("preserves only terminal tier %s", tier => {
    const state = {};
    openaiResponsesToOpenAIResponse({type:"response.created",response:{service_tier:"auto"}},state);
    const chunk = openaiResponsesToOpenAIResponse({
      type:"response.completed",response:{service_tier:tier,usage:{input_tokens:12,output_tokens:5}}
    },state);
    expect(chunk.service_tier).toBe(tier);
    expect(chunk.usage.total_tokens).toBe(17);
    expect(chunk.choices[0].finish_reason).toBe("stop");
  });
});
