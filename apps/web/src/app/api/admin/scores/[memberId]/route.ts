import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    memberId: string;
  }>;
}

interface ScoreBody {
  delta?: number;
}

function buildScoreAdjustmentPayload(memberId: string, delta: number) {
  return {
    kind: "score_adjustment",
    memberId,
    delta,
  };
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { memberId } = await context.params;
    const body = (await request.json()) as ScoreBody;
    const delta = Number(body.delta ?? 0);

    if (!Number.isFinite(delta) || Math.round(delta) === 0) {
      return NextResponse.json({ error: "Enter a valid score amount." }, { status: 400 });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("group_memberships")
      .select("user_id")
      .eq("group_id", viewer.groupId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (membershipError) {
      throw membershipError;
    }

    if (!membership) {
      return NextResponse.json({ error: "That member is not in this group." }, { status: 404 });
    }

    const { error } = await supabase.from("notification_events").insert({
      group_id: viewer.groupId,
      user_id: memberId,
      event_type: "streak_nudge",
      title: "Score adjustment",
      body: JSON.stringify(buildScoreAdjustmentPayload(memberId, Math.round(delta))),
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ updated: true });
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
        error: error instanceof Error ? error.message : "Could not update the score.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { memberId } = await context.params;

    const { data, error } = await supabase
      .from("notification_events")
      .select("id, body")
      .eq("group_id", viewer.groupId)
      .eq("title", "Score adjustment")
      .eq("event_type", "streak_nudge")
      .eq("user_id", memberId)
      .limit(500);

    if (error) {
      throw error;
    }

    const ids = (data ?? [])
      .filter((entry) => {
        try {
          const parsed = JSON.parse(entry.body) as { kind?: string; memberId?: string };
          return parsed.kind === "score_adjustment" && parsed.memberId === memberId;
        } catch {
          return false;
        }
      })
      .map((entry) => entry.id);

    if (ids.length > 0) {
      const { error: deleteError } = await supabase.from("notification_events").delete().in("id", ids);
      if (deleteError) {
        throw deleteError;
      }
    }

    return NextResponse.json({ reset: true });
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
        error: error instanceof Error ? error.message : "Could not reset the score.",
      },
      { status: 500 },
    );
  }
}
