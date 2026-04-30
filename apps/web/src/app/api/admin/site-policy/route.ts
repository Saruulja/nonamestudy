import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

interface PolicyBody {
  title?: string;
  text?: string;
}

interface NotificationRow {
  id: string;
  body: string;
}

function isPolicyEvent(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string };
    return parsed.kind === "site_policy";
  } catch {
    return false;
  }
}

async function deleteExistingPolicies(
  supabase: Awaited<ReturnType<typeof requireGroupViewer>>["supabase"],
) {
  const { data, error } = await supabase
    .from("notification_events")
    .select("id, body")
    .eq("event_type", "streak_nudge")
    .eq("title", "Site license and agreement")
    .limit(200);

  if (error) {
    throw error;
  }

  const ids = ((data ?? []) as NotificationRow[])
    .filter((entry) => isPolicyEvent(entry.body))
    .map((entry) => entry.id);

  if (ids.length === 0) {
    return;
  }

  const { error: deleteError } = await supabase.from("notification_events").delete().in("id", ids);
  if (deleteError) {
    throw deleteError;
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const body = (await request.json()) as PolicyBody;
    const title = body.title?.trim() ?? "";
    const text = body.text?.trim() ?? "";

    if (!title) {
      return NextResponse.json({ error: "Enter the agreement topic first." }, { status: 400 });
    }

    if (!text) {
      return NextResponse.json({ error: "The agreement text cannot be empty." }, { status: 400 });
    }

    await deleteExistingPolicies(supabase);

    const version = randomUUID();
    const { error } = await supabase.from("notification_events").insert({
      group_id: viewer.groupId,
      user_id: viewer.id,
      event_type: "streak_nudge",
      title: "Site license and agreement",
      body: JSON.stringify({
        kind: "site_policy",
        title,
        text,
        version,
      }),
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({
      policy: {
        title,
        text,
        version,
      },
      message: "License and agreement updated.",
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
        error: error instanceof Error ? error.message : "Could not save the agreement.",
      },
      { status: 500 },
    );
  }
}
