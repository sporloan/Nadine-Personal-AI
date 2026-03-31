export type Role = 'user' | 'model' | 'system';

export interface Message {
  role: Role;
  content: string;
  timestamp: number;
}

export interface UserMemory {
  summary: string;
  lastUpdated: number;
}

export interface ChatSession {
  id: string;
  messages: Message[];
  createdAt: number;
}
