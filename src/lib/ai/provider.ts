import { GeminiAIProvider } from "./gemini";
import { AIProvider, AIProviderStatus } from "./types";

export function getAIProvider(): AIProvider {
  const providerName = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  switch (providerName) {
    case "gemini":
    default:
      return new GeminiAIProvider();
  }
}

export function getAIStatus(): AIProviderStatus {
  const provider = getAIProvider();
  const configured = provider.isConfigured();
  return {
    provider: provider.name,
    model: provider.model,
    configured,
    message: configured
      ? `Connected to ${provider.name} (${provider.model})`
      : "GEMINI_API_KEY is not configured in .env. Live web crawling and internal uploads work normally; add a free Google AI Studio key in .env to enable live AI synthesis.",
  };
}
