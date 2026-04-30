import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

export const dynamic = "force-dynamic";

interface HomeworkRequestBody {
  title?: string;
  dueDate?: string;
  topicId?: string;
  attachmentType?: "text" | "image";
  attachmentText?: string | null;
  attachmentDataUrl?: string | null;
  attachmentName?: string | null;
  attachmentContentType?: string | null;
}

function isHomeworkBody(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string };
    return parsed.kind === "homework";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const body = (await request.json()) as HomeworkRequestBody;
    const title = body.title?.trim() ?? "";
    const topicId = body.topicId?.trim() ?? "";
    const attachmentType = body.attachmentType === "image" ? "image" : "text";

    if (!title) {
      return NextResponse.json({ error: "Enter a homework title first." }, { status: 400 });
    }

    if (!topicId) {
      return NextResponse.json({ error: "Choose a category before turning in homework." }, { status: 400 });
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

    const payload = {
      kind: "homework",
      title,
      dueDate: body.dueDate ?? "",
      topicId,
      attachmentType,
      attachmentText: attachmentType === "text" ? body.attachmentText ?? "" : null,
      attachmentDataUrl: attachmentType === "image" ? body.attachmentDataUrl ?? null : null,
      attachmentName: body.attachmentName ?? null,
      attachmentContentType: body.attachmentContentType ?? null,
      isPinned: false,
    };

    const { data: inserted, error: insertError } = await supabase
      .from("notification_events")
      .insert({
        group_id: viewer.groupId,
        user_id: null,
        event_type: "streak_nudge",
        title: `Homework: ${title}`,
        body: JSON.stringify(payload),
      })
      .select("id, title, body, created_at")
      .maybeSingle();

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({
      homework: inserted,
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
        error: error instanceof Error ? error.message : "Could not turn in homework.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");

    const { data: events, error: lookupError } = await supabase
      .from("notification_events")
      .select("id, body")
      .eq("group_id", viewer.groupId);

    if (lookupError) {
      throw lookupError;
    }

    const homeworkIds = (events ?? [])
      .filter((event) => typeof event.body === "string" && isHomeworkBody(event.body))
      .map((event) => event.id);

    if (homeworkIds.length === 0) {
      return NextResponse.json({ deletedCount: 0 });
    }

    const { error: deleteError } = await supabase
      .from("notification_events")
      .delete()
      .in("id", homeworkIds);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ deletedCount: homeworkIds.length });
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
        error: error instanceof Error ? error.message : "Could not delete live homeworks.",
      },
      { status: 500 },
    );
  }
}
