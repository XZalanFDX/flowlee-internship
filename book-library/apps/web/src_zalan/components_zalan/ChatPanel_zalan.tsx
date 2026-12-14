import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CHAT_LIMITS, validateChatRequest } from '@book-library/shared';
import { useSendChatMessage } from '../api_zalan/bookQueries_zalan';
import { en } from '../i18n_zalan/en_zalan';
import { Button } from './ui_zalan/Button_zalan';

interface LocalChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface ChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ChatPanel({ isOpen, onClose }: ChatPanelProps) {
  const [messages, setMessages] = useState<LocalChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [failedPayload, setFailedPayload] = useState<{
    message: string;
    conversationId?: string;
  } | null>(null);

  const inputId = useId();
  const titleId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const chatMutation = useSendChatMessage();

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatMutation.isPending, failedPayload]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const sendMessage = (text: string, activeConversationId?: string) => {
    setValidationError(null);
    setFailedPayload(null);

    chatMutation.mutate(
      {
        message: text,
        conversationId: activeConversationId,
      },
      {
        onSuccess: (response) => {
          setConversationId(response.conversationId);
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: 'assistant',
              text: response.answer,
            },
          ]);
        },
        onError: () => {
          setFailedPayload({
            message: text,
            conversationId: activeConversationId,
          });
        },
        onSettled: () => {
          requestAnimationFrame(() => inputRef.current?.focus());
        },
      }
    );
  };

  const handleQuickPrompt = (prompt: string) => {
    if (chatMutation.isPending) {
      return;
    }
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'user',
        text: prompt,
      },
    ]);
    setDraft('');
    sendMessage(prompt, conversationId);
  };

  const handleSubmit = (event?: FormEvent) => {
    event?.preventDefault();
    if (chatMutation.isPending) {
      return;
    }

    const validation = validateChatRequest({
      message: draft,
      conversationId,
    });
    if (!validation.isValid) {
      setValidationError(validation.errors[0] ?? en.chat.errorTitle);
      return;
    }

    const trimmed = draft.trim();
    setMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: 'user',
        text: trimmed,
      },
    ]);
    setDraft('');
    sendMessage(trimmed, conversationId);
  };

  const handleRetry = () => {
    if (!failedPayload || chatMutation.isPending) {
      return;
    }
    sendMessage(failedPayload.message, failedPayload.conversationId);
  };

  const handleNewChat = () => {
    if (chatMutation.isPending) {
      return;
    }
    setMessages([]);
    setConversationId(undefined);
    setDraft('');
    setValidationError(null);
    setFailedPayload(null);
    chatMutation.reset();
    inputRef.current?.focus();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  return (
    <aside
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex flex-col bg-white lg:static lg:z-auto lg:h-[calc(100vh-3rem)] lg:w-[380px] lg:shrink-0 lg:sticky lg:top-6 lg:rounded-2xl lg:border lg:border-slate-200 lg:shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-bold text-slate-900">
            {en.chat.title}
          </h2>
          <p className="truncate text-xs text-slate-600">{en.chat.subtitle}</p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleNewChat}
            disabled={chatMutation.isPending}
          >
            {en.chat.newChatButton}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label={en.chat.closeAriaLabel}
          >
            {en.chat.closeButton}
          </Button>
        </div>
      </div>

      <div
        role="log"
        aria-live="polite"
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
      >
        {messages.length === 0 && !chatMutation.isPending && !failedPayload && (
          <div className="space-y-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <p>{en.chat.emptyPrompt}</p>
            <div className="flex flex-wrap gap-2">
              {en.chat.quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleQuickPrompt(prompt)}
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((item) => {
          const isUser = item.role === 'user';
          return (
            <div
              key={item.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <span className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {isUser ? en.chat.userRoleLabel : en.chat.assistantRoleLabel}
              </span>
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words ${
                  isUser
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-900'
                }`}
              >
                {item.text}
              </div>
            </div>
          );
        })}

        {chatMutation.isPending && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 px-3.5 py-2.5 text-sm font-medium text-slate-700">
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-600 [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-600 [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-600" />
              </span>
              <span>{en.chat.thinkingLabel}</span>
            </div>
          </div>
        )}

        {failedPayload && chatMutation.isError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900"
          >
            <p className="font-semibold">{en.chat.errorTitle}</p>
            <p className="mt-1 text-xs text-rose-800">
              {chatMutation.error.statusCode > 0
                ? `(${chatMutation.error.statusCode}) ${chatMutation.error.message}`
                : chatMutation.error.message}
            </p>
            <div className="mt-3">
              <Button
                variant="danger"
                size="sm"
                onClick={handleRetry}
                disabled={chatMutation.isPending}
              >
                {en.chat.tryAgainButton}
              </Button>
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 bg-white p-3 sm:p-4 lg:rounded-b-2xl"
      >
        <label htmlFor={inputId} className="sr-only">
          {en.chat.inputLabel}
        </label>
        <textarea
          ref={inputRef}
          id={inputId}
          rows={2}
          maxLength={CHAT_LIMITS.messageMax}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (validationError) {
              setValidationError(null);
            }
          }}
          onKeyDown={handleTextareaKeyDown}
          placeholder={en.chat.inputPlaceholder}
          disabled={chatMutation.isPending}
          className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 disabled:bg-slate-50"
        />

        {validationError && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700">
            {validationError}
          </p>
        )}

        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            {en.chat.charCount(draft.length, CHAT_LIMITS.messageMax)}
          </span>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={chatMutation.isPending || draft.trim().length === 0}
          >
            {en.chat.sendButton}
          </Button>
        </div>
      </form>
    </aside>
  );
}
