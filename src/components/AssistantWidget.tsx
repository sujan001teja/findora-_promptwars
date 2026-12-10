import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { apiFetch } from '../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'gemini_ai' | 'demo_fallback';
}

const SUGGESTED_QUESTIONS = [
  'How does FINDORA verify item ownership?',
  'What weights power the AI matching score?',
  'Which items are currently open in Discover?',
  'What should I do if I lost something at an airport?',
];

export function AssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello — I am the FINDORA Recovery Concierge. Ask me about lost or found reports, our private ownership verification, or how AI matching works.',
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping, open]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setIsTyping(true);

    try {
      const res = await apiFetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextMessages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant is currently unavailable.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          source: data.source,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-err-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Sorry, I could not reach the FINDORA concierge right now.',
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40">
      {open && (
        <section
          aria-label="FINDORA AI Concierge Assistant"
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[370px] bg-white border border-[#E5DFD2] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh] animate-fade-up"
        >
          {/* Forest-Green Header */}
          <div className="bg-[#173D32] text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#215043] border border-[#DCE9DF]/25 flex items-center justify-center shrink-0">
                <BrandMark className="w-6 h-6" tone="ivory" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white truncate">
                  FINDORA Concierge
                </h2>
                <p className="text-[11px] text-[#DCE9DF] truncate">
                  Discovery & Recovery Guidance
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Minimize FINDORA assistant"
              className="p-1.5 text-[#DCE9DF] hover:text-white hover:bg-[#215043] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF9F6]/60 min-h-[220px] max-h-[340px]"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#173D32] text-white'
                      : 'bg-white border border-[#E5DFD2] text-[#1E2421]'
                  }`}
                >
                  <p>{msg.content}</p>
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex justify-start" aria-label="Assistant is typing">
                <div className="bg-white border border-[#E5DFD2] rounded-xl px-4 py-3 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#173D32] animate-typing-dot-1" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#173D32] animate-typing-dot-2" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#173D32] animate-typing-dot-3" />
                </div>
              </div>
            )}
          </div>

          {/* Suggested Questions */}
          {messages.length <= 2 && (
            <div className="px-4 py-2.5 bg-white border-t border-[#E5DFD2] flex flex-wrap gap-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  disabled={isTyping}
                  className="text-left text-xs text-[#173D32] bg-[#ECF3EE] hover:bg-[#DCE9DF] border border-[#DCE9DF] rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-white border-t border-[#E5DFD2] flex items-center gap-2"
          >
            <label htmlFor="assistant-input" className="sr-only">
              Ask FINDORA assistant
            </label>
            <input
              id="assistant-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about matching, verification, or reports..."
              className="flex-1 px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E5DFD2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173D32] focus:bg-white"
            />
            <button
              type="submit"
              disabled={isTyping || input.trim().length < 2}
              aria-label="Send message"
              className="p-2.5 bg-[#173D32] hover:bg-[#102D24] disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Close FINDORA Assistant' : 'Open FINDORA AI Assistant'}
        className="ml-auto inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#173D32] hover:bg-[#102D24] rounded-xl shadow-lg border border-[#215043] transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap cursor-pointer"
      >
        <MessageCircle className="w-4 h-4 text-[#DCE9DF]" />
        <span>{open ? 'Close Concierge' : 'FINDORA Assistant'}</span>
      </button>
    </div>
  );
}
