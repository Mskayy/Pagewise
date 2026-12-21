import { geminiProvider } from "@/lib/ai/geminiProvider";
import { ollamaProvider } from "@/lib/ai/ollamaProvider";
import type { McqProvider } from "@/lib/ai/types";

export function getMcqProvider(providerId: "gemini" | "ollama"): McqProvider {
  return providerId === "ollama" ? ollamaProvider : geminiProvider;
}

export { geminiProvider, ollamaProvider };
export * from "@/lib/ai/types";
export * from "@/lib/ai/qualityControl";
