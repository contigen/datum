import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { google } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

function getMetaApiKey(): string | undefined {
  return process.env.META_API_KEY?.trim() || process.env.MUSE_API_KEY?.trim();
}

export function hasAiCredentials(): boolean {
  return Boolean(
    getMetaApiKey() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.OPENAI_API_KEY?.trim()
  );
}

export function getModel(): LanguageModel | null {
  const metaKey = getMetaApiKey();
  if (metaKey) {
    const metaMuse = createOpenAICompatible({
      name: "meta-muse",
      baseURL: process.env.META_BASE_URL?.trim() || "https://api.meta.ai/v1",
      apiKey: metaKey,
      supportsStructuredOutputs: true,
    });
    return metaMuse.chatModel(
      process.env.DATUM_META_MODEL?.trim() || "muse-spark-1.3"
    );
  }
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    return google(process.env.DATUM_GOOGLE_MODEL || "gemini-2.5-flash");
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return openai(process.env.DATUM_OPENAI_MODEL || "gpt-4o-mini");
  }
  return null;
}

export function getMetaProviderOptions() {
  if (!getMetaApiKey()) return undefined;
  return {
    metaMuse: {
      reasoning_effort: "low",
    },
  };
}

export function getProviderLabel(): string {
  if (getMetaApiKey()) {
    return process.env.DATUM_META_MODEL?.trim() || "Meta Muse";
  }
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    return "Gemini";
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return "OpenAI";
  }
  return "Demo Mode";
}
