import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

interface AnnouncementBody {
  topic?: string;
  text?: string;
}

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const body = (await request.json()) as AnnouncementBody;
    const topic = body.topic?.trim() ?? "";
    const text = body.text?.trim() ?? "";

    if (!topic) {
      return NextResponse.json({ error: "Enter the notification topic first." }, { status: 400 });
    }

    if (!text) {
      return NextResponse.json({ error: "The notification text cannot be empty." }, { status: 400 });
    }

    const { data: inserted, error } = await supabase
      .from("notification_events")
      .insert({
        group_id: viewer.groupId,
        user_id: null,
        event_type: "streak_nudge",
        title: "Global announcement",
        body: JSON.stringify({
          kind: "announcement",
          topic,
          text,
          createdBy: viewer.fullName,
          audience: "students",
        }),
      })
      .select("id, created_at")
      .maybeSingle();

    if (error || !inserted) {
      throw error ?? new Error("Could not send the announcement.");
    }

    return NextResponse.json({
      announcement: {
        id: inserted.id,
        topic,
        text,
        createdAt: inserted.created_at,
      },
      message: "Announcement sent to students.",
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
        error: error instanceof Error ? error.message : "Could not send the announcement.",
      },
      { status: 500 },
    );
  }
}
