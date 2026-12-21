import type {
  GenerateMcqInput,
  GenerateMcqResult,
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

export const DEFAULT_OLLAMA_ENDPOINT = "http://localhost:11434";
export const DEFAULT_OLLAMA_MODEL = "qwen2.5:7b";

function normalizeBaseUrl(endpoint?: string): string {
  return (endpoint?.trim() || DEFAULT_OLLAMA_ENDPOINT).replace(/\/+$/, "");
}

export const ollamaProvider: McqProvider = {
  id: "ollama",
  name: "Local Ollama",

  async testConnection({
    endpoint = DEFAULT_OLLAMA_ENDPOINT,
    model = DEFAULT_OLLAMA_MODEL,
  }): Promise<ProviderTestResult> {
    const baseUrl = normalizeBaseUrl(endpoint);
    try {
      const res = await fetch(`${baseUrl}/api/tags`, { method: "GET" });
      if (!res.ok) {
        return {
          ok: false,
          message: `Ollama responded with HTTP ${res.status} at ${baseUrl}. Check that the server is running.`,
        };
      }

      const payload = (await res.json()) as {
        models?: Array<{ name?: string; model?: string }>;
      };
      const installed = Array.from(
        new Set(
          (payload.models ?? [])
            .map((m) => (m.name ?? m.model ?? "").trim())
            .filter(Boolean)
        )
      );

      if (installed.length === 0) {
        return {
          ok: true,
          availableModels: [],
          message: `Connected to Ollama at ${baseUrl}, but no models are installed yet. Run "ollama pull qwen2.5:7b" first.`,
        };
      }

      const preferred = model.trim();
      const matched =
        installed.find((m) => m === preferred) ??
        installed.find((m) => m.startsWith(`${preferred}:`)) ??
        installed[0];

      return {
        ok: true,
        model: matched,
        availableModels: installed,
        message: `Connected to Ollama (${installed.length} local ${installed.length === 1 ? "model" : "models"} found).`,
      };
    } catch {
      return {
        ok: false,
        message: `Cannot reach Ollama at ${baseUrl}. Make sure Ollama is running and allows browser CORS (start with OLLAMA_ORIGINS="http://localhost:3000" or OLLAMA_ORIGINS="*").`,
      };
    }
  },

  async generateMcqs(input: GenerateMcqInput): Promise<GenerateMcqResult> {
    const baseUrl = normalizeBaseUrl(input.endpoint);
    const model = input.model?.trim() || DEFAULT_OLLAMA_MODEL;

    if (input.chunks.length === 0) {
      throw new Error("This document has no extracted text chunks to generate MCQs from.");
    }

    const selectedChunks = selectSourceChunks(input.chunks, input.topicFocus);
    const prompt = buildGroundedMcqPrompt(input, selectedChunks);

    const reqMsg = `Requesting grounded MCQs from ${model}...`;
    input.onStatus?.(reqMsg);
    input.onProgress?.({ stage: "requesting", percent: 25, message: reqMsg });

    let responseText = "";
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          stream: false,
          format: "json",
          options: {
            temperature: 0.25,
          },
          messages: [
            {
              role: "system",
              content:
                "You generate strictly source-grounded university exam MCQs. Return ONLY valid JSON matching the requested schema.",
            },
            {
              role: "user",
              content: prompt,
            },
          ],
        }),
      });

      if (!res.ok) {
        let errText = `Ollama request failed (HTTP ${res.status}).`;
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) errText = errJson.error;
        } catch {
          // keep default message
        }
        throw new Error(errText);
      }

      const data = (await res.json()) as {
        message?: { content?: string };
        response?: string;
      };
      responseText = (data.message?.content ?? data.response ?? "").trim();
    } catch (err) {
      if (err instanceof TypeError) {
        throw new Error(
          `Could not reach Ollama at ${baseUrl}. Verify Ollama is running and configured with OLLAMA_ORIGINS="http://localhost:3000" (or "*").`
        );
      }
      throw err;
    }

    if (!responseText) {
      throw new Error(`Ollama (${model}) returned an empty response.`);
    }

    const validateMsg = "Validating citations & deduplicating...";
    input.onStatus?.(validateMsg);
    input.onProgress?.({ stage: "validating", percent: 82, message: validateMsg });
    const rawArray = parseJsonArrayFromModelText(responseText);
    const report = validateAndFilterMcqs(rawArray, {
      documentId: input.documentId,
      chunks: input.chunks,
      existingQuestions: input.existingMcqs,
      requestedDifficulty: input.difficulty,
      requestedSessionMode: input.sessionMode,
    });

    if (report.accepted.length === 0) {
      const sampleReason =
        report.rejectionReasons[0] ?? "No items passed source grounding.";
      throw new Error(
        `Quality control rejected all ${rawArray.length} generated items from ${model} (${sampleReason}). Try a larger instruction model like qwen2.5:7b or narrow the topic focus.`
      );
    }

    return {
      mcqs: report.accepted,
      rejectedCount: report.rejectedCount,
      rejectionReasons: report.rejectionReasons,
      modelUsed: model,
    };
  },
};
