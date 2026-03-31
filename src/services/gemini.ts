import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { Message } from "../types";

export class GeminiService {
  private ai: GoogleGenAI;
  private model: string = "gemini-3-flash-preview";

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async chat(messages: Message[], systemInstruction?: string): Promise<string> {
    try {
      const response = await this.ai.models.generateContent({
        model: this.model,
        contents: messages.map(m => ({
          role: m.role === 'system' ? 'user' : m.role, // Gemini SDK handles system instructions separately or as user prompts if not supported directly in simple calls
          parts: [{ text: m.content }]
        })),
        config: {
          systemInstruction: systemInstruction,
        }
      });

      return response.text || "Maaf, saya tidak bisa memberikan respon.";
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      throw new Error(error.message || "Terjadi kesalahan saat menghubungi AI.");
    }
  }

  async summarize(history: Message[], existingSummary: string = ""): Promise<string> {
    const prompt = `
      Anda adalah asisten AI yang bertugas mengelola "Memori Jangka Panjang" tentang user.
      
      MEMORI SAAT INI:
      ${existingSummary || "Belum ada informasi yang tersimpan."}
      
      RIWAYAT PERCAKAPAN TERBARU:
      ${history.map(m => `${m.role}: ${m.content}`).join('\n')}
      
      TUGAS:
      Berdasarkan riwayat percakapan terbaru, perbarui MEMORI SAAT INI. 
      Tambahkan informasi penting yang baru (seperti nama, hobi, preferensi, fakta unik, dll) tanpa menghapus informasi penting yang sudah ada sebelumnya.
      Jika ada informasi yang bertentangan, gunakan informasi yang paling baru.
      Buat rangkuman yang padat, informatif, dan dalam bahasa Indonesia.
      Hanya berikan teks rangkumannya saja.
    `;

    try {
      const response = await this.ai.models.generateContent({
        model: this.model,
        contents: [{ parts: [{ text: prompt }] }]
      });
      return response.text || existingSummary;
    } catch (error) {
      console.error("Summarization Error:", error);
      return existingSummary;
    }
  }
}
