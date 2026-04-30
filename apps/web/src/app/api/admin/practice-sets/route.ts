import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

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
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const body = (await request.json()) as {
      title?: string;
      description?: string;
      questionLimit?: number;
      attemptLimit?: number;
      testMode?: "test" | "free_answer" | "mock_test";
    };

    const title = body.title?.trim() ?? "";
    const description = body.description?.trim() ?? "";
    const questionLimit = Math.max(0, Math.floor(body.questionLimit ?? 0));
    const attemptLimit = Math.max(0, Math.floor(body.attemptLimit ?? 0));
    const testMode = body.testMode ?? "test";

    if (!["test", "free_answer", "mock_test"].includes(testMode)) {
      return NextResponse.json({ error: "Choose a valid test type." }, { status: 400 });
    }

    if (!title) {
      return NextResponse.json({ error: "Enter a test name first." }, { status: 400 });
    }

    let { data: practiceSet, error } = await supabase
      .from("practice_sets")
      .insert({
        group_id: viewer.groupId,
        title,
        description,
        question_limit: questionLimit,
        attempt_limit: attemptLimit,
        test_mode: testMode,
        published_at: null,
        created_by: viewer.id,
      })
      .select("id, title, question_limit, attempt_limit, test_mode")
      .single();

    if (error && isMissingPracticeSetSettingsColumn(error)) {
      const fallback = await supabase
        .from("practice_sets")
        .insert({
          group_id: viewer.groupId,
          title,
          description,
          published_at: null,
          created_by: viewer.id,
        })
        .select("id, title")
        .single();

      practiceSet = fallback.data
        ? {
            ...fallback.data,
            question_limit: 0,
            attempt_limit: 0,
            test_mode: "test",
          }
        : null;
      error = fallback.error;
    }

    if (error || !practiceSet) {
      throw error ?? new Error("Could not create the test.");
    }

    return NextResponse.json({
      created: true,
      practiceSet: {
        id: practiceSet.id,
        title: practiceSet.title,
        questionLimit: practiceSet.question_limit,
        attemptLimit: practiceSet.attempt_limit,
        testMode: practiceSet.test_mode,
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
        error: error instanceof Error ? error.message : "Could not create the test.",
      },
      { status: 500 },
    );
  }
}
