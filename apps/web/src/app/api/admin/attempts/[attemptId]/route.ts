import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    attemptId: string;
  }>;
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { attemptId } = await context.params;

    const { data: attempt, error: attemptError } = await supabase
      .from("attempts")
      .select("id, group_id")
      .eq("id", attemptId)
      .maybeSingle();

    if (attemptError) {
      throw attemptError;
    }

    if (!attempt || attempt.group_id !== viewer.groupId) {
      return NextResponse.json({ error: "That saved test result is not in this group." }, { status: 404 });
    }

    const { data: questionAttempts, error: questionAttemptLookupError } = await supabase
      .from("question_attempts")
      .select("id")
      .eq("attempt_id", attemptId);

    if (questionAttemptLookupError) {
      throw questionAttemptLookupError;
    }

    const questionAttemptIds = (questionAttempts ?? []).map((entry) => entry.id);

    if (questionAttemptIds.length > 0) {
      const { error: feedbackDeleteError } = await supabase
        .from("ai_feedback")
        .delete()
        .in("question_attempt_id", questionAttemptIds);

      if (feedbackDeleteError) {
        throw feedbackDeleteError;
      }

      const { error: questionAttemptDeleteError } = await supabase
        .from("question_attempts")
        .delete()
        .eq("attempt_id", attemptId);

      if (questionAttemptDeleteError) {
        throw questionAttemptDeleteError;
      }
    }

    const { error: attemptDeleteError } = await supabase
      .from("attempts")
      .delete()
      .eq("id", attemptId);

    if (attemptDeleteError) {
      throw attemptDeleteError;
    }

    return NextResponse.json({ deleted: true });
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
        error: error instanceof Error ? error.message : "Could not delete this saved test result.",
      },
      { status: 500 },
    );
  }
}
