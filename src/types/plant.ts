export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export type KnowledgeDocCategory = 'SOP' | 'Engineering Wiki' | 'Incident Ticket' | 'Shift Handover' | 'Field Tip';

export interface KnowledgeDocument {
  id: string;
  title: string;
  category: KnowledgeDocCategory;
  equipment: string;
  language: string;
  keywords: string[];
  content: string;
  updatedAt: string;
  author?: string;
}

export interface GroundedCitation {
  id: string;
  title: string;
  category: KnowledgeDocCategory;
  equipment: string;
  matchedTerms: string[];
  snippet: string;
  score: number;
  retrievedAt: string;
}

export interface InventoryItem {
  sku: string;
  name: string;
  bay: string;
  quantity: number;
  reorderThreshold: number;
  unit: string;
  system: string;
  lastUpdated: string;
}

export type ActionType = 'create_ticket' | 'create_work_order' | 'update_inventory';
export type ActionPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface PendingConfirmation {
  confirmationId: string;
  actionType: ActionType;
  title: string;
  details: string;
  priority: ActionPriority;
  sku?: string;
  deltaQuantity?: number;
  readbackPrompt: string;
  stagedAt: string;
}

export interface OperationsTicket {
  id: string;
  type: 'Maintenance Work Order' | 'Incident Ticket';
  title: string;
  details: string;
  priority: ActionPriority;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  relatedSku?: string;
  quantityDelta?: number;
  createdAt: string;
  confirmedVia: 'Voice Read-Back' | 'Manual Control';
}

export interface TranscriptEntry {
  id: string;
  speaker: 'technician' | 'agent' | 'tool' | 'system';
  text: string;
  timestamp: string;
  isStreaming?: boolean;
  meta?: string;
}

export interface TelemetryState {
  lastLatencyMs: number | null;
  avgLatencyMs: number | null;
  lastTurnCostUsd: number;
  totalSessionCostUsd: number;
  timeSavedPerQueryMin: number;
  queriesAnswered: number;
  confirmedActionsCount: number;
}

export interface RegisteredVoice {
  id: string;
  name: string;
  baseGeminiVoice: string;
  elevenLabsVoiceId?: string;
  mode: 'cloned' | 'persona';
  speakerGender?: string;
  detectedLanguage: string;
  speakingStyle: string;
  personaPrompt: string;
  transcriptExcerpt?: string;
  isDefaultSample?: boolean;
  createdAt: string;
}
