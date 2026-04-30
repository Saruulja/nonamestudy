import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

function isMissingPracticeSetSettingsColumn(error: { message?: string } | null) {
  const message = error?.message ?? "";
  return (
    message.includes("question_limit") ||
    message.includes("attempt_limit") ||
    message.includes("test_mode")
  );
}

interface RouteContext {
  params: Promise<{
    practiceSetId: string;
  }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { practiceSetId } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      questionLimit?: number;
      attemptLimit?: number;
      testMode?: "test" | "free_answer" | "mock_test";
      startTest?: boolean;
    };

    const title = body.title?.trim() ?? "";
    const questionLimit = Math.max(0, Math.floor(body.questionLimit ?? 0));
    const attemptLimit = Math.max(0, Math.floor(body.attemptLimit ?? 0));
    const testMode = body.testMode ?? "test";

    if (!title) {
      return NextResponse.json({ error: "Enter a test name first." }, { status: 400 });
    }

    if (!["test", "free_answer", "mock_test"].includes(testMode)) {
      return NextResponse.json({ error: "Choose a valid test type." }, { status: 400 });
    }

    const { data: practiceSet, error: lookupError } = await supabase
      .from("practice_sets")
      .select("id, group_id, published_at")
      .eq("id", practiceSetId)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (!practiceSet || practiceSet.group_id !== viewer.groupId) {
      return NextResponse.json(
        { error: "That test is not in the current group anymore." },
        { status: 404 },
      );
    }

    let { data: updatedPracticeSet, error: updateError } = await supabase
      .from("practice_sets")
      .update({
        title,
        question_limit: questionLimit,
        attempt_limit: attemptLimit,
        test_mode: testMode,
        published_at:
          body.startTest && !practiceSet.published_at
            ? new Date().toISOString()
            : practiceSet.published_at,
      })
      .eq("id", practiceSetId)
      .select("id, title, question_limit, attempt_limit, test_mode, published_at")
      .single();

    if (updateError && isMissingPracticeSetSettingsColumn(updateError)) {
      const fallback = await supabase
        .from("practice_sets")
        .update({
          title,
          published_at:
            body.startTest && !practiceSet.published_at
              ? new Date().toISOString()
              : practiceSet.published_at,
        })
        .eq("id", practiceSetId)
        .select("id, title, published_at")
        .single();

      updatedPracticeSet = fallback.data
        ? {
            ...fallback.data,
            question_limit: 0,
            attempt_limit: 0,
            test_mode: "test",
          }
        : null;
      updateError = fallback.error;
    }

    if (updateError || !updatedPracticeSet) {
      throw updateError ?? new Error("Could not save this test.");
    }

    return NextResponse.json({
      saved: true,
      practiceSet: {
        id: updatedPracticeSet.id,
        title: updatedPracticeSet.title,
        questionLimit: updatedPracticeSet.question_limit,
        attemptLimit: updatedPracticeSet.attempt_limit,
        testMode: updatedPracticeSet.test_mode,
        publishedAt: updatedPracticeSet.published_at,
      },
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
        error: error instanceof Error ? error.message : "Could not save this test.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { practiceSetId } = await context.params;

    const { data: practiceSet, error: lookupError } = await supabase
      .from("practice_sets")
      .select("id, title, group_id")
      .eq("id", practiceSetId)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (!practiceSet || practiceSet.group_id !== viewer.groupId) {
      return NextResponse.json(
        { error: "That test is not in the current group anymore." },
        { status: 404 },
      );
    }

    const { error: deleteError } = await supabase
      .from("practice_sets")
      .delete()
      .eq("id", practiceSetId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({
      deleted: true,
      practiceSet: {
        id: practiceSet.id,
        title: practiceSet.title,
      },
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
        error: error instanceof Error ? error.message : "Could not delete this test.",
      },
      { status: 500 },
    );
  }
}
