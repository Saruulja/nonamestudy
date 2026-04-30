import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

interface MaterialFileRow {
  id: string;
  group_id: string;
  topic_id: string | null;
  title: string;
  format: "pdf" | "docx" | "image" | "text";
  ingestion_status: "processing" | "ready" | "failed";
  storage_path: string;
}

function guessContentType(title: string, format: MaterialFileRow["format"]) {
  const lowerTitle = title.toLowerCase();

  if (format === "text" || lowerTitle.endsWith(".txt")) {
    return "text/plain; charset=utf-8";
  }

  if (format === "pdf" || lowerTitle.endsWith(".pdf")) {
    return "application/pdf";
  }

  if (format === "docx" || lowerTitle.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  if (lowerTitle.endsWith(".png")) {
    return "image/png";
  }

  if (lowerTitle.endsWith(".jpg") || lowerTitle.endsWith(".jpeg")) {
    return "image/jpeg";
  }

  if (lowerTitle.endsWith(".webp")) {
    return "image/webp";
  }

  return "application/octet-stream";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request);
    const { materialId } = await context.params;

    const { data: material, error: materialError } = await supabase
      .from("materials")
      .select("id, group_id, topic_id, title, format, ingestion_status, storage_path")
      .eq("id", materialId)
      .eq("group_id", viewer.groupId)
      .maybeSingle();

    if (materialError) {
      throw materialError;
    }

    const row = material as MaterialFileRow | null;
    if (!row) {
      return NextResponse.json({ error: "Material not found." }, { status: 404 });
    }

    if (viewer.role !== "admin" && row.ingestion_status !== "ready") {
      return NextResponse.json(
        { error: "This material is not ready for students yet." },
        { status: 403 },
      );
    }

    const { data: fileBlob, error: downloadError } = await supabase.storage
      .from("study-materials")
      .download(row.storage_path);

    if (downloadError || !fileBlob) {
      return NextResponse.json(
        { error: downloadError?.message ?? "Could not open this file." },
        { status: 500 },
      );
    }

    const contentType = fileBlob.type || guessContentType(row.title, row.format);
    return new NextResponse(fileBlob.stream(), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(row.title)}"`,
        "Cache-Control": "private, max-age=60",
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
        error: error instanceof Error ? error.message : "Could not open this material.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { materialId } = await context.params;

    const { data: material, error: materialError } = await supabase
      .from("materials")
      .select("id, group_id, topic_id, title, format, ingestion_status, storage_path")
      .eq("id", materialId)
      .eq("group_id", viewer.groupId)
      .maybeSingle();

    if (materialError) {
      throw materialError;
    }

    const row = material as MaterialFileRow | null;
    if (!row) {
      return NextResponse.json({ error: "Material not found." }, { status: 404 });
    }

    const { error: chunkDeleteError } = await supabase
      .from("material_chunks")
      .delete()
      .eq("material_id", row.id);

    if (chunkDeleteError) {
      throw chunkDeleteError;
    }

    const { error: materialDeleteError } = await supabase
      .from("materials")
      .delete()
      .eq("id", row.id)
      .eq("group_id", viewer.groupId);

    if (materialDeleteError) {
      throw materialDeleteError;
    }

    const { error: storageDeleteError } = await supabase.storage
      .from("study-materials")
      .remove([row.storage_path]);

    if (storageDeleteError) {
      throw storageDeleteError;
    }

    return NextResponse.json({
      deleted: true,
      material: {
        id: row.id,
        title: row.title,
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
        error: error instanceof Error ? error.message : "Could not remove this material.",
      },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ materialId: string }> },
) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { materialId } = await context.params;
    const body = (await request.json()) as { topicId?: string; isPinned?: boolean };
    const topicId = body.topicId?.trim();

    const { data: material, error: materialError } = await supabase
      .from("materials")
      .select("id, group_id, topic_id, title, format, ingestion_status, storage_path")
      .eq("id", materialId)
      .eq("group_id", viewer.groupId)
      .maybeSingle();

    if (materialError) {
      throw materialError;
    }

    const row = material as MaterialFileRow | null;
    if (!row) {
      return NextResponse.json({ error: "Material not found." }, { status: 404 });
    }

    if (typeof body.isPinned === "boolean") {
      const { error: pinError } = await supabase.from("notification_events").insert({
        group_id: viewer.groupId,
        user_id: viewer.id,
        event_type: "streak_nudge",
        title: body.isPinned ? "Material pinned" : "Material unpinned",
        body: JSON.stringify({
          kind: "material_pin",
          materialId: row.id,
          isPinned: body.isPinned,
        }),
      });

      if (pinError) {
        throw pinError;
      }

      return NextResponse.json({
        updated: true,
        material: {
          id: row.id,
          title: row.title,
          isPinned: body.isPinned,
        },
      });
    }

    if (!topicId) {
      return NextResponse.json({ error: "Choose a category to save." }, { status: 400 });
    }

    const { data: topic, error: topicError } = await supabase
      .from("topics")
      .select("id, title")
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

    const { error: updateError } = await supabase
      .from("materials")
      .update({ topic_id: topicId })
      .eq("id", row.id)
      .eq("group_id", viewer.groupId);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      updated: true,
      material: {
        id: row.id,
        title: row.title,
        topicId,
        topicTitle: topic.title,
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
        error: error instanceof Error ? error.message : "Could not update this material.",
      },
      { status: 500 },
    );
  }
}
