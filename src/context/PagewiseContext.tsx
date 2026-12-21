"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  clearAllLocalData,
  clearAttemptHistory,
  clearDocumentsAndChunks,
  clearMcqBank,
  deleteAttempt,
  deleteDocumentCascade,
  getAllAttempts,
  getAllDocuments,
  getAllMcqs,
  getChunksByDocument,
  getStorageFootprint,
  renameDocumentInDb,
  saveAttempt,
  saveDocumentWithChunks,
  saveMcqs,
  type StorageFootprintSummary,
} from "@/lib/db";
import { extractStudyFile } from "@/lib/extractors";
import {
  getMcqProvider,
  type GenerateMcqResult,
  type GenerationProgressUpdate,
  type ProviderTestResult,
} from "@/lib/ai";
import {
  DEFAULT_OLLAMA_ENDPOINT,
  DEFAULT_OLLAMA_MODEL,
} from "@/lib/ai/ollamaProvider";
import {
  computeTopicDiagnostics,
  getActiveMissedQuestionIds,
  type TopicBenchmark,
  type WeakTopicDiagnostic,
} from "@/lib/analytics";
import type {
  DifficultyLevel,
  DocumentChunk,
  McqItem,
  PracticeAttempt,
  PracticeMode,
  StudyDocument,
} from "@/lib/schemas";
import {
  PROFILE_STORAGE_KEY,
  StudentProfileSchema,
  type StudentProfile,
} from "@/lib/profile";
import {
  clearEncryptedApiKey,
  loadEncryptedApiKey,
  saveEncryptedApiKey,
} from "@/lib/keyStorage";

export type ActiveAiProvider = "gemini" | "ollama";

export interface AppEventNotification {
  id: string;
  kind: "extracted" | "error" | "generated" | "info";
  title: string;
  description: string;
  href: string;
  timestampMs: number;
}

export interface PracticeLaunchPreset {
  docId: string;
  difficulty: DifficultyLevel;
  mode?: PracticeMode;
  targetedQuestionIds?: string[];
  topicLabel?: string;
  autoStart?: boolean;
  nonce: number;
}

export interface UploadBatchResult {
  succeeded: StudyDocument[];
  errors: { fileName: string; message: string }[];
}

export interface UploadBatchOptions {
  onProgress?: (percent: number, stage?: string, fileName?: string) => void;
}

interface PagewiseContextValue {
  isHydrated: boolean;
  profileHydrated: boolean;
  studentProfile: StudentProfile | null;
  saveStudentProfile: (profile: StudentProfile) => void;
  profileEditorOpen: boolean;
  setProfileEditorOpen: (open: boolean) => void;
  documents: StudyDocument[];
  mcqs: McqItem[];
  attempts: PracticeAttempt[];
  weakTopics: WeakTopicDiagnostic[];
  strongTopics: TopicBenchmark[];
  missedQuestionIds: string[];
  storageFootprint: StorageFootprintSummary;
  recentEvents: AppEventNotification[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  practicePreset: PracticeLaunchPreset;
  setPracticePreset: (
    patch: Partial<Omit<PracticeLaunchPreset, "nonce">>,
    bumpNonce?: boolean
  ) => void;
  clearTargetedPractice: () => void;
  uploadPromptSignal: number;
  triggerUploadPrompt: () => void;
  // Real IndexedDB + Extractor + AI Operations
  isUploadingFiles: boolean;
  lastUploadErrors: { fileName: string; message: string }[];
  clearUploadErrors: () => void;
  uploadStudyFiles: (
    files: FileList | File[],
    options?: UploadBatchOptions
  ) => Promise<UploadBatchResult>;
  renameDocument: (id: string, nextTitle: string) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  getDocumentChunks: (documentId: string) => Promise<DocumentChunk[]>;
  generateMcqsForDocument: (params: {
    documentId: string;
    sessionMode: PracticeMode;
    difficulty: DifficultyLevel;
    count: number;
    topicFocus?: string;
    onStatus?: (message: string) => void;
    onProgress?: (update: GenerationProgressUpdate) => void;
  }) => Promise<GenerateMcqResult>;
  recordPracticeAttempt: (attempt: PracticeAttempt) => Promise<void>;
  removePracticeAttempt: (attemptId: string) => Promise<void>;
  clearStorageBucket: (bucketId: "documents" | "mcqs" | "attempts") => Promise<void>;
  wipeAllLocalData: () => Promise<void>;
  // Local browser-device AI provider config (saved in localStorage on this device only)
  activeProvider: ActiveAiProvider;
  setActiveProvider: (provider: ActiveAiProvider) => void;
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => void;
  forgetSavedGeminiKey: () => void;
  geminiModel: string;
  setGeminiModel: (model: string) => void;
  ollamaModel: string;
  setOllamaModel: (model: string) => void;
  ollamaEndpoint: string;
  setOllamaEndpoint: (endpoint: string) => void;
  testAiConnection: (
    providerId: ActiveAiProvider,
    overrides?: { apiKey?: string; endpoint?: string; model?: string }
  ) => Promise<ProviderTestResult>;
  // Live feedback banner
  statusBanner: string | null;
  notify: (message: string) => void;
  dismissBanner: () => void;
}

const EMPTY_FOOTPRINT: StorageFootprintSummary = {
  buckets: [
    {
      id: "documents",
      label: "Study Documents & Chunks",
      description: "0 indexed files in IndexedDB",
      sizeBytes: 0,
      itemCount: 0,
      itemCountLabel: "0 files",
    },
    {
      id: "mcqs",
      label: "Grounded MCQ Bank",
      description: "Validated MCQs with citations, excerpts, and explanations",
      sizeBytes: 0,
      itemCount: 0,
      itemCountLabel: "0 MCQs",
    },
    {
      id: "attempts",
      label: "Practice & Exam Attempts",
      description: "Completed session scores, timing, and weak-topic diagnostics",
      sizeBytes: 0,
      itemCount: 0,
      itemCountLabel: "0 rounds",
    },
  ],
  totalBytes: 0,
  quotaBytes: 250 * 1024 * 1024,
};

const STORAGE_KEYS = {
  provider: "pagewise_active_provider",
  geminiModel: "pagewise_gemini_model",
  ollamaUrl: "pagewise_ollama_url",
  ollamaModel: "pagewise_ollama_model",
} as const;

const PagewiseContext = createContext<PagewiseContextValue | null>(null);

export function PagewiseProvider({ children }: { children: ReactNode }) {
  const [isHydrated, setIsHydrated] = useState(false);
  const [profileHydrated, setProfileHydrated] = useState(false);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [mcqs, setMcqs] = useState<McqItem[]>([]);
  const [attempts, setAttempts] = useState<PracticeAttempt[]>([]);
  const [storageFootprint, setStorageFootprint] =
    useState<StorageFootprintSummary>(EMPTY_FOOTPRINT);
  const [recentEvents, setRecentEvents] = useState<AppEventNotification[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [practicePreset, setPracticePresetState] = useState<PracticeLaunchPreset>({
    docId: "all",
    difficulty: "medium",
    nonce: 0,
  });
  const [uploadPromptSignal, setUploadPromptSignal] = useState(0);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [lastUploadErrors, setLastUploadErrors] = useState<
    { fileName: string; message: string }[]
  >([]);

  // Hydrated from localStorage on this device — never sent to any Pagewise server
  const [activeProvider, setActiveProviderState] = useState<ActiveAiProvider>("gemini");
  const [geminiApiKey, setGeminiApiKeyState] = useState("");
  const [geminiModel, setGeminiModelState] = useState("auto");
  const [ollamaModel, setOllamaModelState] = useState(DEFAULT_OLLAMA_MODEL);
  const [ollamaEndpoint, setOllamaEndpointState] = useState(DEFAULT_OLLAMA_ENDPOINT);

  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    try {
      const savedProvider = window.localStorage.getItem(STORAGE_KEYS.provider);
      if (savedProvider === "gemini" || savedProvider === "ollama") {
        setActiveProviderState(savedProvider);
      }
      const savedModel = window.localStorage.getItem(STORAGE_KEYS.geminiModel);
      if (savedModel) setGeminiModelState(savedModel);
      const savedOllamaUrl = window.localStorage.getItem(STORAGE_KEYS.ollamaUrl);
      if (savedOllamaUrl) setOllamaEndpointState(savedOllamaUrl);
      const savedOllamaModel = window.localStorage.getItem(STORAGE_KEYS.ollamaModel);
      if (savedOllamaModel) setOllamaModelState(savedOllamaModel);
      const rawProfile = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (rawProfile) {
        const parsed = StudentProfileSchema.safeParse(JSON.parse(rawProfile));
        if (parsed.success) {
          setStudentProfile(parsed.data);
        }
      }
    } catch {
      // Ignore storage errors in restricted browser contexts
    } finally {
      setProfileHydrated(true);
    }

    // Decrypt the locally encrypted Gemini API key into React memory
    void loadEncryptedApiKey().then((res) => {
      if (!active) return;
      if (res.key) {
        setGeminiApiKeyState(res.key);
      } else if (res.decryptionFailed) {
        setGeminiApiKeyState("");
        setStatusBanner(
          "Saved Gemini API key could not be decrypted — please re-enter it in Settings."
        );
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const saveStudentProfile = useCallback((profile: StudentProfile) => {
    const normalized: StudentProfile = {
      name: profile.name.trim(),
      inUniversity: profile.inUniversity,
      semester: profile.inUniversity ? profile.semester?.trim() || undefined : undefined,
      major: profile.inUniversity ? profile.major?.trim() || undefined : undefined,
    };
    const valid = StudentProfileSchema.parse(normalized);
    setStudentProfile(valid);
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(valid));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setActiveProvider = useCallback((provider: ActiveAiProvider) => {
    setActiveProviderState(provider);
    try {
      window.localStorage.setItem(STORAGE_KEYS.provider, provider);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setGeminiApiKey = useCallback((key: string) => {
    const cleaned = key.trim();
    setGeminiApiKeyState(cleaned);
    if (cleaned) {
      void saveEncryptedApiKey(cleaned).catch(() => {
        // Keep key in React memory even if browser blocks IndexedDB/Web Crypto
      });
    } else {
      void clearEncryptedApiKey();
    }
  }, []);

  const forgetSavedGeminiKey = useCallback(() => {
    setGeminiApiKeyState("");
    void clearEncryptedApiKey();
  }, []);

  const setGeminiModel = useCallback((model: string) => {
    setGeminiModelState(model);
    try {
      window.localStorage.setItem(STORAGE_KEYS.geminiModel, model);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setOllamaEndpoint = useCallback((endpoint: string) => {
    const cleaned = endpoint.trim() || DEFAULT_OLLAMA_ENDPOINT;
    setOllamaEndpointState(cleaned);
    try {
      window.localStorage.setItem(STORAGE_KEYS.ollamaUrl, cleaned);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setOllamaModel = useCallback((model: string) => {
    const cleaned = model.trim() || DEFAULT_OLLAMA_MODEL;
    setOllamaModelState(cleaned);
    try {
      window.localStorage.setItem(STORAGE_KEYS.ollamaModel, cleaned);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const notify = useCallback((message: string) => {
    setStatusBanner(message);
  }, []);

  const dismissBanner = useCallback(() => {
    setStatusBanner(null);
  }, []);

  const pushEvent = useCallback(
    (event: Omit<AppEventNotification, "id" | "timestampMs">) => {
      setRecentEvents((prev) => [
        {
          ...event,
          id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestampMs: Date.now(),
        },
        ...prev.slice(0, 5),
      ]);
    },
    []
  );

  const refreshFromDb = useCallback(async () => {
    const [docs, allMcqs, allAttempts, footprint] = await Promise.all([
      getAllDocuments(),
      getAllMcqs(),
      getAllAttempts(),
      getStorageFootprint(),
    ]);
    setDocuments(docs);
    setMcqs(allMcqs);
    setAttempts(allAttempts);
    setStorageFootprint(footprint);
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    void refreshFromDb();
  }, [refreshFromDb]);

  const { weakTopics, strongTopics } = useMemo(
    () => computeTopicDiagnostics(attempts, documents, mcqs, 75),
    [attempts, documents, mcqs]
  );

  const missedQuestionIds = useMemo(
    () => getActiveMissedQuestionIds(attempts),
    [attempts]
  );

  const setPracticePreset = useCallback(
    (patch: Partial<Omit<PracticeLaunchPreset, "nonce">>, bumpNonce = false) => {
      setPracticePresetState((prev) => ({
        ...prev,
        ...patch,
        nonce: bumpNonce ? prev.nonce + 1 : prev.nonce,
      }));
    },
    []
  );

  const clearTargetedPractice = useCallback(() => {
    setPracticePresetState((prev) => ({
      ...prev,
      targetedQuestionIds: undefined,
      topicLabel: undefined,
      autoStart: false,
    }));
  }, []);

  const triggerUploadPrompt = useCallback(() => {
    setUploadPromptSignal((n) => n + 1);
  }, []);

  const clearUploadErrors = useCallback(() => {
    setLastUploadErrors([]);
  }, []);

  const uploadStudyFiles = useCallback(
    async (
      fileList: FileList | File[],
      options?: UploadBatchOptions
    ): Promise<UploadBatchResult> => {
      const files = Array.from(fileList);
      const succeeded: StudyDocument[] = [];
      const errors: { fileName: string; message: string }[] = [];

      if (files.length === 0) {
        return { succeeded, errors };
      }

      const emitFileProgress = (
        fileIndex: number,
        localPercent: number,
        stage: string,
        fileName: string
      ) => {
        const clamped = Math.max(0, Math.min(100, localPercent));
        const overall = Math.round(((fileIndex + clamped / 100) / files.length) * 100);
        options?.onProgress?.(overall, stage, fileName);
      };

      setIsUploadingFiles(true);
      setLastUploadErrors([]);

      try {
        for (let idx = 0; idx < files.length; idx += 1) {
          const file = files[idx];
          try {
            emitFileProgress(idx, 15, "Validating file", file.name);
            const { document, chunks } = await extractStudyFile(file, (pct, stage) => {
              emitFileProgress(idx, pct, stage ?? "Extracting content", file.name);
            });
            emitFileProgress(idx, 82, "Saving to IndexedDB", file.name);
            await saveDocumentWithChunks(document, chunks);
            emitFileProgress(idx, 96, "Indexed locally", file.name);
            succeeded.push(document);
            pushEvent({
              kind: "extracted",
              title: `Extracted "${document.title}"`,
              description: `${chunks.length} ${document.unitLabel}${chunks.length === 1 ? "" : "s"} indexed locally in IndexedDB.`,
              href: "/library",
            });
          } catch (err) {
            const message =
              err instanceof Error
                ? err.message
                : "Could not extract text from this file.";
            errors.push({ fileName: file.name, message });
            pushEvent({
              kind: "error",
              title: `Extraction failed: ${file.name}`,
              description: message,
              href: "/library",
            });
          }
        }

        if (errors.length > 0) {
          setLastUploadErrors(errors);
        }

        if (succeeded.length > 0) {
          await refreshFromDb();
          options?.onProgress?.(100, "Uploaded", succeeded[succeeded.length - 1].fileName);
          notify(
            succeeded.length === 1
              ? `Extracted "${succeeded[0].title}" into local IndexedDB.`
              : `Extracted ${succeeded.length} study files into local IndexedDB.`
          );
        } else if (errors.length > 0) {
          notify(`Could not extract ${errors[0].fileName} — see Study Library details.`);
        }

        return { succeeded, errors };
      } finally {
        setIsUploadingFiles(false);
      }
    },
    [notify, pushEvent, refreshFromDb]
  );

  const renameDocument = useCallback(
    async (id: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) return;
      await renameDocumentInDb(id, trimmed);
      await refreshFromDb();
      notify(`Renamed study material to "${trimmed}".`);
    },
    [notify, refreshFromDb]
  );

  const deleteDocument = useCallback(
    async (id: string) => {
      const target = documents.find((d) => d.id === id);
      await deleteDocumentCascade(id);
      if (practicePreset.docId === id) {
        setPracticePreset({ docId: "all" });
      }
      await refreshFromDb();
      if (target) {
        notify(`Deleted "${target.title}" and all linked chunks, MCQs, and attempts.`);
      }
    },
    [documents, notify, practicePreset.docId, refreshFromDb, setPracticePreset]
  );

  const getDocumentChunks = useCallback(async (documentId: string) => {
    return getChunksByDocument(documentId);
  }, []);

  const generateMcqsForDocument = useCallback(
    async (params: {
      documentId: string;
      sessionMode: PracticeMode;
      difficulty: DifficultyLevel;
      count: number;
      topicFocus?: string;
      onStatus?: (message: string) => void;
      onProgress?: (update: GenerationProgressUpdate) => void;
    }): Promise<GenerateMcqResult> => {
      const prepMsg = "Preparing document chunks...";
      params.onStatus?.(prepMsg);
      params.onProgress?.({ stage: "preparing", percent: 10, message: prepMsg });

      const doc = documents.find((d) => d.id === params.documentId);
      if (!doc) {
        throw new Error("Study document not found in local database.");
      }

      const chunks = await getChunksByDocument(doc.id);
      if (chunks.length === 0) {
        throw new Error(
          "No extracted text chunks found for this document. Re-upload a text-selectable file."
        );
      }

      const existingForDoc = mcqs.filter((q) => q.documentId === doc.id);
      const provider = getMcqProvider(activeProvider);

      const result = await provider.generateMcqs({
        documentId: doc.id,
        documentTitle: doc.title,
        unitLabel: doc.unitLabel,
        chunks,
        existingMcqs: existingForDoc,
        sessionMode: params.sessionMode,
        difficulty: params.difficulty,
        count: params.count,
        topicFocus: params.topicFocus,
        learnerProfile: studentProfile,
        apiKey: geminiApiKey,
        endpoint: ollamaEndpoint,
        model: activeProvider === "ollama" ? ollamaModel : geminiModel,
        onStatus: params.onStatus,
        onProgress: params.onProgress,
      });

      const savingMsg = "Saving MCQs to IndexedDB...";
      params.onStatus?.(savingMsg);
      params.onProgress?.({ stage: "saving", percent: 94, message: savingMsg });

      await saveMcqs(result.mcqs);
      await refreshFromDb();

      const doneMsg = `Done — ${result.mcqs.length} verified ${
        result.mcqs.length === 1 ? "MCQ" : "MCQs"
      } ready`;
      params.onStatus?.(doneMsg);
      params.onProgress?.({ stage: "done", percent: 100, message: doneMsg });

      const modeLabel = params.sessionMode === "exam" ? "Exam" : "Practice";
      pushEvent({
        kind: "generated",
        title: `Generated ${result.mcqs.length} ${modeLabel} MCQs`,
        description: `Verified against "${doc.title}" via ${result.modelUsed}${
          result.rejectedCount > 0
            ? ` (${result.rejectedCount} filtered by QC)`
            : ""
        }.`,
        href: "/practice",
      });
      notify(
        `Saved ${result.mcqs.length} verified ${modeLabel} (${params.difficulty}) MCQs for "${doc.title}".`
      );

      return result;
    },
    [
      activeProvider,
      documents,
      geminiApiKey,
      geminiModel,
      mcqs,
      notify,
      ollamaEndpoint,
      ollamaModel,
      pushEvent,
      refreshFromDb,
      studentProfile,
    ]
  );

  const recordPracticeAttempt = useCallback(
    async (attempt: PracticeAttempt) => {
      await saveAttempt(attempt);
      await refreshFromDb();
      const acc = Math.round((attempt.correctCount / attempt.totalQuestions) * 100);
      notify(
        `Saved ${attempt.mode} attempt: ${attempt.correctCount}/${attempt.totalQuestions} (${acc}%).`
      );
    },
    [notify, refreshFromDb]
  );

  const removePracticeAttempt = useCallback(
    async (attemptId: string) => {
      await deleteAttempt(attemptId);
      await refreshFromDb();
      notify("Deleted attempt from local IndexedDB history.");
    },
    [notify, refreshFromDb]
  );

  const clearStorageBucket = useCallback(
    async (bucketId: "documents" | "mcqs" | "attempts") => {
      if (bucketId === "documents") {
        await clearDocumentsAndChunks();
      } else if (bucketId === "mcqs") {
        await clearMcqBank();
      } else {
        await clearAttemptHistory();
      }
      await refreshFromDb();
      notify(`Cleared local IndexedDB "${bucketId}" store.`);
    },
    [notify, refreshFromDb]
  );

  const wipeAllLocalData = useCallback(async () => {
    await clearAllLocalData();
    setSearchQuery("");
    await refreshFromDb();
    notify("Cleared all local IndexedDB study data.");
  }, [notify, refreshFromDb]);

  const testAiConnection = useCallback(
    async (
      providerId: ActiveAiProvider,
      overrides?: { apiKey?: string; endpoint?: string; model?: string }
    ): Promise<ProviderTestResult> => {
      const provider = getMcqProvider(providerId);
      return provider.testConnection({
        apiKey: overrides?.apiKey !== undefined ? overrides.apiKey : geminiApiKey,
        endpoint:
          overrides?.endpoint !== undefined ? overrides.endpoint : ollamaEndpoint,
        model:
          overrides?.model !== undefined
            ? overrides.model
            : providerId === "ollama"
              ? ollamaModel
              : geminiModel,
      });
    },
    [geminiApiKey, geminiModel, ollamaEndpoint, ollamaModel]
  );

  return (
    <PagewiseContext.Provider
      value={{
        isHydrated,
        profileHydrated,
        studentProfile,
        saveStudentProfile,
        profileEditorOpen,
        setProfileEditorOpen,
        documents,
        mcqs,
        attempts,
        weakTopics,
        strongTopics,
        missedQuestionIds,
        storageFootprint,
        recentEvents,
        searchQuery,
        setSearchQuery,
        practicePreset,
        setPracticePreset,
        clearTargetedPractice,
        uploadPromptSignal,
        triggerUploadPrompt,
        isUploadingFiles,
        lastUploadErrors,
        clearUploadErrors,
        uploadStudyFiles,
        renameDocument,
        deleteDocument,
        getDocumentChunks,
        generateMcqsForDocument,
        recordPracticeAttempt,
        removePracticeAttempt,
        clearStorageBucket,
        wipeAllLocalData,
        activeProvider,
        setActiveProvider,
        geminiApiKey,
        setGeminiApiKey,
        forgetSavedGeminiKey,
        geminiModel,
        setGeminiModel,
        ollamaModel,
        setOllamaModel,
        ollamaEndpoint,
        setOllamaEndpoint,
        testAiConnection,
        statusBanner,
        notify,
        dismissBanner,
      }}
    >
      {children}
    </PagewiseContext.Provider>
  );
}

export function usePagewise() {
  const ctx = useContext(PagewiseContext);
  if (!ctx) {
    throw new Error("usePagewise must be used inside PagewiseProvider");
  }
  return ctx;
}
