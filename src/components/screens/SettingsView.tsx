"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Wifi,
  XCircle,
} from "lucide-react";
import { formatBytes } from "@/lib/schemas";
import type { ProviderTestResult } from "@/lib/ai";
import { usePagewise, type ActiveAiProvider } from "@/context/PagewiseContext";
import { HoldToDeleteButton } from "@/components/HoldToDeleteButton";

const GEMINI_MODEL_CHOICES = [
  { value: "auto", label: "Auto (gemini-3.8-flash → Flash fallback)" },
  { value: "gemini-3.8-flash", label: "gemini-3.8-flash" },
  { value: "gemini-2.5-flash-lite", label: "gemini-2.5-flash-lite (Lighter)" },
  { value: "gemini-2.5-flash", label: "gemini-2.5-flash" },
];

const SUGGESTED_OLLAMA_MODELS = ["qwen2.5:7b", "llama3.2", "mistral"];

export function SettingsView() {
  const {
    documents,
    mcqs,
    attempts,
    activeProvider,
    setActiveProvider,
    geminiApiKey,
    setGeminiApiKey,
    forgetSavedGeminiKey,
    geminiModel,
    setGeminiModel,
    ollamaEndpoint,
    setOllamaEndpoint,
    ollamaModel,
    setOllamaModel,
    testAiConnection,
    storageFootprint,
    wipeAllLocalData,
    notify,
  } = usePagewise();

  const [keyDraft, setKeyDraft] = useState(geminiApiKey);
  const [showKey, setShowKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<ProviderTestResult | null>(
    null
  );

  const [ollamaUrlDraft, setOllamaUrlDraft] = useState(ollamaEndpoint);
  const [ollamaModelDraft, setOllamaModelDraft] = useState(ollamaModel);
  const [testingOllama, setTestingOllama] = useState(false);
  const [ollamaTestResult, setOllamaTestResult] = useState<ProviderTestResult | null>(
    null
  );
  const [detectedOllamaModels, setDetectedOllamaModels] = useState<string[]>([]);

  useEffect(() => {
    setKeyDraft(geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    setOllamaUrlDraft(ollamaEndpoint);
  }, [ollamaEndpoint]);

  useEffect(() => {
    setOllamaModelDraft(ollamaModel);
  }, [ollamaModel]);

  function handleSelectProvider(provider: ActiveAiProvider) {
    setActiveProvider(provider);
    notify(
      provider === "gemini"
        ? "Active MCQ generator set to Google Gemini."
        : `Active MCQ generator set to Local Ollama (${ollamaModelDraft.trim() || ollamaModel}).`
    );
  }

  function handleSaveGeminiKey(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = keyDraft.trim();
    setGeminiApiKey(cleaned);
    setGeminiTestResult(null);
    if (cleaned) {
      notify("Encrypted and saved Gemini API key locally in this browser.");
    } else {
      notify("Deleted saved Gemini API key and encryption key from this browser.");
    }
  }

  async function handleTestGemini() {
    const keyToTest = keyDraft.trim() || geminiApiKey.trim();
    if (keyToTest && keyToTest !== geminiApiKey) {
      setGeminiApiKey(keyToTest);
    }
    setTestingGemini(true);
    setGeminiTestResult(null);
    try {
      const res = await testAiConnection("gemini", { apiKey: keyToTest });
      setGeminiTestResult(res);
    } finally {
      setTestingGemini(false);
    }
  }

  function handleSaveOllama(e: React.FormEvent) {
    e.preventDefault();
    setOllamaEndpoint(ollamaUrlDraft);
    setOllamaModel(ollamaModelDraft);
    notify(
      `Saved Local Ollama settings (${ollamaModelDraft.trim() || "qwen2.5:7b"}) on this device.`
    );
  }

  async function handleFetchOllamaModels() {
    const url = ollamaUrlDraft.trim() || "http://localhost:11434";
    const model = ollamaModelDraft.trim() || "qwen2.5:7b";
    setOllamaEndpoint(url);
    setOllamaModel(model);
    setTestingOllama(true);
    setOllamaTestResult(null);

    try {
      const res = await testAiConnection("ollama", { endpoint: url, model });
      setOllamaTestResult(res);
      if (res.availableModels && res.availableModels.length > 0) {
        setDetectedOllamaModels(res.availableModels);
        if (res.model && !res.availableModels.includes(model)) {
          setOllamaModelDraft(res.model);
          setOllamaModel(res.model);
        }
      }
    } finally {
      setTestingOllama(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Header + Active Provider Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-balance text-[28px] font-bold leading-[1.1] tracking-[-0.035em] text-[#161618] sm:text-[36px]">
            Settings
          </h1>
          <p className="mt-1 text-[13.5px] font-medium text-[#63656d]">
            Choose your active MCQ provider and configure Google Gemini or Local Ollama on this device.
          </p>
        </div>

        {/* Active Provider Selector (Use Gemini / Use Ollama) */}
        <div
          role="group"
          aria-label="Active AI provider for MCQ generation"
          className="inline-flex self-start rounded-full bg-white p-1 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:self-auto"
        >
          <button
            type="button"
            onClick={() => handleSelectProvider("gemini")}
            aria-pressed={activeProvider === "gemini"}
            className={`pw-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-bold transition-colors ${
              activeProvider === "gemini"
                ? "bg-[#161618] text-white"
                : "text-[#585a62] hover:text-[#161618]"
            }`}
          >
            {activeProvider === "gemini" ? (
              <span className="size-2 rounded-full bg-[#d4f160]" aria-hidden="true" />
            ) : null}
            <span>Use Gemini</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectProvider("ollama")}
            aria-pressed={activeProvider === "ollama"}
            className={`pw-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-bold transition-colors ${
              activeProvider === "ollama"
                ? "bg-[#161618] text-white"
                : "text-[#585a62] hover:text-[#161618]"
            }`}
          >
            {activeProvider === "ollama" ? (
              <span className="size-2 rounded-full bg-[#b8b2f3]" aria-hidden="true" />
            ) : null}
            <span>Use Ollama</span>
          </button>
        </div>
      </div>

      {/* Both AI Providers Permanently Expanded & Visible */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:gap-5">
        {/* 1. Google Gemini API Key Card */}
        <section
          aria-labelledby="gemini-settings-heading"
          className={`flex flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-6 ${
            activeProvider === "gemini" ? "ring-2 ring-[#161618]" : ""
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                  <KeyRound className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="gemini-settings-heading"
                    className="text-[17px] font-bold tracking-[-0.02em] text-[#161618]"
                  >
                    Google Gemini API Key
                  </h2>
                  <p className="text-[12px] text-[#666870]">
                    Free-tier cloud generation with automatic retry &amp; fallback
                  </p>
                </div>
              </div>

              <span
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold ${
                  activeProvider === "gemini"
                    ? "bg-[#d4f160] text-[#161618]"
                    : "bg-[#f3f4f6] text-[#63656d]"
                }`}
              >
                {activeProvider === "gemini" ? "Active Provider" : "Standby"}
              </span>
            </div>

            <form onSubmit={handleSaveGeminiKey} className="mt-5 space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="gemini-api-key-input"
                    className="text-[13px] font-bold text-[#161618]"
                  >
                    API Key
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f3f4f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#161618]">
                    <Lock className="size-3" aria-hidden="true" />
                    <span>AES-256-GCM Encrypted</span>
                  </span>
                </div>

                <p id="gemini-key-hint" className="mt-1 text-[12px] text-[#63656d]">
                  Encrypted locally in this browser — never uploaded to any server.
                </p>

                <div className="relative mt-2.5">
                  <input
                    id="gemini-api-key-input"
                    name="geminiKey"
                    type={showKey ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    aria-describedby="gemini-key-hint"
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="AIzaSy…"
                    className="pw-focus h-11 w-full rounded-full bg-[#f5f6f8] pl-4 pr-11 text-[13.5px] font-medium text-[#161618] placeholder:text-[#8b8d96]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                    className="pw-focus absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full text-[#63656d] hover:bg-white hover:text-[#161618]"
                  >
                    {showKey ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Step-by-Step Google AI Studio Setup Guide */}
                <div className="mt-3 rounded-[18px] bg-[#f5f6f8] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] font-bold text-[#161618]">
                      How to get a free key from Google AI Studio
                    </p>
                    <a
                      href="https://aistudio.google.com/apikey"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pw-focus inline-flex items-center gap-1 rounded-full bg-[#161618] px-2.5 py-1 text-[11px] font-bold text-[#d4f160] transition-colors hover:bg-[#27272b]"
                    >
                      <span>Open AI Studio</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  </div>

                  <ol className="mt-2.5 space-y-1.5 text-[12px] leading-[1.45] text-[#52545c]">
                    <li className="flex items-start gap-2">
                      <span className="pw-num mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[#161618] text-[10px] font-bold text-[#d4f160]">
                        1
                      </span>
                      <span>
                        Open{" "}
                        <a
                          href="https://aistudio.google.com/apikey"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-[#161618] underline decoration-[#161618]/30 underline-offset-2 hover:decoration-[#161618]"
                        >
                          aistudio.google.com/apikey
                        </a>{" "}
                        and sign in with your Google account.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="pw-num mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[#161618] text-[10px] font-bold text-[#d4f160]">
                        2
                      </span>
                      <span>
                        Click <strong className="text-[#161618]">Create API key</strong> (free tier — no billing card required).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="pw-num mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[#161618] text-[10px] font-bold text-[#d4f160]">
                        3
                      </span>
                      <span>
                        Copy the key starting with <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#161618]">AIzaSy…</code> and paste it above.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="pw-num mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[#161618] text-[10px] font-bold text-[#d4f160]">
                        4
                      </span>
                      <span>
                        Click <strong className="text-[#161618]">Save Key</strong>, then run <strong className="text-[#161618]">Test Connection</strong> to verify.
                      </span>
                    </li>
                  </ol>
                </div>
              </div>

              <div>
                <label
                  htmlFor="gemini-model-select"
                  className="block text-[13px] font-bold text-[#161618]"
                >
                  Preferred Gemini Model
                </label>
                <select
                  id="gemini-model-select"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="pw-focus mt-1.5 h-11 w-full rounded-full bg-[#f5f6f8] px-4 text-[13px] font-semibold text-[#161618]"
                >
                  {GEMINI_MODEL_CHOICES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="pw-focus inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#161618] px-5 py-2 text-[13px] font-semibold text-white transition-transform hover:bg-[#27272b] active:scale-[0.98]"
                >
                  <Check className="size-4 text-[#d4f160]" aria-hidden="true" />
                  <span>Save Key</span>
                </button>

                <button
                  type="button"
                  disabled={testingGemini || (!keyDraft.trim() && !geminiApiKey.trim())}
                  onClick={() => void handleTestGemini()}
                  className="pw-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#f3f4f6] px-4 py-2 text-[12.5px] font-semibold text-[#161618] transition-colors hover:bg-[#e5e7eb] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {testingGemini ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wifi className="size-3.5" aria-hidden="true" />
                  )}
                  <span>{testingGemini ? "Testing…" : "Test Connection"}</span>
                </button>

                {geminiApiKey ? (
                  <HoldToDeleteButton
                    size="sm"
                    label="Forget Saved Key"
                    deletedLabel="Key forgotten"
                    ariaLabel="Hold to forget saved Gemini API key"
                    onDelete={() => {
                      setKeyDraft("");
                      forgetSavedGeminiKey();
                      setGeminiTestResult(null);
                      notify("Deleted saved ciphertext and encryption key from this browser.");
                    }}
                  />
                ) : null}
              </div>

              {geminiTestResult ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex items-start gap-2 rounded-[16px] px-3.5 py-2.5 text-[12.5px] font-medium ${
                    geminiTestResult.ok
                      ? "bg-[#19191b] text-white"
                      : "bg-[#fee2e2] text-[#991b1b]"
                  }`}
                >
                  {geminiTestResult.ok ? (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-[#d4f160]"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{geminiTestResult.message}</span>
                </div>
              ) : null}
            </form>
          </div>
        </section>

        {/* 2. Local Ollama Models Card (Permanently Expanded) */}
        <section
          aria-labelledby="ollama-settings-heading"
          className={`flex flex-col justify-between rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:p-6 ${
            activeProvider === "ollama" ? "ring-2 ring-[#161618]" : ""
          }`}
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
                  <Cpu className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="ollama-settings-heading"
                    className="text-[17px] font-bold tracking-[-0.02em] text-[#161618]"
                  >
                    Local Ollama Models
                  </h2>
                  <p className="text-[12px] text-[#666870]">
                    100% offline local generation via your own machine ($0 cost)
                  </p>
                </div>
              </div>

              <span
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold ${
                  activeProvider === "ollama"
                    ? "bg-[#b8b2f3] text-[#161618]"
                    : "bg-[#f3f4f6] text-[#63656d]"
                }`}
              >
                {activeProvider === "ollama" ? "Active Provider" : "Standby"}
              </span>
            </div>

            <form onSubmit={handleSaveOllama} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="ollama-url-input"
                  className="block text-[13px] font-bold text-[#161618]"
                >
                  Local Server URL
                </label>
                <input
                  id="ollama-url-input"
                  name="ollamaUrl"
                  type="url"
                  spellCheck={false}
                  value={ollamaUrlDraft}
                  onChange={(e) => setOllamaUrlDraft(e.target.value)}
                  placeholder="http://localhost:11434"
                  className="pw-focus mt-1.5 h-11 w-full rounded-full bg-[#f5f6f8] px-4 text-[13.5px] font-medium text-[#161618] placeholder:text-[#8b8d96]"
                />
              </div>

              <div>
                <label
                  htmlFor="ollama-model-input"
                  className="block text-[13px] font-bold text-[#161618]"
                >
                  Model Name
                </label>
                <input
                  id="ollama-model-input"
                  name="ollamaModel"
                  type="text"
                  spellCheck={false}
                  value={ollamaModelDraft}
                  onChange={(e) => setOllamaModelDraft(e.target.value)}
                  placeholder="qwen2.5:7b"
                  className="pw-focus mt-1.5 h-11 w-full rounded-full bg-[#f5f6f8] px-4 text-[13.5px] font-medium text-[#161618] placeholder:text-[#8b8d96]"
                />

                {/* Installed models from /api/tags (or suggested defaults) */}
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#666870]">
                    {detectedOllamaModels.length > 0 ? "Installed:" : "Common:"}
                  </span>
                  {(detectedOllamaModels.length > 0
                    ? detectedOllamaModels.slice(0, 6)
                    : SUGGESTED_OLLAMA_MODELS
                  ).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setOllamaModelDraft(m);
                        setOllamaModel(m);
                      }}
                      className={`pw-focus rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        ollamaModelDraft === m
                          ? "bg-[#161618] text-white"
                          : "bg-[#f3f4f6] text-[#161618] hover:bg-[#e5e7eb]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="pw-focus inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#161618] px-5 py-2 text-[13px] font-semibold text-white transition-transform hover:bg-[#27272b] active:scale-[0.98]"
                >
                  <Check className="size-4 text-[#b8b2f3]" aria-hidden="true" />
                  <span>Save Ollama</span>
                </button>

                <button
                  type="button"
                  disabled={testingOllama}
                  onClick={() => void handleFetchOllamaModels()}
                  className="pw-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#f3f4f6] px-4 py-2 text-[12.5px] font-semibold text-[#161618] transition-colors hover:bg-[#e5e7eb] disabled:opacity-50"
                >
                  {testingOllama ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {testingOllama ? "Checking…" : "Fetch Models / Test Connection"}
                  </span>
                </button>
              </div>

              {ollamaTestResult ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex items-start gap-2 rounded-[16px] px-3.5 py-2.5 text-[12.5px] font-medium ${
                    ollamaTestResult.ok
                      ? "bg-[#19191b] text-white"
                      : "bg-[#fee2e2] text-[#991b1b]"
                  }`}
                >
                  {ollamaTestResult.ok ? (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-[#d4f160]"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{ollamaTestResult.message}</span>
                </div>
              ) : null}

              <p className="text-[11.5px] leading-[1.45] text-[#666870]">
                Browser CORS note: If localhost requests are blocked, launch Ollama with{" "}
                <code className="rounded bg-[#f3f4f6] px-1.5 py-0.5 text-[11px] font-semibold text-[#161618]">
                  OLLAMA_ORIGINS=&quot;http://localhost:3000&quot;
                </code>
                .
              </p>
            </form>
          </div>
        </section>
      </div>

      {/* Compact Local Browser Storage Footer Card */}
      <section
        aria-labelledby="local-storage-heading"
        className="flex flex-col justify-between gap-4 rounded-[24px] bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] sm:flex-row sm:items-center sm:px-6"
      >
        <div className="flex items-center gap-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f3f4f6] text-[#161618]">
            <HardDrive className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div>
            <h2
              id="local-storage-heading"
              className="text-[15.5px] font-bold tracking-[-0.02em] text-[#161618]"
            >
              Local Browser Storage (IndexedDB)
            </h2>
            <p className="pw-num mt-0.5 text-[12.5px] text-[#63656d]">
              {documents.length} {documents.length === 1 ? "file" : "files"} • {mcqs.length}{" "}
              MCQs • {attempts.length} {attempts.length === 1 ? "attempt" : "attempts"} •{" "}
              {formatBytes(storageFootprint.totalBytes)} stored privately on this device.
            </p>
          </div>
        </div>

        <HoldToDeleteButton
          size="sm"
          label="Hold to reset storage"
          deletedLabel="Cleared"
          disabled={storageFootprint.totalBytes === 0}
          ariaLabel="Hold to clear all local IndexedDB study data"
          onDelete={() => void wipeAllLocalData()}
        />
      </section>
    </div>
  );
}
