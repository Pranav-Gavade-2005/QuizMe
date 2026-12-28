import { describe, expect, it } from 'vitest';
import { buildGeneratedQuizSchema } from '../src/modules/quiz/quiz.ai.js';

describe('quiz AI validation', () => {
  it('accepts valid questions and rejects wrong count or duplicate options', () => {
    const schema = buildGeneratedQuizSchema(2);

    const valid = [
      { text: 'What is 2 + 2?', options: ['1', '2', '3', '4'], correctIndex: 3 },
      { text: 'What is 3 + 3?', options: ['4', '5', '6', '7'], correctIndex: 2 },
    ];
    expect(schema.safeParse(valid).success).toBe(true);

    // Wrong count
    expect(schema.safeParse([valid[0]]).success).toBe(false);

    // Duplicate option (case-insensitive)
    expect(
      schema.safeParse([
        { text: 'Dup test?', options: ['Yes', 'yes', 'No', 'Maybe'], correctIndex: 0 },
        valid[1],
      ]).success,
    ).toBe(false);

    // Invalid correctIndex
    expect(
      schema.safeParse([
        { text: 'Bad index?', options: ['A', 'B', 'C', 'D'], correctIndex: 4 },
        valid[1],
      ]).success,
    ).toBe(false);
  });
});
