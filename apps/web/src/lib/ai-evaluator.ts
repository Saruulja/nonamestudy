import {
  getTopicById,
  questions,
  type AnswerFeedback,
  type AttemptEvaluation,
  type FreeTextQuestion,
  type MultipleChoiceQuestion,
  type PracticeQuestion,
  type SubmissionAnswer,
} from "@nonamestudy/core";

interface LiveMaterialChunk {
  id: string;
  materialId: string;
  materialTitle: string;
  topicId: string;
  page: number;
  section: string;
  excerpt: string;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "be",
  "by",
  "for",
  "from",
  "how",
  "if",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
]);

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token && !STOP_WORDS.has(token));
}

function overlapScore(source: string[], target: string[]) {
  const sourceSet = new Set(source);
  return target.reduce((score, token) => score + (sourceSet.has(token) ? 1 : 0), 0);
}

function gradeRubricHit(answerText: string, rubricPoint: string) {
  const answerTokens = tokenize(answerText);
  const rubricTokens = tokenize(rubricPoint);
  if (rubricTokens.length === 0) {
    return false;
  }

  return overlapScore(answerTokens, rubricTokens) >= Math.max(1, Math.ceil(rubricTokens.length / 3));
}

function evaluateMultipleChoice(
  question: MultipleChoiceQuestion,
  answer: SubmissionAnswer | undefined,
): AnswerFeedback {
  const isCorrect = answer?.selectedOptionId === question.correctOptionId;

  return {
    questionId: question.id,
    score: isCorrect ? 1 : 0,
    maxScore: 1,
    isCorrect,
    summary: isCorrect ? "Correct answer." : "The selected answer does not match the saved correct option.",
    explanation: isCorrect
      ? "This answer matches the saved correct option."
      : "Review the saved correct option and compare it with your choice.",
    improvementSteps: isCorrect
      ? ["Keep using the same study-note logic when checking similar questions."]
      : [
          "Check the saved correct option before submitting again.",
          "Look for the key word that changes the meaning of the question.",
        ],
    weakTopics: isCorrect ? [] : [question.topicId],
    citations: [],
    insufficientSource: false,
  };
}

function evaluateFreeText(
  question: FreeTextQuestion,
  answer: SubmissionAnswer | undefined,
): AnswerFeedback {
  const textAnswer = answer?.textAnswer?.trim() ?? "";
  const rubricHits = question.rubric.filter((point) => gradeRubricHit(textAnswer, point));
  const rubricMaxScore = Math.max(question.rubric.length, 1);
  const coverageRatio = rubricHits.length / rubricMaxScore;
  const score =
    textAnswer.length === 0
      ? 1
      : coverageRatio >= 0.999
        ? 5
        : coverageRatio >= 0.75
          ? 4
          : coverageRatio >= 0.45
            ? 3
            : coverageRatio > 0
              ? 2
              : 1;
  const maxScore = 5;
  const topic = getTopicById(question.topicId);
  const missedRubric = question.rubric.filter((point) => !rubricHits.includes(point));

  return {
    questionId: question.id,
    score,
    maxScore,
    isCorrect: score === maxScore,
    summary:
      score === maxScore
        ? "Strong answer."
        : `This answer reached ${score} out of 5 for ${topic?.title ?? "this topic"}.`,
    explanation:
      score === maxScore
        ? "Your explanation covers the expected reasoning and the final answer."
        : missedRubric.length > 0
          ? `Your answer is missing: ${missedRubric.join("; ")}.`
          : "The answer does not fully match the expected reasoning and final answer.",
    improvementSteps:
      score === maxScore
        ? ["Practice making the explanation shorter while keeping the same ideas."]
        : missedRubric.length > 0
          ? missedRubric.map((point) => `Add this idea explicitly: ${point}`)
          : ["State the reasoning clearly and make the final answer explicit."],
    weakTopics: score === maxScore ? [] : [question.topicId],
    citations: [],
    insufficientSource: false,
  };
}

function findQuestionById(questionPool: PracticeQuestion[], questionId: string) {
  return questionPool.find((question) => question.id === questionId);
}

export async function runEvaluation(
  answers: SubmissionAnswer[],
  _materialChunks: LiveMaterialChunk[],
  practiceQuestionIds = questions.map((question) => question.id),
  questionPool: PracticeQuestion[] = questions,
): Promise<AttemptEvaluation> {
  const feedback = practiceQuestionIds
    .map((questionId) => {
      const question = findQuestionById(questionPool, questionId);
      const answer = answers.find((entry) => entry.questionId === questionId);

      if (!question) {
        return undefined;
      }

      return question.type === "multiple_choice"
        ? evaluateMultipleChoice(question, answer)
        : evaluateFreeText(question, answer);
    })
    .filter((entry): entry is AnswerFeedback => Boolean(entry));

  const overallScore = feedback.reduce((sum, entry) => sum + entry.score, 0);
  const maxScore = feedback.reduce((sum, entry) => sum + entry.maxScore, 0);
  const weakTopicIds = [...new Set(feedback.flatMap((entry) => entry.weakTopics))];

  return {
    attemptId: `attempt-${Date.now()}`,
    overallScore,
    maxScore,
    strengths: feedback
      .filter((entry) => entry.isCorrect)
      .map((entry) => getTopicById(findQuestionById(questionPool, entry.questionId)?.topicId ?? "")?.title ?? "Core skill"),
    focusAreas: weakTopicIds.map((topicId) => getTopicById(topicId)?.title ?? topicId),
    answerFeedback: feedback,
  };
}

export type { LiveMaterialChunk };
