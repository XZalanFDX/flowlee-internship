import type { FieldError } from './api_zalan';
import type { BookValidationResult } from './validateBook_zalan';

export const CHAT_LIMITS = {
  messageMin: 1,
  messageMax: 1000,
  maxHistoryMessages: 10,
  maxToolUses: 5,
  conversationTtlDays: 7,
} as const;

export type ChatMessageRole = 'user' | 'assistant';

export interface ChatMessage {
  role: ChatMessageRole;
  content: string;
  createdAt: string;
}

export interface ChatRequest {
  message: string;
  conversationId?: string;
}

export interface ChatResponse {
  answer: string;
  conversationId: string;
}

const ALLOWED_CHAT_REQUEST_FIELDS = new Set(['message', 'conversationId']);

export function validateChatRequest(input: unknown): BookValidationResult {
  const errors: string[] = [];
  const fieldErrors: FieldError[] = [];

  const addError = (field: string, message: string) => {
    errors.push(message);
    fieldErrors.push({ field, message });
  };

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    addError('chat', 'request body must be a JSON object');
    return { isValid: false, errors, fieldErrors };
  }

  const data = input as Record<string, unknown>;

  for (const key of Object.keys(data)) {
    if (!ALLOWED_CHAT_REQUEST_FIELDS.has(key)) {
      addError(key, `unknown field "${key}" is not allowed`);
    }
  }

  if (
    typeof data.message !== 'string' ||
    data.message.trim().length < CHAT_LIMITS.messageMin
  ) {
    addError('message', 'message is required');
  } else if (data.message.length > CHAT_LIMITS.messageMax) {
    addError(
      'message',
      `message must be at most ${CHAT_LIMITS.messageMax} characters`
    );
  }

  if (data.conversationId !== undefined && data.conversationId !== null) {
    if (
      typeof data.conversationId !== 'string' ||
      data.conversationId.trim().length === 0 ||
      data.conversationId.length > 128
    ) {
      addError(
        'conversationId',
        'conversationId must be a non-empty string up to 128 characters'
      );
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    fieldErrors,
  };
}
