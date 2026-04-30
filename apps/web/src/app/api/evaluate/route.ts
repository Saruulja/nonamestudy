import { type MaterialFormat, type PracticeQuestion, type SubmissionAnswer } from "@nonamestudy/core";
import { NextResponse } from "next/server";

import { runEvaluation, type LiveMaterialChunk } from "../../../lib/ai-evaluator";
import { ensureLiveStudyContent } from "../../../lib/live-group";
import { chunkMaterialText, extractTextFromMaterial } from "../../../lib/material-ingestion";
import { RequestAuthError, requireGroupViewer } from "../../../lib/request-auth";

interface MaterialSourceRow {
  id: string;
  group_id: string;
  topic_id: string | null;
  title: string;
  format: MaterialFormat;
  storage_path: string;
  ingestion_status: "processing" | "ready" | "failed";
}

interface QuestionRow {
  id: string;
  topic_id: string;
  question_type: "multiple_choice" | "free_text";
  prompt: string;
  difficulty: "foundation" | "core" | "stretch";
  rubric: string[] | null;
  correct_answer_text: string | null;
  correct_option_id: string | null;
  sort_order: number;
}

interface QuestionOptionRow {
  id: string;
  question_id: string;
  label: string;
  value: string;
  sort_order: number;
}

interface TopicRow {
  id: string;
}

function toPracticeQuestion(
  question: QuestionRow,
  optionRows: QuestionOptionRow[],
): PracticeQuestion {
  if (question.question_type === "multiple_choice") {
    return {
      id: question.id,
      type: "multiple_choice",
      topicId: question.topic_id,
      prompt: question.prompt,
      difficulty: question.difficulty,
      explanation:
        "This answer is checked against the uploaded study material and the saved correct option.",
      correctOptionId: question.correct_option_id ?? "",
      options: optionRows
        .filter((option) => option.question_id === question.id)
        .sort((left, right) => left.sort_order - right.sort_order)
        .map((option) => ({
          id: option.id,
          label: option.label,
          value: option.value,
        })),
    };
  }

  return {
    id: question.id,
    type: "free_text",
    topicId: question.topic_id,
    prompt: question.prompt,
    difficulty: question.difficulty,
    rubric: question.rubric ?? [],
    modelAnswer: question.correct_answer_text ?? "",
  };
}

function getQuestionIdsForPracticeSet(
  testMode: "test" | "free_answer" | "mock_test",
  questionLimit: number,
  questionPool: PracticeQuestion[],
) {
  const typedQuestions =
    testMode === "free_answer"
      ? questionPool.filter((question) => question.type === "free_text")
      : questionPool;

  if (questionLimit <= 0) {
    return typedQuestions.map((question) => question.id);
  }

  return typedQuestions.slice(0, questionLimit).map((question) => question.id);
}

function getEvaluationProvider() {
  if (process.env.OPENAI_API_KEY) {
    return "openai+fallback";
  }

  if ((process.env.OLLAMA_MODEL?.trim() || "llama3.2:3b").length > 0) {
    return "ollama+fallback";
  }

  return "fallback";
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request);
    const body = (await request.json()) as {
      practiceSetId?: string;
      answers?: SubmissionAnswer[];
      studentId?: string;
    };

    const group = await ensureLiveStudyContent(supabase, viewer.groupId);
    const { data: topicRowsData, error: topicRowsError } = await supabase
      .from("topics")
      .select("id")
      .eq("group_id", group.id);

    if (topicRowsError) {
      throw topicRowsError;
    }

    const topicRows = (topicRowsData ?? []) as TopicRow[];
    const practiceSetId = body.practiceSetId?.trim();
    const practiceSetQuery = supabase
      .from("practice_sets")
      .select("*")
      .eq("group_id", group.id)
      .order("created_at", { ascending: true })
      .limit(1);
    const { data: practiceSetRow, error: practiceSetError } = practiceSetId
      ? await practiceSetQuery.eq("id", practiceSetId).maybeSingle()
      : await practiceSetQuery.maybeSingle();

    if (practiceSetError) {
      throw practiceSetError;
    }

    if (!practiceSetRow) {
      return NextResponse.json(
        {
          error: "Choose a practice test before submitting answers.",
        },
        { status: 400 },
      );
    }

    const savedStudentId =
      viewer.role === "student" ? viewer.id : body.studentId?.trim() || viewer.id;

    const attemptLimit = practiceSetRow.attempt_limit ?? 0;
    const questionLimit = practiceSetRow.question_limit ?? 0;
    const testMode = practiceSetRow.test_mode ?? "test";

    if (attemptLimit > 0) {
      const { count: existingAttemptCount, error: attemptCountError } = await supabase
        .from("attempts")
        .select("id", { count: "exact", head: true })
        .eq("group_id", group.id)
        .eq("practice_set_id", practiceSetRow.id)
        .eq("student_id", savedStudentId);

      if (attemptCountError) {
        throw attemptCountError;
      }

      if ((existingAttemptCount ?? 0) >= attemptLimit) {
        return NextResponse.json(
          {
            error: `This test allows ${attemptLimit} attempt${attemptLimit === 1 ? "" : "s"} per student.`,
          },
          { status: 400 },
        );
      }
    }

    const { data: readyMaterials, error: materialsError } = await supabase
      .from("materials")
      .select("id, group_id, topic_id, title, format, storage_path, ingestion_status")
      .eq("group_id", group.id)
      .eq("ingestion_status", "ready");

    if (materialsError) {
      throw materialsError;
    }

    const liveChunks: LiveMaterialChunk[] = [];

    const { data: questionRowsData, error: questionRowsError } = await supabase
      .from("questions")
      .select("id, topic_id, question_type, prompt, difficulty, rubric, correct_answer_text, correct_option_id, sort_order")
      .eq("practice_set_id", practiceSetRow.id)
      .order("sort_order", { ascending: true });

    if (questionRowsError) {
      throw questionRowsError;
    }

    const questionRows = (questionRowsData ?? []) as QuestionRow[];
    const questionIdList = questionRows.map((question) => question.id);
    const optionRows =
      questionIdList.length === 0
        ? []
        : (((
            await supabase
              .from("question_options")
              .select("id, question_id, label, value, sort_order")
              .in("question_id", questionIdList)
              .order("sort_order", { ascending: true })
          ).data ?? []) as QuestionOptionRow[]);

    const practiceQuestionPool = questionRows.map((question) => toPracticeQuestion(question, optionRows));
    const questionById = new Map(practiceQuestionPool.map((question) => [question.id, question]));

    for (const material of (readyMaterials ?? []) as MaterialSourceRow[]) {
      try {
        const { data: fileBlob, error: downloadError } = await supabase.storage
          .from("study-materials")
          .download(material.storage_path);

        if (downloadError) {
          throw downloadError;
        }

        const arrayBuffer = await fileBlob.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const extracted = await extractTextFromMaterial(buffer, material.format, material.title);
        const chunks = chunkMaterialText(extracted.text, extracted.pageCount);

        liveChunks.push(
          ...chunks.map((chunk, index) => ({
            id: `${material.id}-live-${index + 1}`,
            materialId: material.id,
            materialTitle: material.title,
            topicId: material.topic_id ?? "",
            page: chunk.page_number,
            section: chunk.section_label,
            excerpt: chunk.chunk_text,
          })),
        );
      } catch {
        // Skip unreadable materials during evaluation instead of failing the whole submission.
      }
    }

    const allowedQuestionIds = getQuestionIdsForPracticeSet(
      testMode,
      questionLimit,
      practiceQuestionPool,
    );
    const filteredAnswers = (body.answers ?? []).filter((answer) =>
      allowedQuestionIds.includes(answer.questionId),
    );

    const evaluation = await runEvaluation(filteredAnswers, liveChunks, allowedQuestionIds, practiceQuestionPool);

    const { data: insertedAttempt, error: attemptError } = await supabase
      .from("attempts")
      .insert({
        practice_set_id: practiceSetRow.id,
        group_id: group.id,
        student_id: savedStudentId,
        total_score: evaluation.overallScore,
        max_score: evaluation.maxScore,
        score_percent:
          evaluation.maxScore === 0
            ? 0
            : Number(((evaluation.overallScore / evaluation.maxScore) * 100).toFixed(2)),
      })
      .select("id")
      .single();

    if (attemptError || !insertedAttempt) {
      return NextResponse.json(
        {
          error: attemptError?.message ?? "Could not store the attempt.",
        },
        { status: 500 },
      );
    }

    const questionAttemptRows = evaluation.answerFeedback.map((feedback) => {
      const answer = body.answers?.find((entry) => entry.questionId === feedback.questionId);
      return {
        attempt_id: insertedAttempt.id,
        question_id: feedback.questionId,
        selected_option_id: answer?.selectedOptionId ?? null,
        text_answer: answer?.textAnswer ?? null,
        auto_score: feedback.score,
        max_score: feedback.maxScore,
      };
    });

    const { data: insertedQuestionAttempts, error: questionAttemptError } = await supabase
      .from("question_attempts")
      .insert(questionAttemptRows)
      .select("id, question_id");

    if (questionAttemptError) {
      return NextResponse.json(
        {
          error: questionAttemptError.message,
        },
        { status: 500 },
      );
    }

    const questionAttemptIdByQuestionId = new Map(
      (insertedQuestionAttempts ?? []).map((entry) => [entry.question_id, entry.id]),
    );

    const feedbackRows = evaluation.answerFeedback
      .map((feedback) => {
        const questionAttemptId = questionAttemptIdByQuestionId.get(feedback.questionId);
        if (!questionAttemptId) {
          return null;
        }

        return {
          attempt_id: insertedAttempt.id,
          question_attempt_id: questionAttemptId,
          summary: feedback.summary,
          explanation: feedback.explanation,
          improvement_steps: feedback.improvementSteps,
          weak_topics: feedback.weakTopics,
          citations: feedback.citations,
          insufficient_source: feedback.insufficientSource ?? false,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

    if (feedbackRows.length > 0) {
      const { error: feedbackError } = await supabase.from("ai_feedback").insert(feedbackRows);
      if (feedbackError) {
        return NextResponse.json(
          {
            error: feedbackError.message,
          },
          { status: 500 },
        );
      }
    }

    const masteryRows = topicRows
      .map((topic) => {
        const relevantFeedback = evaluation.answerFeedback.filter(
          (feedback) => questionById.get(feedback.questionId)?.topicId === topic.id,
        );

        if (relevantFeedback.length === 0) {
          return null;
        }

        const earned = relevantFeedback.reduce((sum, feedback) => sum + feedback.score, 0);
        const possible = relevantFeedback.reduce((sum, feedback) => sum + feedback.maxScore, 0);
        return {
          group_id: group.id,
          student_id: savedStudentId,
          topic_id: topic.id,
          mastery_score: possible === 0 ? 0 : Number(((earned / possible) * 100).toFixed(2)),
          weak_signal_count: relevantFeedback.filter((feedback) => !feedback.isCorrect).length,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

    if (masteryRows.length > 0) {
      await supabase.from("topic_mastery_snapshots").insert(masteryRows);
    }

    await supabase.from("notification_events").insert({
      group_id: group.id,
      user_id: savedStudentId,
      event_type: "result_ready",
      title: "AI feedback is ready",
      body: `${practiceSetRow.title} has a new evaluation saved.`,
    });

    return NextResponse.json({
      evaluation,
      provider: getEvaluationProvider(),
      groundedChunkCount: liveChunks.length,
      savedAttemptId: insertedAttempt.id,
    });
  } catch (error) {
    if (error instanceof RequestAuthError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Evaluation failed.",
      },
      { status: 500 },
    );
  }
}
