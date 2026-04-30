import OpenAI from "openai";

import {
  getQuestionById,
  getTopicById,
  questions,
  type AnswerFeedback,
  type AttemptEvaluation,
  type EvaluationCitation,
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

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL?.trim() || "llama3.2:3b";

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

function createCitation(chunk: LiveMaterialChunk): EvaluationCitation {
  return {
    materialId: chunk.materialId,
    materialTitle: chunk.materialTitle,
    section: chunk.section,
    page: chunk.page,
    excerpt: chunk.excerpt,
  };
}

function retrieveRelevantChunks(
  question: PracticeQuestion,
  answer: SubmissionAnswer | undefined,
  materialChunks: LiveMaterialChunk[],
) {
  const answerTokens = tokenize(answer?.textAnswer ?? answer?.selectedOptionId ?? "");
  const questionTokens = tokenize(question.prompt);

  return materialChunks
    .map((chunk) => {
      const excerptTokens = tokenize(chunk.excerpt);
      return {
        chunk,
        score:
          (chunk.topicId === question.topicId ? 4 : 0) +
          overlapScore(excerptTokens, questionTokens) * 2 +
          overlapScore(excerptTokens, answerTokens) +
          overlapScore(questionTokens, answerTokens),
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 3)
    .map((entry) => entry.chunk);
}

function gradeRubricHit(answerText: string, rubricPoint: string) {
  const answerTokens = tokenize(answerText);
  const rubricTokens = tokenize(rubricPoint);
  if (rubricTokens.length === 0) {
    return false;
  }

  return overlapScore(answerTokens, rubricTokens) >= Math.max(1, Math.ceil(rubricTokens.length / 3));
}

function buildGroundedEvaluationPrompt(
  question: FreeTextQuestion,
  answer: SubmissionAnswer,
  citations: EvaluationCitation[],
) {
  return [
    "You are grading a student answer for NoNameStudy.",
    "Only use the provided study material excerpts and the question metadata.",
    "If the excerpts are insufficient, state that clearly instead of guessing.",
    `Question: ${question.prompt}`,
    `Student answer: ${answer.textAnswer ?? "No answer provided."}`,
    "Retrieved study material:",
    ...citations.map(
      (citation) =>
        `- [${citation.materialTitle ?? "Material"}, ${citation.section}, page ${citation.page}] ${citation.excerpt}`,
    ),
    "Return JSON with: score, summary, explanation, improvementSteps, weakTopics, insufficientSource.",
  ].join("\n");
}

function buildStrictFreeTextGradingPrompt(
  question: FreeTextQuestion,
  answer: SubmissionAnswer,
  citations: EvaluationCitation[],
  baselineFeedback: AnswerFeedback,
) {
  const retrievedContext =
    citations.length > 0
      ? citations
          .map(
            (citation) =>
              `- [${citation.materialTitle ?? "Material"}, ${citation.section}, page ${citation.page}] ${citation.excerpt}`,
          )
          .join("\n")
      : "- No study material excerpts were available.";

  const rubricText =
    question.rubric.length > 0
      ? question.rubric.map((point, index) => `${index + 1}. ${point}`).join("\n")
      : "No rubric points were saved for this question.";

  return [
    "You are a strict grader for NoNameStudy.",
    "Grade the student's answer from 1 to 5.",
    "",
    "Scoring rules:",
    "5 = completely correct, perfect answer, no mistakes",
    "4 = mostly correct, only a very small mistake",
    "3 = partially correct, some correct reasoning but important mistake or wrong final answer",
    "2 = mostly incorrect, very little correct idea",
    "1 = completely incorrect, blank, or unrelated",
    "",
    "STRICT RULES:",
    "- Do NOT guess what the student meant.",
    "- Do NOT give benefit of doubt.",
    "- If the final answer is wrong, the maximum score is 3.",
    "- If reasoning is missing, the maximum score is 2.",
    "- Only give 5 if everything is 100% correct.",
    "- Be harsh and consistent.",
    "- Use the correct answer, rubric, and study excerpts as the grading source.",
    "- If the excerpts are limited, you may still grade using the correct answer and rubric, but do not invent missing facts.",
    "",
    `Question: ${question.prompt}`,
    `Correct Answer: ${question.modelAnswer || "No saved correct answer."}`,
    `Student Answer: ${answer.textAnswer?.trim() || "Blank answer."}`,
    "",
    "Expected points:",
    rubricText,
    "",
    "Retrieved study material:",
    retrievedContext,
    "",
    "Baseline auto-check:",
    `- baselineScore: ${baselineFeedback.score}/${baselineFeedback.maxScore}`,
    `- baselineSummary: ${baselineFeedback.summary}`,
    `- baselineExplanation: ${baselineFeedback.explanation}`,
    "",
    "Return ONLY JSON in this shape:",
    "{",
    '  "score": number,',
    '  "reason": "short explanation (max 3 sentences)"',
    "}",
  ].join("\n");
}

function normalizeOptionalScore(score: unknown, maxScore: number) {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return null;
  }

  return Math.min(maxScore, Math.max(0, Math.round(score)));
}

function normalizeStrictGrade(score: unknown) {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return null;
  }

  return Math.min(5, Math.max(1, Math.round(score)));
}

function readOptionalString(value: unknown) {
  return typeof value === "string" ? value : null;
}

function evaluateMultipleChoice(
  question: MultipleChoiceQuestion,
  answer: SubmissionAnswer | undefined,
  materialChunks: LiveMaterialChunk[],
): AnswerFeedback {
  const citations = retrieveRelevantChunks(question, answer, materialChunks).map(createCitation);
  const isCorrect = answer?.selectedOptionId === question.correctOptionId;

  return {
    questionId: question.id,
    score: isCorrect ? 1 : 0,
    maxScore: 1,
    isCorrect,
    summary: isCorrect ? "Correct answer." : "The selected answer does not match the grounded study material.",
    explanation: question.explanation,
    improvementSteps: isCorrect
      ? ["Keep using the same study-note logic when checking similar questions."]
      : [
          "Revisit the cited study excerpt and compare each answer choice to it.",
          "Focus on the key vocabulary in the explanation before answering again.",
        ],
    weakTopics: isCorrect ? [] : [question.topicId],
    citations,
    insufficientSource: citations.length === 0,
  };
}

function evaluateFreeText(
  question: FreeTextQuestion,
  answer: SubmissionAnswer | undefined,
  materialChunks: LiveMaterialChunk[],
): AnswerFeedback {
  const textAnswer = answer?.textAnswer?.trim() ?? "";
  const citations = retrieveRelevantChunks(question, answer, materialChunks).map(createCitation);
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
        : `This answer reached ${score} out of 5 for ${topic?.title ?? "this topic"}.`,
    explanation:
      insufficientSource
        ? "I could not find enough matching study material for this topic yet, so this feedback is based mostly on the rubric."
        : score === maxScore
          ? "Your explanation lines up with the retrieved study material and uses the right reasoning."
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
    citations,
    insufficientSource,
  };
}

function parseJsonObject(text: string) {
  const fencedMatch = text.match(/```json\s*([\s\S]*?)```/i);
  const raw = fencedMatch?.[1] ?? text;
  const objectMatch = raw.match(/\{[\s\S]*\}/);

  if (!objectMatch) {
    return null;
  }

  try {
    return JSON.parse(objectMatch[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function findQuestionById(questionPool: PracticeQuestion[], questionId: string) {
  return questionPool.find((question) => question.id === questionId);
}

async function refineFeedbackWithOpenAI(
  currentFeedback: AnswerFeedback,
  answer: SubmissionAnswer | undefined,
): Promise<AnswerFeedback> {
  if (!process.env.OPENAI_API_KEY || !answer?.textAnswer) {
    return currentFeedback;
  }

  const question = getQuestionById(currentFeedback.questionId);
  if (!question || question.type !== "free_text") {
    return currentFeedback;
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.responses.create({
    model: process.env.OPENAI_MODEL ?? "gpt-4.1",
    input: buildStrictFreeTextGradingPrompt(question, answer, currentFeedback.citations, currentFeedback),
  });

  const parsed = parseJsonObject(response.output_text);
  if (!parsed) {
    return currentFeedback;
  }

  const nextScore = normalizeStrictGrade(parsed.score);
  const reason = typeof parsed.reason === "string" ? parsed.reason.trim() : "";

  return {
    ...currentFeedback,
    score: nextScore ?? currentFeedback.score,
    isCorrect: (nextScore ?? currentFeedback.score) === currentFeedback.maxScore,
    summary: reason || currentFeedback.summary,
    explanation: reason || currentFeedback.explanation,
    improvementSteps:
      nextScore !== null && nextScore >= 5
        ? ["Keep the same level of precision on the next free-answer question."]
        : currentFeedback.improvementSteps,
    weakTopics:
      nextScore !== null && nextScore >= 5 ? [] : currentFeedback.weakTopics,
  };
}

async function refineFeedbackWithOllama(
  currentFeedback: AnswerFeedback,
  answer: SubmissionAnswer | undefined,
): Promise<AnswerFeedback> {
  if (!answer?.textAnswer) {
    return currentFeedback;
  }

  const question = getQuestionById(currentFeedback.questionId);
  if (!question || question.type !== "free_text") {
    return currentFeedback;
  }

  const response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: false,
      format: "json",
      prompt: `${buildGroundedEvaluationPrompt(question, answer, currentFeedback.citations)}

Use the saved rubric result below as a baseline, but you may adjust the score if the student's wording shows more or less understanding.
- rubricScore: ${currentFeedback.score}
- maxScore: ${currentFeedback.maxScore}
- isCorrect: ${currentFeedback.isCorrect ? "true" : "false"}

Return valid JSON only.`,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama request failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as { response?: string };
  const parsed = parseJsonObject(payload.response ?? "");

  if (!parsed) {
    return currentFeedback;
  }

  const nextScore = normalizeOptionalScore(parsed.score, currentFeedback.maxScore);
  const nextSummary = readOptionalString(parsed.summary);
  const nextExplanation = readOptionalString(parsed.explanation);

  return {
    ...currentFeedback,
    score: nextScore ?? currentFeedback.score,
    isCorrect: (nextScore ?? currentFeedback.score) === currentFeedback.maxScore,
    summary: nextSummary ?? currentFeedback.summary,
    explanation: nextExplanation ?? currentFeedback.explanation,
    improvementSteps:
      Array.isArray(parsed.improvementSteps) && parsed.improvementSteps.length > 0
        ? parsed.improvementSteps.filter((entry): entry is string => typeof entry === "string")
        : currentFeedback.improvementSteps,
    weakTopics:
      Array.isArray(parsed.weakTopics) && parsed.weakTopics.length > 0
        ? parsed.weakTopics.filter((entry): entry is string => typeof entry === "string")
        : currentFeedback.weakTopics,
    insufficientSource:
      typeof parsed.insufficientSource === "boolean"
        ? parsed.insufficientSource
        : currentFeedback.insufficientSource,
  };
}

async function refineFeedback(
  currentFeedback: AnswerFeedback,
  answer: SubmissionAnswer | undefined,
): Promise<AnswerFeedback> {
  if (!answer?.textAnswer) {
    return currentFeedback;
  }

  try {
    if (process.env.OPENAI_API_KEY) {
      return await refineFeedbackWithOpenAI(currentFeedback, answer);
    }

    return await refineFeedbackWithOllama(currentFeedback, answer);
  } catch {
    return currentFeedback;
  }
}

export async function runEvaluation(
  answers: SubmissionAnswer[],
  materialChunks: LiveMaterialChunk[],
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
        ? evaluateMultipleChoice(question, answer, materialChunks)
        : evaluateFreeText(question, answer, materialChunks);
    })
    .filter((entry): entry is AnswerFeedback => Boolean(entry));

  const refinedFeedback = await Promise.all(
    feedback.map((entry) =>
      refineFeedback(
        entry,
        answers.find((answer) => answer.questionId === entry.questionId),
      ),
    ),
  );

  const overallScore = refinedFeedback.reduce((sum, entry) => sum + entry.score, 0);
  const maxScore = refinedFeedback.reduce((sum, entry) => sum + entry.maxScore, 0);
  const weakTopicIds = [...new Set(refinedFeedback.flatMap((entry) => entry.weakTopics))];

  return {
    attemptId: `attempt-${Date.now()}`,
    overallScore,
    maxScore,
    strengths: refinedFeedback
      .filter((entry) => entry.isCorrect)
      .map((entry) => getTopicById(findQuestionById(questionPool, entry.questionId)?.topicId ?? "")?.title ?? "Core skill"),
    focusAreas: weakTopicIds.map((topicId) => getTopicById(topicId)?.title ?? topicId),
    answerFeedback: refinedFeedback,
  };
}

export type { LiveMaterialChunk };
