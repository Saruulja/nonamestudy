import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

const topicColors = ["#5b7cfa", "#0f9d8f", "#d97706", "#dc2626", "#7c3aed", "#0891b2"];

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const body = (await request.json()) as { title?: string; description?: string };
    const title = body.title?.trim().replace(/\s+/g, " ") ?? "";
    const description = body.description?.trim().replace(/\s+/g, " ") ?? "";

    if (!title) {
      return NextResponse.json({ error: "Enter a category name first." }, { status: 400 });
    }

    if (title.length > 80) {
      return NextResponse.json(
        { error: "Keep category names under 80 characters." },
        { status: 400 },
      );
    }

    const { data: existingTopics, error: existingError } = await supabase
      .from("topics")
      .select("id, title, description, color")
      .eq("group_id", viewer.groupId);

    if (existingError) {
      throw existingError;
    }

    const existingTopic = (existingTopics ?? []).find(
      (topic) => topic.title.trim().toLowerCase() === title.toLowerCase(),
    );

    if (existingTopic) {
      return NextResponse.json({
        created: false,
        topic: {
          id: existingTopic.id,
          title: existingTopic.title,
          description: existingTopic.description ?? "",
          color: existingTopic.color ?? "#5b7cfa",
        },
      });
    }

    const color = topicColors[title.length % topicColors.length];
    const { data: insertedTopic, error: insertError } = await supabase
      .from("topics")
      .insert({
        group_id: viewer.groupId,
        title,
        description,
        color,
        created_by: viewer.id,
      })
      .select("id, title, description, color")
      .single();

    if (insertError || !insertedTopic) {
      throw insertError ?? new Error("Could not create the category.");
    }

    return NextResponse.json({
      created: true,
      topic: {
        id: insertedTopic.id,
        title: insertedTopic.title,
        description: insertedTopic.description ?? "",
        color: insertedTopic.color ?? color,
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
        error: error instanceof Error ? error.message : "Could not create the category.",
      },
      { status: 500 },
    );
  }
}
