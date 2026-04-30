import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    homeworkId: string;
  }>;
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

function isHomeworkBody(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string };
    return parsed.kind === "homework";
  } catch {
    return false;
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const { homeworkId } = await context.params;
    const body = (await request.json()) as { isPinned?: boolean };

    if (typeof body.isPinned !== "boolean") {
      return NextResponse.json({ error: "Choose pinned or unpinned." }, { status: 400 });
    }

    const { data: homework, error: homeworkError } = await supabase
      .from("notification_events")
      .select("id, group_id, body")
      .eq("id", homeworkId)
      .maybeSingle();

    if (homeworkError) {
      throw homeworkError;
    }

    if (!homework || !isHomeworkBody(homework.body)) {
      return NextResponse.json({ error: "Homework not found." }, { status: 404 });
    }

    const isAdmin = await requireGroupAdmin(supabase, user.id, homework.group_id);
    if (!isAdmin) {
      return NextResponse.json({ error: "Only group admins can update homework." }, { status: 403 });
    }

    const parsed = JSON.parse(homework.body) as Record<string, unknown>;
    const { error: updateError } = await supabase
      .from("notification_events")
      .update({
        body: JSON.stringify({
          ...parsed,
          isPinned: body.isPinned,
        }),
      })
      .eq("id", homework.id);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      updated: true,
      homework: {
        id: homework.id,
        isPinned: body.isPinned,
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
        error: error instanceof Error ? error.message : "Could not update homework.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const { homeworkId } = await context.params;

    const { data: homework, error: homeworkError } = await supabase
      .from("notification_events")
      .select("id, group_id, body")
      .eq("id", homeworkId)
      .maybeSingle();

    if (homeworkError) {
      throw homeworkError;
    }

    if (!homework || !isHomeworkBody(homework.body)) {
      return NextResponse.json({ error: "Homework not found." }, { status: 404 });
    }

    const isAdmin = await requireGroupAdmin(supabase, user.id, homework.group_id);
    if (!isAdmin) {
      return NextResponse.json({ error: "Only group admins can remove homework." }, { status: 403 });
    }

    const { error: deleteError } = await supabase
      .from("notification_events")
      .delete()
      .eq("id", homework.id);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ deleted: true });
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
        error: error instanceof Error ? error.message : "Could not remove homework.",
      },
      { status: 500 },
    );
  }
}
