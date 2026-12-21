import type {
  GenerateMcqInput,
  GenerateMcqResult,
  GenerationProgressUpdate,
  McqProvider,
  ProviderTestResult,
} from "@/lib/ai/types";
import {
  parseJsonArrayFromModelText,
  validateAndFilterMcqs,
} from "@/lib/ai/qualityControl";
import {
  buildGroundedMcqPrompt,
  selectSourceChunks,
} from "@/lib/ai/promptBuilder";

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
export const PRIMARY_GEMINI_MODEL = "gemini-3.8-flash";
export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
] as const;

const MAX_ATTEMPTS_PER_MODEL = 3;
const BACKOFF_MS = [2000, 4000, 8000] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isTransientGeminiError(
  status: number,
  errorMessage?: string
): boolean {
  if (status === 503 || status === 429 || status === 500 || status === 502 || status === 504) {
    return true;
  }
  const lower = (errorMessage ?? "").toLowerCase();
  return (
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("temporarily unavailable") ||
    lower.includes("try again later") ||
    lower.includes("resource exhausted")
  );
}

interface ListedGeminiModel {
  name?: string;
  supportedGenerationMethods?: string[];
}

export function rankFallbackGeminiModels(
  listedModels: ListedGeminiModel[],
  excludeModels: string[]
): string[] {
  const excluded = new Set(excludeModels.map((m) => m.toLowerCase()));
  const candidates = listedModels
    .filter((m) => {
      const methods = m.supportedGenerationMethods ?? [];
      return methods.length === 0 || methods.includes("generateContent");
    })
    .map((m) => (m.name ?? "").replace(/^models\//, "").trim())
    .filter((name) => {
      if (!name || excluded.has(name.toLowerCase())) return false;
      const lower = name.toLowerCase();
      if (!lower.startsWith("gemini-")) return false;
      if (
        lower.includes("embedding") ||
        lower.includes("imagen") ||
        lower.includes("veo") ||
        lower.includes("tts") ||
        lower.includes("audio") ||
        lower.includes("robotics") ||
        lower.includes("2.0-flash")
      ) {
        return false;
      }
      return lower.includes("flash");
    });

  // Prefer flash-lite / newer flash models first when primary is overloaded
  const score = (name: string): number => {
    const lower = name.toLowerCase();
    let s = 0;
    if (lower.includes("flash-lite")) s += 40;
    else if (lower.includes("flash")) s += 25;
    if (lower.includes("3.")) s += 20;
    else if (lower.includes("2.5")) s += 15;
    if (!lower.includes("exp") && !lower.includes("preview")) s += 5;
    return s;
  };

  return Array.from(new Set(candidates)).sort((a, b) => score(b) - score(a));
}

async function fetchAvailableFallbackModels(
  apiKey: string,
  excludeModels: string[]
): Promise<string[]> {
  try {
    const res = await fetch(`${GEMINI_BASE_URL}/models`, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as { models?: ListedGeminiModel[] };
    return rankFallbackGeminiModels(payload.models ?? [], excludeModels);
  } catch {
    return [];
  }
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  prompt: string
): Promise<{ status: number; text?: string; errorMessage?: string }> {
  try {
    const res = await fetch(`${GEMINI_BASE_URL}/models/${model}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      let errText = `Gemini request failed (${res.status}).`;
      try {
        const errJson = (await res.json()) as { error?: { message?: string } };
        if (errJson.error?.message) errText = errJson.error.message;
      } catch {
        // keep default status text
      }
      return { status: res.status, errorMessage: errText };
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const answerParts = parts.filter((p) => !p.thought && typeof p.text === "string");
    const text = (answerParts.length > 0 ? answerParts : parts)
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    return { status: 200, text };
  } catch {
    return {
      status: 503,
      errorMessage: "Network hiccup reaching Gemini API. Retrying…",
    };
  }
}

async function callModelWithRetry(
  model: string,
  apiKey: string,
  prompt: string,
  onStatus?: (message: string) => void,
  onProgress?: (update: GenerationProgressUpdate) => void
): Promise<{ status: number; text?: string; errorMessage?: string }> {
  let lastResult: { status: number; text?: string; errorMessage?: string } = {
    status: 503,
    errorMessage: "Model temporarily unavailable.",
  };

  for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
    if (attempt === 1) {
      const msg = `Requesting grounded MCQs from ${model}...`;
      onStatus?.(msg);
      onProgress?.({ stage: "requesting", percent: 25, message: msg });
    }

    const result = await callGeminiModel(model, apiKey, prompt);
    lastResult = result;

    if (result.status === 200 && result.text) {
      return result;
    }

    // Never retry auth errors or missing models
    if (result.status === 401 || result.status === 403 || result.status === 404) {
      return result;
    }

    if (
      isTransientGeminiError(result.status, result.errorMessage) &&
      attempt < MAX_ATTEMPTS_PER_MODEL
    ) {
      const waitMs = BACKOFF_MS[attempt - 1] ?? 8000;
      const waitSec = Math.round(waitMs / 1000);
      const retryMsg = `Model busy — retrying (${attempt + 1}/${MAX_ATTEMPTS_PER_MODEL}) in ${waitSec}s...`;
      onStatus?.(retryMsg);
      onProgress?.({ stage: "retrying", percent: 30, message: retryMsg });
      await sleep(waitMs);
      continue;
    }

    return result;
  }

  return lastResult;
}

export const geminiProvider: McqProvider = {
  id: "gemini",
  name: "Google Gemini (Free Tier)",

  async testConnection({ apiKey, model }): Promise<ProviderTestResult> {
    const key = apiKey?.trim() ?? "";
    if (!key) {
      return {
        ok: false,
        message: "Enter a Gemini free-tier API key first.",
      };
    }

    try {
      const res = await fetch(`${GEMINI_BASE_URL}/models`, {
        method: "GET",
        headers: {
          "x-goog-api-key": key,
        },
      });

      if (res.status === 400 || res.status === 401 || res.status === 403) {
        return {
          ok: false,
          message: "Invalid or unauthorized Gemini API key. Check your key in Google AI Studio.",
        };
      }
      if (res.status === 429) {
        return {
          ok: false,
          message: "Gemini free-tier rate limit hit. Wait a moment and retry.",
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          message: `Gemini API returned HTTP ${res.status}.`,
        };
      }

      const payload = (await res.json()) as { models?: ListedGeminiModel[] };
      const availableNames = (payload.models ?? []).map((m) =>
        (m.name ?? "").replace(/^models\//, "")
      );
      const preferred = model && model !== "auto" ? model : PRIMARY_GEMINI_MODEL;
      const matched =
        (availableNames.includes(preferred) ? preferred : undefined) ??
        GEMINI_FALLBACK_MODELS.find((m) => availableNames.includes(m)) ??
        rankFallbackGeminiModels(payload.models ?? [], [])[0] ??
        PRIMARY_GEMINI_MODEL;

      return {
        ok: true,
        model: matched,
        message: `Connected cleanly to Gemini (${matched}). Key stays locally on this device.`,
      };
    } catch {
      return {
        ok: false,
        message: "Network error reaching Gemini API. Check your internet connection.",
      };
    }
  },

  async generateMcqs(input: GenerateMcqInput): Promise<GenerateMcqResult> {
    const key = input.apiKey?.trim() ?? "";
    if (!key) {
      throw new Error(
        "No Gemini API key configured. Add and save your free-tier key in Settings to generate MCQs."
      );
    }

    if (input.chunks.length === 0) {
      throw new Error("This document has no extracted text chunks to generate MCQs from.");
    }

    const selectedChunks = selectSourceChunks(input.chunks, input.topicFocus);
    const prompt = buildGroundedMcqPrompt(input, selectedChunks);

    const primaryModel =
      input.model && input.model !== "auto" ? input.model : PRIMARY_GEMINI_MODEL;

    // 1. Try primary model first with up to 3 attempts & exponential backoff (2s, 4s, 8s)
    const triedModels: string[] = [primaryModel];
    let lastError = "Failed to generate MCQs from Gemini.";
    let rawResponseText = "";
    let modelUsed = primaryModel;

    const primaryResult = await callModelWithRetry(
      primaryModel,
      key,
      prompt,
      input.onStatus,
      input.onProgress
    );

    if (primaryResult.status === 200 && primaryResult.text) {
      rawResponseText = primaryResult.text;
      modelUsed = primaryModel;
    } else if (primaryResult.status === 401 || primaryResult.status === 403) {
      throw new Error("Invalid Gemini API key. Update your key in Settings and retry.");
    } else {
      lastError = primaryResult.errorMessage ?? lastError;

      // 2. If transient 503/429/high-demand or 404, try alternate Flash / Flash-Lite models
      const shouldFallback =
        primaryResult.status === 404 ||
        isTransientGeminiError(primaryResult.status, primaryResult.errorMessage);

      if (shouldFallback) {
        const discoverMsg = `${primaryModel} busy — checking alternate Gemini Flash models...`;
        input.onStatus?.(discoverMsg);
        input.onProgress?.({ stage: "retrying", percent: 35, message: discoverMsg });
        const discovered = await fetchAvailableFallbackModels(key, triedModels);
        const fallbackCandidates = Array.from(
          new Set([
            ...discovered,
            ...GEMINI_FALLBACK_MODELS.filter((m) => !triedModels.includes(m)),
          ])
        ).slice(0, 2);

        for (const fallbackModel of fallbackCandidates) {
          triedModels.push(fallbackModel);
          const fbMsg = `${primaryModel} busy — switching to ${fallbackModel}...`;
          input.onStatus?.(fbMsg);
          input.onProgress?.({ stage: "retrying", percent: 38, message: fbMsg });
          const fbResult = await callModelWithRetry(
            fallbackModel,
            key,
            prompt,
            input.onStatus,
            input.onProgress
          );

          if (fbResult.status === 200 && fbResult.text) {
            rawResponseText = fbResult.text;
            modelUsed = fallbackModel;
            break;
          }
          if (fbResult.status === 401 || fbResult.status === 403) {
            throw new Error(
              "Invalid Gemini API key. Update your key in Settings and retry."
            );
          }
          lastError = fbResult.errorMessage ?? lastError;
        }
      }
    }

    if (!rawResponseText) {
      throw new Error(
        `${lastError} (Tried: ${triedModels.join(" → ")}. Wait a moment and retry.)`
      );
    }

    const validateMsg = "Validating citations & deduplicating...";
    input.onStatus?.(validateMsg);
    input.onProgress?.({ stage: "validating", percent: 82, message: validateMsg });
    const rawArray = parseJsonArrayFromModelText(rawResponseText);
    const report = validateAndFilterMcqs(rawArray, {
      documentId: input.documentId,
      chunks: input.chunks,
      existingQuestions: input.existingMcqs,
      requestedDifficulty: input.difficulty,
      requestedSessionMode: input.sessionMode,
    });

    if (report.accepted.length === 0) {
      const sampleReason = report.rejectionReasons[0] ?? "No items passed source grounding.";
      throw new Error(
        `Quality control rejected all ${rawArray.length} generated items (${sampleReason}). Try again or narrow the topic focus.`
      );
    }

    return {
      mcqs: report.accepted,
      rejectedCount: report.rejectedCount,
      rejectionReasons: report.rejectionReasons,
      modelUsed,
    };
  },
};
