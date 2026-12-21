import type {
  DifficultyLevel,
  DocumentChunk,
  McqItem,
  PracticeMode,
  UnitLabel,
} from "@/lib/schemas";
import type { StudentProfile } from "@/lib/profile";

export type GenerationStage =
  | "preparing"
  | "requesting"
  | "retrying"
  | "validating"
  | "saving"
  | "done";

export interface GenerationProgressUpdate {
  stage: GenerationStage;
  percent: number;
  message: string;
}

export interface GenerateMcqInput {
  documentId: string;
  documentTitle: string;
  unitLabel: UnitLabel;
  chunks: DocumentChunk[];
  existingMcqs: McqItem[];
  sessionMode: PracticeMode;
  difficulty: DifficultyLevel;
  count: number;
  topicFocus?: string;
  learnerProfile?: StudentProfile | null;
  apiKey?: string;
  endpoint?: string;
  model?: string;
  onStatus?: (message: string) => void;
  onProgress?: (update: GenerationProgressUpdate) => void;
}

export interface GenerateMcqResult {
  mcqs: McqItem[];
  rejectedCount: number;
  rejectionReasons: string[];
  modelUsed: string;
}

export interface ProviderTestResult {
  ok: boolean;
  message: string;
  model?: string;
  availableModels?: string[];
}

export interface McqProvider {
  id: "gemini" | "ollama";
  name: string;
  generateMcqs(input: GenerateMcqInput): Promise<GenerateMcqResult>;
  testConnection(config: {
    apiKey?: string;
    endpoint?: string;
    model?: string;
  }): Promise<ProviderTestResult>;
}
