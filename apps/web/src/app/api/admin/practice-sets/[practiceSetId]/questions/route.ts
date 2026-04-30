import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    practiceSetId: string;
  }>;
}

function normalizeRubric(rubricText: string | undefined) {
  return (rubricText ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { practiceSetId } = await context.params;
    const body = (await request.json()) as {
      topicId?: string;
      type?: "multiple_choice" | "free_text";
      difficulty?: "foundation" | "core" | "stretch";
      prompt?: string;
      options?: string[];
      correctOptionIndex?: number;
      rubricText?: string;
      modelAnswer?: string;
    };

    const prompt = body.prompt?.trim() ?? "";
    const questionType = body.type ?? "multiple_choice";
    const difficulty = body.difficulty ?? "core";
    const topicId = body.topicId?.trim() ?? "";

    if (!prompt) {
      return NextResponse.json({ error: "Write the question prompt first." }, { status: 400 });
    }

    if (!topicId) {
      return NextResponse.json({ error: "Choose a category for the question." }, { status: 400 });
    }

    const { data: practiceSet, error: practiceSetError } = await supabase
      .from("practice_sets")
      .select("id, group_id")
      .eq("id", practiceSetId)
      .maybeSingle();

    if (practiceSetError) {
      throw practiceSetError;
    }

    if (!practiceSet || practiceSet.group_id !== viewer.groupId) {
      return NextResponse.json({ error: "That test is not in this group." }, { status: 404 });
    }

    const { data: topic, error: topicError } = await supabase
      .from("topics")
      .select("id")
      .eq("id", topicId)
      .eq("group_id", viewer.groupId)
      .maybeSingle();

    if (topicError) {
      throw topicError;
    }

    if (!topic) {
      return NextResponse.json(
        { error: "That category does not belong to this study group." },
        { status: 400 },
      );
    }

    const { data: sortRow } = await supabase
      .from("questions")
      .select("sort_order")
      .eq("practice_set_id", practiceSetId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextSortOrder = (sortRow?.sort_order ?? -1) + 1;
    const rubric = questionType === "free_text" ? normalizeRubric(body.rubricText) : [];

    const { data: insertedQuestion, error: questionError } = await supabase
      .from("questions")
      .insert({
        practice_set_id: practiceSetId,
        topic_id: topicId,
        question_type: questionType,
        prompt,
        difficulty,
        rubric: questionType === "free_text" ? rubric : null,
        correct_answer_text: questionType === "free_text" ? body.modelAnswer?.trim() ?? "" : null,
        correct_option_id: null,
        sort_order: nextSortOrder,
      })
      .select("id")
      .single();

    if (questionError || !insertedQuestion) {
      throw questionError ?? new Error("Could not create the question.");
    }

    if (questionType === "multiple_choice") {
      const normalizedOptions = (body.options ?? []).map((option) => option.trim()).filter(Boolean);
      if (normalizedOptions.length < 2) {
        return NextResponse.json(
          { error: "Multiple-choice questions need at least 2 answers." },
          { status: 400 },
        );
      }

      const { data: insertedOptions, error: optionsError } = await supabase
        .from("question_options")
        .insert(
          normalizedOptions.map((option, index) => ({
            question_id: insertedQuestion.id,
            label: String.fromCharCode(65 + index),
            value: option,
            sort_order: index,
          })),
        )
        .select("id, sort_order");

      if (optionsError || !insertedOptions) {
        throw optionsError ?? new Error("Could not save the answers.");
      }

      const correctOptionIndex = Math.max(
        0,
        Math.min(body.correctOptionIndex ?? 0, insertedOptions.length - 1),
      );
      const correctOptionId =
        insertedOptions.find((option) => option.sort_order === correctOptionIndex)?.id ??
        insertedOptions[0]?.id;

      if (correctOptionId) {
        const { error: updateQuestionError } = await supabase
          .from("questions")
          .update({ correct_option_id: correctOptionId })
          .eq("id", insertedQuestion.id);

        if (updateQuestionError) {
          throw updateQuestionError;
        }
      }
    }

    return NextResponse.json({
      created: true,
      question: {
        id: insertedQuestion.id,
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
        error: error instanceof Error ? error.message : "Could not create the question.",
      },
      { status: 500 },
    );
  }
}
