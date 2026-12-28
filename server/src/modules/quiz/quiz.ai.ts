import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { env } from '../../config/env.js';

export type GenerateQuizInput = {
  topic: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  questionCount: number;
};

export type GeneratedQuestion = {
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
};

export function buildGeneratedQuizSchema(expectedCount: number) {
  return z
    .array(
      z.object({
        text: z.string().trim().min(5),
        options: z
          .tuple([
            z.string().trim().min(1),
            z.string().trim().min(1),
            z.string().trim().min(1),
            z.string().trim().min(1),
          ])
          .refine(
            (opts) => new Set(opts.map((o) => o.toLowerCase())).size === 4,
            'All 4 options must be distinct.',
          ),
        correctIndex: z.number().int().min(0).max(3),
      }),
    )
    .length(expectedCount);
}

export async function generateQuizQuestions(
  input: GenerateQuizInput,
): Promise<GeneratedQuestion[]> {
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  // Send only topic, difficulty, and question count (never names or personal data).
  const prompt = [
    `Generate exactly ${input.questionCount} multiple-choice quiz questions.`,
    `Topic: ${input.topic}`,
    `Difficulty: ${input.difficulty}`,
    'Each question must have exactly 4 distinct answer options and one correctIndex from 0 to 3.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: env.GEMINI_MODEL,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            text: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctIndex: { type: Type.INTEGER },
          },
          required: ['text', 'options', 'correctIndex'],
        },
      },
      abortSignal: AbortSignal.timeout(30_000),
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned an empty response.');
  }

  const raw: unknown = JSON.parse(response.text);
  const schema = buildGeneratedQuizSchema(input.questionCount);
  return schema.parse(raw);
}
