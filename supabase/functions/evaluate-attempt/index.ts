import { createClient } from "jsr:@supabase/supabase-js@2";

interface QuestionAttemptRecord {
  id: string;
  text_answer: string | null;
  selected_option_id: string | null;
  question: {
    id: string;
    prompt: string;
    question_type: "multiple_choice" | "free_text";
    topic_id: string;
    rubric: string[] | null;
    correct_answer_text: string | null;
  };
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function tokenize(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function overlapScore(source: string[], target: string[]) {
  const sourceSet = new Set(source);
  return target.reduce((sum, token) => sum + (sourceSet.has(token) ? 1 : 0), 0);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { attemptId } = await request.json();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: attempt, error: attemptError } = await supabase
      .from("attempts")
      .select("id, group_id")
      .eq("id", attemptId)
      .single();

    if (attemptError || !attempt) {
      return new Response(JSON.stringify({ error: "Attempt not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: questionAttempts, error: questionAttemptError } = await supabase
      .from("question_attempts")
      .select(
        `
        id,
        text_answer,
        selected_option_id,
        question:questions (
          id,
          prompt,
          question_type,
          topic_id,
          rubric,
          correct_answer_text
        )
      `,
      )
      .eq("attempt_id", attemptId);

    if (questionAttemptError || !questionAttempts) {
      throw questionAttemptError ?? new Error("Question attempts not found");
    }

    const topicIds = [
      ...new Set(
        (questionAttempts as QuestionAttemptRecord[]).map((entry) => entry.question.topic_id).filter(Boolean),
      ),
    ];

    const { data: chunks, error: chunkError } = await supabase
      .from("material_chunks")
      .select("material_id, topic_id, chunk_text, section_label, page_number")
      .eq("group_id", attempt.group_id)
      .in("topic_id", topicIds);

    if (chunkError) {
      throw chunkError;
    }

    const feedbackRows = (questionAttempts as QuestionAttemptRecord[]).map((entry) => {
      const relevantChunks = (chunks ?? [])
        .filter((chunk) => chunk.topic_id === entry.question.topic_id)
        .sort((left, right) => {
          const leftScore = overlapScore(
            tokenize(left.chunk_text),
            tokenize(entry.text_answer ?? entry.selected_option_id ?? ""),
          );
          const rightScore = overlapScore(
            tokenize(right.chunk_text),
            tokenize(entry.text_answer ?? entry.selected_option_id ?? ""),
          );
          return rightScore - leftScore;
        })
        .slice(0, 2);

      const citations = relevantChunks.map((chunk) => ({
        materialId: chunk.material_id,
        section: chunk.section_label,
        page: chunk.page_number,
        excerpt: chunk.chunk_text,
      }));

      if (entry.question.question_type === "multiple_choice") {
        return {
          attempt_id: attemptId,
          question_attempt_id: entry.id,
          summary: entry.selected_option_id
            ? "Multiple-choice response recorded."
            : "No answer selected.",
          explanation: "Deterministic option grading should be applied before this worker stores explanation text.",
          improvement_steps: ["Review the cited excerpt before retrying the question."],
          weak_topics: [],
          citations,
          insufficient_source: citations.length === 0,
        };
      }

      const rubric = entry.question.rubric ?? [];
      const answerTokens = tokenize(entry.text_answer ?? "");
      const rubricHits = rubric.filter((point) => overlapScore(answerTokens, tokenize(point)) > 0);
      const missedRubric = rubric.filter((point) => !rubricHits.includes(point));

      return {
        attempt_id: attemptId,
        question_attempt_id: entry.id,
        summary:
          rubricHits.length === rubric.length
            ? "Answer covers the expected ideas from the uploaded materials."
            : `Missing ${missedRubric.length} expected rubric point(s).`,
        explanation:
          missedRubric.length === 0
            ? "The answer aligns with the study materials."
            : `Add these ideas next time: ${missedRubric.join("; ")}`,
        improvement_steps:
          missedRubric.length === 0
            ? ["Try making the explanation shorter while preserving the same reasoning."]
            : missedRubric.map((point) => `Add this idea explicitly: ${point}`),
        weak_topics: missedRubric.length > 0 ? [entry.question.topic_id] : [],
        citations,
        insufficient_source: citations.length === 0,
      };
    });

    const { error: insertError } = await supabase.from("ai_feedback").insert(feedbackRows);
    if (insertError) {
      throw insertError;
    }

    return new Response(JSON.stringify({ ok: true, feedbackCount: feedbackRows.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
