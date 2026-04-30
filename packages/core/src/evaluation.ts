import {
  getMaterialById,
  getQuestionById,
  getTopicById,
  materialChunks,
  questions,
} from "./mock-data";
import type {
  AnswerFeedback,
  AttemptEvaluation,
  EvaluationCitation,
  FreeTextQuestion,
  MaterialChunk,
  MultipleChoiceQuestion,
  PracticeQuestion,
  SubmissionAnswer,
} from "./types";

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

export function retrieveRelevantChunks(question: PracticeQuestion, answer?: SubmissionAnswer) {
  const answerTokens = tokenize(answer?.textAnswer ?? answer?.selectedOptionId ?? "");
  const questionTokens = tokenize(question.prompt);

  return materialChunks
    .filter((chunk) => chunk.topicId === question.topicId)
    .map((chunk) => ({
      chunk,
      score:
        overlapScore(chunk.keywords, questionTokens) * 2 +
        overlapScore(chunk.keywords, answerTokens) +
        overlapScore(tokenize(chunk.excerpt), answerTokens),
    }))
    .sort((left, right) => right.score - left.score)
    .slice(0, 2)
    .map((entry) => entry.chunk);
}

function createCitation(chunk: MaterialChunk): EvaluationCitation {
  return {
    materialId: chunk.materialId,
    section: chunk.section,
    page: chunk.page,
    excerpt: chunk.excerpt,
  };
}

function evaluateMultipleChoice(
  question: MultipleChoiceQuestion,
  answer: SubmissionAnswer | undefined,
): AnswerFeedback {
  const citations = retrieveRelevantChunks(question, answer).map(createCitation);
  const isCorrect = answer?.selectedOptionId === question.correctOptionId;

  return {
    questionId: question.id,
    score: isCorrect ? 1 : 0,
    maxScore: 1,
    isCorrect,
    summary: isCorrect ? "Correct answer." : "The selected answer does not match the study material.",
    explanation: question.explanation,
    improvementSteps: isCorrect
      ? ["Keep using the discriminant to reason about the number of roots."]
      : [
          "Revisit the discriminant chart in the uploaded packet.",
          "Memorize what positive, zero, and negative values imply.",
        ],
    weakTopics: isCorrect ? [] : [question.topicId],
    citations,
    insufficientSource: citations.length === 0,
  };
}

function gradeRubricHit(answerText: string, rubricPoint: string) {
  const answerTokens = tokenize(answerText);
  const rubricTokens = tokenize(rubricPoint);
  if (rubricTokens.length === 0) {
    return false;
  }

  return overlapScore(answerTokens, rubricTokens) >= Math.max(1, Math.ceil(rubricTokens.length / 3));
}

function evaluateFreeText(
  question: FreeTextQuestion,
  answer: SubmissionAnswer | undefined,
): AnswerFeedback {
  const textAnswer = answer?.textAnswer?.trim() ?? "";
  const citations = retrieveRelevantChunks(question, answer).map(createCitation);
  const rubricHits = question.rubric.filter((point) => gradeRubricHit(textAnswer, point));
  const score = rubricHits.length;
  const maxScore = question.rubric.length;
  const topic = getTopicById(question.topicId);
  const insufficientSource = citations.length === 0;
  const missedRubric = question.rubric.filter((point) => !rubricHits.includes(point));

  return {
    questionId: question.id,
    score,
    maxScore,
    isCorrect: score === maxScore,
    summary:
      score === maxScore
        ? "Strong answer grounded in the uploaded materials."
        : `You covered ${score} of ${maxScore} expected ideas for ${topic?.title ?? "this topic"}.`,
    explanation:
      score === maxScore
        ? "Your explanation lines up with the study notes and uses the right reasoning."
        : `Your answer is missing: ${missedRubric.join("; ")}.`,
    improvementSteps:
      score === maxScore
        ? ["Practice making the explanation shorter while keeping the same ideas."]
        : missedRubric.map((point) => `Add this idea explicitly: ${point}`),
    weakTopics: score === maxScore ? [] : [question.topicId],
    citations,
    insufficientSource,
  };
}

export function buildGroundedEvaluationPrompt(question: PracticeQuestion, answer: SubmissionAnswer) {
  const relevantChunks = retrieveRelevantChunks(question, answer);

  return [
    "You are grading a student answer for NoNameStudy.",
    "Only use the provided study material excerpts and the question metadata.",
    "If the excerpts are insufficient, state that clearly instead of guessing.",
    `Question: ${question.prompt}`,
    `Student answer: ${answer.textAnswer ?? answer.selectedOptionId ?? "No answer provided."}`,
    "Retrieved study material:",
    ...relevantChunks.map(
      (chunk) =>
        `- [${chunk.section}, page ${chunk.page}] ${chunk.excerpt}`,
    ),
    "Return JSON with: summary, explanation, improvementSteps, weakTopics, insufficientSource.",
  ].join("\n");
}

export function evaluateSubmission(
  answers: SubmissionAnswer[],
  practiceQuestionIds = questions.map((question) => question.id),
): AttemptEvaluation {
  const feedback = practiceQuestionIds
    .map((questionId) => {
      const question = getQuestionById(questionId);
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
      .map((entry) => getTopicById(getQuestionById(entry.questionId)?.topicId ?? "")?.title ?? "Core skill"),
    focusAreas: weakTopicIds.map((topicId) => getTopicById(topicId)?.title ?? topicId),
    answerFeedback: feedback,
  };
}

export function getCitationLabels(citations: EvaluationCitation[]) {
  return citations
    .map((citation) => {
      if (citation.materialTitle) {
        return `${citation.materialTitle} p.${citation.page}`;
      }

      const material = getMaterialById(citation.materialId);
      return `${material?.title ?? "Material"} p.${citation.page}`;
    })
    .join(", ");
}
