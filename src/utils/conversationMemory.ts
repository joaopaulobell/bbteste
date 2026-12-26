import type { ChatMessage } from '../types/assistant.ts';

export interface HistoryTurn {
  role: 'child' | 'assistant';
  text: string;
}

export const DEFAULT_MAX_HISTORY_TURNS = 12;
export const MAX_HISTORY_TEXT_LENGTH = 320;

/**
 * Extracts clean recent conversation turns from UI messages so Gemini remembers
 * what was just asked and answered across consecutive turns.
 */
export function buildConversationContext(
  messages: ReadonlyArray<Pick<ChatMessage, 'id' | 'role' | 'text'>>,
  maxTurns: number = DEFAULT_MAX_HISTORY_TURNS
): HistoryTurn[] {
  const safeMax = Math.max(2, Math.min(20, Math.round(maxTurns)));
  const cleaned: HistoryTurn[] = [];

  for (const msg of messages) {
    if (msg.id === 'msg-welcome') continue;
    const text = typeof msg.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim() : '';
    if (!text) continue;
    if (msg.role !== 'child' && msg.role !== 'assistant') continue;
    cleaned.push({
      role: msg.role,
      text: text.slice(0, MAX_HISTORY_TEXT_LENGTH),
    });
  }

  return cleaned.slice(-safeMax);
}

/**
 * Validates and caps incoming conversation history on the backend.
 */
export function sanitizeConversationHistory(
  raw: unknown,
  maxTurns: number = DEFAULT_MAX_HISTORY_TURNS
): HistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  const safeMax = Math.max(2, Math.min(20, Math.round(maxTurns)));
  const turns: HistoryTurn[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const textRaw = (item as { text?: unknown }).text;
    if (role !== 'child' && role !== 'assistant') continue;
    if (typeof textRaw !== 'string') continue;
    const text = textRaw.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    turns.push({
      role,
      text: text.slice(0, MAX_HISTORY_TEXT_LENGTH),
    });
  }

  return turns.slice(-safeMax);
}

/**
 * Formats recent conversation turns as clear chronological context for Gemini.
 */
export function formatHistoryContextPrompt(
  history: ReadonlyArray<HistoryTurn>,
  childName: string,
  assistantName: string
): string {
  if (!history.length) return '';
  const safeChild = (childName || 'Criança').trim().slice(0, 32);
  const safeAssistant = (assistantName || 'Bip').trim().slice(0, 24);
  const lines = history.map((turn) =>
    turn.role === 'child' ? `${safeChild}: ${turn.text}` : `${safeAssistant}: ${turn.text}`
  );
  return [
    'Histórico recente da conversa (lembre-se exatamente do que você e a criança acabaram de falar):',
    ...lines,
  ].join('\n');
}
