import { NextResponse } from "next/server";

import type { SubmissionAnswer } from "@nonamestudy/core";

import { ensureLiveStudyContent } from "../../../lib/live-group";
import { RequestAuthError, requireGroupViewer } from "../../../lib/request-auth";

function isMissingPracticeSetSettingsColumn(error: { message?: string } | null) {
  const message = error?.message ?? "";
  return (
    message.includes("question_limit") ||
    message.includes("attempt_limit") ||
    message.includes("test_mode")
  );
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request);
    const body = (await request.json()) as {
      practiceSetId?: string;
      answers?: SubmissionAnswer[];
    };

    const group = await ensureLiveStudyContent(supabase, viewer.groupId);
    const practiceSetId = body.practiceSetId?.trim();

    if (!practiceSetId) {
      return NextResponse.json({ error: "Choose a test first." }, { status: 400 });
    }

    let { data: practiceSet, error: practiceSetError } = await supabase
      .from("practice_sets")
      .select("id, title, question_limit, attempt_limit, test_mode, published_at")
      .eq("id", practiceSetId)
      .eq("group_id", group.id)
      .maybeSingle();

    if (practiceSetError && isMissingPracticeSetSettingsColumn(practiceSetError)) {
      const fallback = await supabase
        .from("practice_sets")
        .select("id, title, published_at")
        .eq("id", practiceSetId)
        .eq("group_id", group.id)
        .maybeSingle();

      practiceSet = fallback.data
        ? {
            ...fallback.data,
            question_limit: 0,
            attempt_limit: 0,
            test_mode: "test",
          }
        : null;
      practiceSetError = fallback.error;
    }

    if (practiceSetError) {
      throw practiceSetError;
    }

    if (!practiceSet || !practiceSet.published_at) {
      return NextResponse.json(
        { error: "That test is not live for students yet." },
        { status: 404 },
      );
    }

    const { count: existingAttemptCount, error: attemptCountError } = await supabase
      .from("attempts")
      .select("id", { count: "exact", head: true })
      .eq("group_id", group.id)
      .eq("practice_set_id", practiceSet.id)
      .eq("student_id", viewer.id);

    if (attemptCountError) {
      throw attemptCountError;
    }

    if ((existingAttemptCount ?? 0) >= 1) {
      return NextResponse.json(
        {
          error: "You have already submitted this test. Each student can participate one time only.",
        },
        { status: 400 },
      );
    }

    const { data: insertedAttempt, error: attemptError } = await supabase
      .from("attempts")
      .insert({
        practice_set_id: practiceSet.id,
        group_id: group.id,
        student_id: viewer.id,
      })
      .select("id")
      .single();

    if (attemptError || !insertedAttempt) {
      throw attemptError ?? new Error("Could not submit this test.");
    }

    const answerRows = (body.answers ?? []).map((answer) => ({
      attempt_id: insertedAttempt.id,
      question_id: answer.questionId,
      selected_option_id: answer.selectedOptionId ?? null,
      text_answer: answer.textAnswer ?? null,
    }));

    if (answerRows.length > 0) {
      const { error: questionAttemptError } = await supabase
        .from("question_attempts")
        .insert(answerRows);

      if (questionAttemptError) {
        throw questionAttemptError;
      }
    }

    const { error: notificationError } = await supabase.from("notification_events").insert({
      group_id: group.id,
      user_id: viewer.id,
      event_type: "practice_set",
      title: "Test submitted",
      body: `${practiceSet.title} was submitted and is waiting for grading rules.`,
    });

    if (notificationError) {
      console.warn("submit-test notification insert failed", notificationError);
    }

    return NextResponse.json({
      submitted: true,
      attemptId: insertedAttempt.id,
      message: `${practiceSet.title} was submitted.`,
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
        error: error instanceof Error ? error.message : "Could not submit this test.",
      },
      { status: 500 },
    );
  }
}
