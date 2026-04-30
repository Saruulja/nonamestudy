import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    topicId: string;
  }>;
}

async function resolveFallbackTopicId(
  supabase: Awaited<ReturnType<typeof requireGroupViewer>>["supabase"],
  groupId: string,
  viewerId: string,
  topicIdToDelete: string,
) {
  const { data: fallbackTopics, error: fallbackLookupError } = await supabase
    .from("topics")
    .select("id")
    .eq("group_id", groupId)
    .neq("id", topicIdToDelete)
    .order("created_at", { ascending: true })
    .limit(1);

  if (fallbackLookupError) {
    throw fallbackLookupError;
  }

  const existingFallbackId = fallbackTopics?.[0]?.id;
  if (existingFallbackId) {
    return existingFallbackId;
  }

  const { data: insertedRows, error: insertError } = await supabase
    .from("topics")
    .insert({
      group_id: groupId,
      title: "Uncategorized",
      description: "Materials and questions moved here after their category was removed.",
      color: "#8b949e",
      created_by: viewerId,
    })
    .select("id")
    .limit(1);

  if (insertError) {
    throw insertError;
  }

  const insertedTopicId = insertedRows?.[0]?.id;
  if (!insertedTopicId) {
    throw new Error("Fallback category was not created.");
  }

  return insertedTopicId;
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { topicId } = await context.params;
    const normalizedTopicId = topicId.trim();

    if (!normalizedTopicId) {
      return NextResponse.json({ error: "Choose a category to remove." }, { status: 400 });
    }

    const { data: topic, error: topicError } = await supabase
      .from("topics")
      .select("id, title")
      .eq("id", normalizedTopicId)
      .eq("group_id", viewer.groupId)
      .maybeSingle();

    if (topicError) {
      throw topicError;
    }

    if (!topic) {
      return NextResponse.json({ error: "Category not found." }, { status: 404 });
    }

    const fallbackTopicId = await resolveFallbackTopicId(
      supabase,
      viewer.groupId,
      viewer.id,
      normalizedTopicId,
    );

    const { data: practiceSets, error: practiceSetError } = await supabase
      .from("practice_sets")
      .select("id")
      .eq("group_id", viewer.groupId);

    if (practiceSetError) {
      throw practiceSetError;
    }

    const practiceSetIds = (practiceSets ?? []).map((practiceSet) => practiceSet.id);
    const [materialUpdate, chunkUpdate, masteryDelete] = await Promise.all([
      supabase
        .from("materials")
        .update({ topic_id: fallbackTopicId })
        .eq("group_id", viewer.groupId)
        .eq("topic_id", normalizedTopicId),
      supabase
        .from("material_chunks")
        .update({ topic_id: fallbackTopicId })
        .eq("group_id", viewer.groupId)
        .eq("topic_id", normalizedTopicId),
      supabase
        .from("topic_mastery_snapshots")
        .delete()
        .eq("group_id", viewer.groupId)
        .eq("topic_id", normalizedTopicId),
    ]);

    const reassignmentError = materialUpdate.error ?? chunkUpdate.error ?? masteryDelete.error;
    if (reassignmentError) {
      throw reassignmentError;
    }

    if (practiceSetIds.length > 0) {
      const { error: questionUpdateError } = await supabase
        .from("questions")
        .update({ topic_id: fallbackTopicId })
        .eq("topic_id", normalizedTopicId)
        .in("practice_set_id", practiceSetIds);

      if (questionUpdateError) {
        throw questionUpdateError;
      }
    }

    const { error: deleteError } = await supabase
      .from("topics")
      .delete()
      .eq("id", normalizedTopicId)
      .eq("group_id", viewer.groupId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({
      deleted: true,
      fallbackTopicId,
      topic: {
        id: topic.id,
        title: topic.title,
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
        error: error instanceof Error ? error.message : "Could not remove the category.",
      },
      { status: 500 },
    );
  }
}
