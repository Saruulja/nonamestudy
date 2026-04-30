import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    practiceSetId: string;
    questionId: string;
  }>;
}

function normalizeRubric(rubricText: string | undefined) {
  return (rubricText ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { practiceSetId, questionId } = await context.params;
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

    const { data: question, error: questionLookupError } = await supabase
      .from("questions")
      .select("id, practice_set_id")
      .eq("id", questionId)
      .maybeSingle();

    if (questionLookupError) {
      throw questionLookupError;
    }

    if (!question || question.practice_set_id !== practiceSetId) {
      return NextResponse.json({ error: "That question is not in this test anymore." }, { status: 404 });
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

    const rubric = questionType === "free_text" ? normalizeRubric(body.rubricText) : [];

    const { error: updateQuestionError } = await supabase
      .from("questions")
      .update({
        topic_id: topicId,
        question_type: questionType,
        prompt,
        difficulty,
        rubric: questionType === "free_text" ? rubric : null,
        correct_answer_text: questionType === "free_text" ? body.modelAnswer?.trim() ?? "" : null,
        correct_option_id: null,
      })
      .eq("id", questionId);

    if (updateQuestionError) {
      throw updateQuestionError;
    }

    const { error: deleteOptionsError } = await supabase
      .from("question_options")
      .delete()
      .eq("question_id", questionId);

    if (deleteOptionsError) {
      throw deleteOptionsError;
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
            question_id: questionId,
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
        const { error: setCorrectOptionError } = await supabase
          .from("questions")
          .update({ correct_option_id: correctOptionId })
          .eq("id", questionId);

        if (setCorrectOptionError) {
          throw setCorrectOptionError;
        }
      }
    }

    return NextResponse.json({ saved: true });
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
        error: error instanceof Error ? error.message : "Could not save the question.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase } = await requireGroupViewer(request, "admin");
    const { practiceSetId, questionId } = await context.params;

    const { data: question, error: lookupError } = await supabase
      .from("questions")
      .select("id, prompt, practice_set_id")
      .eq("id", questionId)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (!question || question.practice_set_id !== practiceSetId) {
      return NextResponse.json({ error: "That question is not in this test anymore." }, { status: 404 });
    }

    const { error: deleteError } = await supabase
      .from("questions")
      .delete()
      .eq("id", questionId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({
      deleted: true,
      question: {
        id: question.id,
        prompt: question.prompt,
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
        error: error instanceof Error ? error.message : "Could not delete the question.",
      },
      { status: 500 },
    );
  }
}
