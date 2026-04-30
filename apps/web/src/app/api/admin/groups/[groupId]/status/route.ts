import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    groupId: string;
  }>;
}

type GroupStatus = "draft" | "coming_soon" | "live";

function parseGroupStatus(value?: string): GroupStatus | null {
  if (value === "draft" || value === "coming_soon" || value === "live") {
    return value;
  }

  return null;
}

function getGroupStatusLabel(status: GroupStatus) {
  if (status === "live") {
    return "Live";
  }

  if (status === "draft") {
    return "Draft";
  }

  return "Coming soon";
}

async function requireGroupAdmin(
  supabase: Awaited<ReturnType<typeof requireAuthenticatedUser>>["supabase"],
  userId: string,
  groupId: string,
) {
  const { data, error } = await supabase
    .from("group_memberships")
    .select("role")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.role === "admin";
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const { groupId } = await context.params;
    const body = (await request.json()) as { status?: string };
    const status = parseGroupStatus(body.status);

    if (!status) {
      return NextResponse.json({ error: "Choose draft, coming soon, or live." }, { status: 400 });
    }

    const isAdmin = await requireGroupAdmin(supabase, user.id, groupId);
    if (!isAdmin) {
      return NextResponse.json({ error: "Only group admins can update this group." }, { status: 403 });
    }

    const { error } = await supabase.from("notification_events").insert({
      group_id: groupId,
      user_id: user.id,
      event_type: "streak_nudge",
      title: `Group status: ${getGroupStatusLabel(status)}`,
      body: JSON.stringify({
        kind: "group_status",
        status,
      }),
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({
      message:
        status === "live"
          ? "Group is live."
          : status === "draft"
            ? "Group moved to draft."
            : "Group moved to coming soon.",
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
        error: error instanceof Error ? error.message : "Could not update group status.",
      },
      { status: 500 },
    );
  }
}
