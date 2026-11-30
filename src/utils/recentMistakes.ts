import type { Question, WrongQuestionRecord } from '../types/exam.ts';

export function getRecentMistakeQuestionIds(
  wrongQuestions: WrongQuestionRecord[],
  questions: Question[],
  limit = 5
): string[] {
  const validQuestionIds = new Set(questions.map((q) => q.id));

  return [...wrongQuestions]
    .filter((rec) => validQuestionIds.has(rec.questionId))
    .sort((a, b) => {
      const ta = new Date(a.lastWrongAt).getTime();
      const tb = new Date(b.lastWrongAt).getTime();
      const safeA = Number.isNaN(ta) ? 0 : ta;
      const safeB = Number.isNaN(tb) ? 0 : tb;
      return safeB - safeA;
    })
    .slice(0, limit)
    .map((rec) => rec.questionId);
}
