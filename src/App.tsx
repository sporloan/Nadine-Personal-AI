/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  Settings as SettingsIcon, 
  Trash2, 
  Bot, 
  User, 
  BrainCircuit, 
  RefreshCw,
  Key,
  MessageSquare,
  ChevronRight,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { Message, UserMemory, ChatSession } from './types';
import { GeminiService } from './services/gemini';
import { cn } from './lib/utils';

const STORAGE_KEYS = {
  SESSIONS: 'ai_chatbot_sessions',
  ACTIVE_SESSION_ID: 'ai_chatbot_active_session_id',
  API_KEY: 'ai_chatbot_api_key',
  MEMORY: 'ai_chatbot_user_memory'
};

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [memory, setMemory] = useState<UserMemory>({ summary: '', lastUpdated: 0 });
  const [showMemory, setShowMemory] = useState(false);
  const [showSessions, setShowSessions] = useState(true);

  const scrollRef = useRef<HTMLDivElement>(null);
  const geminiRef = useRef<GeminiService | null>(null);

  const activeSession = sessions.find(s => s.id === activeSessionId);
  const messages = activeSession?.messages || [];

  const [isLoaded, setIsLoaded] = useState(false);

  // Load data from local storage
  useEffect(() => {
    const savedSessions = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    const savedActiveId = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION_ID);
    const savedApiKey = localStorage.getItem(STORAGE_KEYS.API_KEY);
    const savedMemory = localStorage.getItem(STORAGE_KEYS.MEMORY);

    if (savedSessions) {
      const parsedSessions = JSON.parse(savedSessions);
      setSessions(parsedSessions);
      if (savedActiveId && parsedSessions.some((s: any) => s.id === savedActiveId)) {
        setActiveSessionId(savedActiveId);
      } else if (parsedSessions.length > 0) {
        setActiveSessionId(parsedSessions[0].id);
      }
    } else {
      // Create initial session if none exist
      const initialSession: ChatSession = {
        id: crypto.randomUUID(),
        messages: [],
        createdAt: Date.now()
      };
      setSessions([initialSession]);
      setActiveSessionId(initialSession.id);
    }

    if (savedApiKey) {
      setApiKey(savedApiKey);
      geminiRef.current = new GeminiService(savedApiKey);
    } else {
      setIsSettingsOpen(true);
    }
    if (savedMemory) setMemory(JSON.parse(savedMemory));
    
    setIsLoaded(true);
  }, []);

  // Save sessions to local storage
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
    }
  }, [sessions, isLoaded]);

  // Save active session ID
  useEffect(() => {
    if (isLoaded && activeSessionId) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_SESSION_ID, activeSessionId);
    }
  }, [activeSessionId, isLoaded]);

  // Scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: crypto.randomUUID(),
      messages: [],
      createdAt: Date.now()
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Hapus sesi percakapan ini?')) {
      setSessions(prev => {
        const updated = prev.filter(s => s.id !== id);
        
        // If no sessions left, create a new one
        if (updated.length === 0) {
          const initialSession: ChatSession = {
            id: crypto.randomUUID(),
            messages: [],
            createdAt: Date.now()
          };
          setActiveSessionId(initialSession.id);
          return [initialSession];
        }

        // If we deleted the active session, switch to the first available one
        if (activeSessionId === id) {
          setActiveSessionId(updated[0].id);
        }
        
        return updated;
      });
    }
  };

  const clearAllSessions = () => {
    if (confirm('Hapus SEMUA riwayat percakapan? Tindakan ini tidak dapat dibatalkan.')) {
      const initialSession: ChatSession = {
        id: crypto.randomUUID(),
        messages: [],
        createdAt: Date.now()
      };
      setSessions([initialSession]);
      setActiveSessionId(initialSession.id);
      // The useEffect will handle saving this to localStorage
    }
  };

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(STORAGE_KEYS.API_KEY, apiKey);
    geminiRef.current = new GeminiService(apiKey);
    setIsSettingsOpen(false);
  };

  const updateMemory = async (currentMessages: Message[]) => {
    if (!geminiRef.current || currentMessages.length < 2) return;
    
    try {
      // Pass the current summary so the AI can update it cumulatively
      const summary = await geminiRef.current.summarize(currentMessages, memory.summary);
      if (summary && summary !== memory.summary) {
        const newMemory = { summary, lastUpdated: Date.now() };
        setMemory(newMemory);
        localStorage.setItem(STORAGE_KEYS.MEMORY, JSON.stringify(newMemory));
      }
    } catch (error) {
      console.error("Failed to update memory:", error);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !geminiRef.current || isLoading || !activeSessionId) return;

    const userMessage: Message = {
      role: 'user',
      content: input,
      timestamp: Date.now()
    };

    const updatedMessages = [...messages, userMessage];
    
    setSessions(prev => prev.map(s => 
      s.id === activeSessionId ? { ...s, messages: updatedMessages } : s
    ));
    
    setInput('');
    setIsLoading(true);

    try {
      const systemInstruction = `
        Anda adalah asisten AI pribadi yang cerdas dan ramah. 
        Anda memiliki memori tentang user untuk memberikan konteks yang lebih personal.
        
        MEMORI USER SAAT INI (Konteks Global):
        ${memory.summary || "Belum ada informasi spesifik tentang user."}
        
        Gunakan informasi di atas untuk mengenali user dan memberikan respon yang relevan dengan preferensi mereka. 
        Jika user memberikan informasi baru yang penting, ingatlah itu.
        Responlah dalam bahasa Indonesia yang natural.
      `;

      const response = await geminiRef.current.chat(updatedMessages, systemInstruction);
      
      const aiMessage: Message = {
        role: 'model',
        content: response,
        timestamp: Date.now()
      };

      const finalMessages = [...updatedMessages, aiMessage];
      
      setSessions(prev => prev.map(s => 
        s.id === activeSessionId ? { ...s, messages: finalMessages } : s
      ));
      
      // Update memory every 4 messages or so to keep it fresh
      if (finalMessages.length % 4 === 0) {
        updateMemory(finalMessages);
      }
    } catch (error: any) {
      setSessions(prev => prev.map(s => 
        s.id === activeSessionId ? { 
          ...s, 
          messages: [...s.messages, {
            role: 'model',
            content: `Error: ${error.message}. Pastikan API Key Anda valid.`,
            timestamp: Date.now()
          }] 
        } : s
      ));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0F0F0F] text-gray-100 font-sans selection:bg-indigo-500/30 overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-black/20 backdrop-blur-md sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setShowSessions(!showSessions)}
            className="p-2 rounded-lg hover:bg-white/5 text-gray-400 md:hidden"
          >
            <ChevronRight className={cn("w-5 h-5 transition-transform", showSessions && "rotate-180")} />
          </button>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
              Personal AI
            </h1>
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] uppercase tracking-widest text-gray-500 font-semibold">Online</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button 
            onClick={() => setShowMemory(!showMemory)}
            className={cn(
              "p-2.5 rounded-xl transition-all duration-200 border",
              showMemory 
                ? "bg-indigo-500/10 border-indigo-500/50 text-indigo-400 shadow-[0_0_15px_rgba(99,102,241,0.1)]" 
                : "hover:bg-white/5 border-transparent text-gray-400"
            )}
            title="User Memory"
          >
            <BrainCircuit className="w-5 h-5" />
          </button>
          <button 
            onClick={() => setIsSettingsOpen(true)}
            className="p-2.5 rounded-xl hover:bg-white/5 text-gray-400 transition-all border border-transparent hover:border-white/10"
            title="Settings"
          >
            <SettingsIcon className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden relative">
        {/* Sessions Sidebar */}
        <AnimatePresence>
          {showSessions && (
            <motion.aside 
              initial={{ x: -300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -300, opacity: 0 }}
              className="w-72 border-r border-white/10 bg-black/40 backdrop-blur-2xl flex flex-col z-20 absolute left-0 top-0 bottom-0 md:relative"
            >
              <div className="p-4 flex gap-2">
                <button 
                  onClick={createNewSession}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition-all text-sm font-medium text-gray-200"
                >
                  <RefreshCw className="w-4 h-4" />
                  Sesi Baru
                </button>
                <button 
                  onClick={clearAllSessions}
                  className="p-3 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-xl transition-all text-red-400"
                  title="Hapus Semua Sesi"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-3 space-y-1">
                <div className="px-3 py-2">
                  <span className="text-[10px] font-bold text-gray-600 uppercase tracking-widest">Riwayat Percakapan</span>
                </div>
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setActiveSessionId(s.id)}
                    className={cn(
                      "w-full flex items-center justify-between gap-3 px-3 py-3 rounded-xl transition-all group cursor-pointer",
                      activeSessionId === s.id 
                        ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20" 
                        : "hover:bg-white/5 text-gray-400 border border-transparent"
                    )}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <MessageSquare className="w-4 h-4 flex-shrink-0" />
                      <span className="text-sm truncate">
                        {s.messages.length > 0 
                          ? s.messages[0].content.substring(0, 30) + (s.messages[0].content.length > 30 ? '...' : '')
                          : "Percakapan Kosong"}
                      </span>
                    </div>
                    <button 
                      onClick={(e) => deleteSession(s.id, e)}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-500/20 hover:text-red-400 rounded-md transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-white/10">
                <div className="flex items-center gap-3 px-3 py-2">
                  <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center text-indigo-400">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-xs font-bold text-white truncate">User</p>
                    <p className="text-[10px] text-gray-500 truncate">Personal AI Companion</p>
                  </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#0F0F0F]">
          <div 
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-8 space-y-8 scroll-smooth scrollbar-thin scrollbar-thumb-white/10"
          >
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-6">
                <div className="w-20 h-20 rounded-3xl bg-white/5 flex items-center justify-center border border-white/10">
                  <MessageSquare className="w-10 h-10 text-gray-500" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-semibold text-white">Mulai Percakapan</h2>
                  <p className="text-gray-400 text-sm leading-relaxed">
                    Halo! Saya asisten AI pribadi Anda. Sesi ini akan disimpan secara terpisah, namun saya tetap mengingat informasi penting tentang Anda.
                  </p>
                </div>
                {!apiKey && (
                  <button 
                    onClick={() => setIsSettingsOpen(true)}
                    className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl transition-all font-medium shadow-lg shadow-indigo-600/20"
                  >
                    <Key className="w-4 h-4" />
                    Masukkan API Key
                  </button>
                )}
              </div>
            ) : (
              messages.map((msg, idx) => (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "flex gap-4 max-w-3xl mx-auto",
                    msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                  )}
                >
                  <div className={cn(
                    "w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center border",
                    msg.role === 'user' 
                      ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400" 
                      : "bg-white/5 border-white/10 text-gray-400"
                  )}>
                    {msg.role === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                  </div>
                  <div className={cn(
                    "flex flex-col space-y-1.5",
                    msg.role === 'user' ? "items-end" : "items-start"
                  )}>
                    <div className={cn(
                      "px-4 py-3 rounded-2xl text-[15px] leading-relaxed shadow-sm",
                      msg.role === 'user' 
                        ? "bg-indigo-600 text-white rounded-tr-none" 
                        : "bg-white/5 border border-white/10 text-gray-200 rounded-tl-none"
                    )}>
                      <div className="prose prose-invert max-w-none prose-p:leading-relaxed prose-pre:bg-black/50 prose-pre:border prose-pre:border-white/10">
                        <ReactMarkdown>
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                    </div>
                    <span className="text-[10px] text-gray-500 font-medium px-1">
                      {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </motion.div>
              ))
            )}
            {isLoading && (
              <div className="flex gap-4 max-w-3xl mx-auto">
                <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-gray-400">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="bg-white/5 border border-white/10 px-4 py-3 rounded-2xl rounded-tl-none">
                  <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="p-6 border-t border-white/10 bg-black/20 backdrop-blur-xl">
            <form 
              onSubmit={handleSendMessage}
              className="max-w-3xl mx-auto relative group"
            >
              <input 
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={apiKey ? "Ketik pesan Anda..." : "Masukkan API Key di pengaturan untuk memulai"}
                disabled={!apiKey || isLoading || !activeSessionId}
                className="w-full bg-white/5 border border-white/10 focus:border-indigo-500/50 focus:ring-4 focus:ring-indigo-500/10 rounded-2xl px-5 py-4 pr-14 outline-none transition-all placeholder:text-gray-600 text-[15px]"
              />
              <button 
                type="submit"
                disabled={!input.trim() || !apiKey || isLoading || !activeSessionId}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-gray-800 disabled:text-gray-600 text-white rounded-xl transition-all shadow-lg shadow-indigo-600/20"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
            <p className="text-center text-[10px] text-gray-600 mt-3 font-medium tracking-wide uppercase">
              Powered by Gemini 3 Flash • Multi-Session Active
            </p>
          </div>
        </div>

        {/* Memory Sidebar */}
        <AnimatePresence>
          {showMemory && (
            <motion.aside 
              initial={{ x: 300, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 300, opacity: 0 }}
              className="w-80 border-l border-white/10 bg-black/40 backdrop-blur-2xl p-6 overflow-y-auto z-20 absolute right-0 top-0 bottom-0 md:relative"
            >
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-2">
                  <BrainCircuit className="w-5 h-5 text-indigo-400" />
                  <h3 className="font-bold text-white tracking-tight">User Memory</h3>
                </div>
                <button 
                  onClick={() => setShowMemory(false)}
                  className="p-1.5 hover:bg-white/5 rounded-lg text-gray-500"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-6">
                <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/10 space-y-3">
                  <div className="flex items-center gap-2 text-indigo-400">
                    <Info className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider">Status</span>
                  </div>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    AI merangkum informasi penting dari percakapan Anda untuk memberikan konteks di sesi mendatang.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Rangkuman Global</span>
                    {memory.lastUpdated > 0 && (
                      <button 
                        onClick={() => updateMemory(messages)}
                        className="text-[10px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1 font-bold uppercase tracking-tighter"
                      >
                        <RefreshCw className="w-3 h-3" /> Update
                      </button>
                    )}
                  </div>
                  
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 min-h-[100px]">
                    {memory.summary ? (
                      <p className="text-sm text-gray-300 leading-relaxed italic">
                        "{memory.summary}"
                      </p>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center py-4">
                        <p className="text-xs text-gray-600 italic">Belum ada memori yang tersimpan.</p>
                      </div>
                    )}
                  </div>
                  
                  {memory.lastUpdated > 0 && (
                    <p className="text-[10px] text-gray-600 text-right font-medium">
                      Terakhir diperbarui: {new Date(memory.lastUpdated).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </main>

      {/* Settings Modal */}
      <AnimatePresence>
        {isSettingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsSettingsOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-[#1A1A1A] border border-white/10 rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex items-center gap-4 mb-8">
                <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 border border-indigo-500/20">
                  <SettingsIcon className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">Pengaturan</h2>
                  <p className="text-sm text-gray-500">Konfigurasi chatbot Anda</p>
                </div>
              </div>

              <form onSubmit={handleSaveApiKey} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                    <Key className="w-3 h-3" /> Gemini API Key
                  </label>
                  <input 
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Masukkan API Key Anda..."
                    className="w-full bg-black/40 border border-white/10 focus:border-indigo-500/50 rounded-xl px-4 py-3 outline-none transition-all text-sm"
                    required
                  />
                  <p className="text-[10px] text-gray-600 leading-relaxed">
                    Dapatkan API Key gratis di <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">Google AI Studio</a>.
                  </p>
                </div>

                <div className="pt-4 flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setIsSettingsOpen(false)}
                    className="flex-1 px-6 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl transition-all font-medium text-sm"
                  >
                    Batal
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all font-medium text-sm shadow-lg shadow-indigo-600/20"
                  >
                    Simpan
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
