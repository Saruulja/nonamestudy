import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    applicationId: string;
  }>;
}

interface ApplicationPayload {
  kind?: string;
  status?: "pending" | "accepted" | "refused";
  studentId?: string;
  studentName?: string;
  studentEmail?: string;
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
    const { applicationId } = await context.params;
    const body = (await request.json()) as { decision?: string };
    const decision = body.decision === "accepted" ? "accepted" : "refused";

    const { data: application, error: applicationError } = await supabase
      .from("notification_events")
      .select("id, group_id, user_id, body")
      .eq("id", applicationId)
      .maybeSingle();

    if (applicationError) {
      throw applicationError;
    }

    if (!application) {
      return NextResponse.json({ error: "Application not found." }, { status: 404 });
    }

    const isAdmin = await requireGroupAdmin(supabase, user.id, application.group_id);
    if (!isAdmin) {
      return NextResponse.json({ error: "Only group admins can review this application." }, { status: 403 });
    }

    const payload = JSON.parse(application.body) as ApplicationPayload;
    if (payload.kind !== "group_application" || !application.user_id) {
      return NextResponse.json({ error: "This is not a group application." }, { status: 400 });
    }

    const nextPayload = {
      ...payload,
      status: decision,
    };

    const { error: updateError } = await supabase
      .from("notification_events")
      .update({ body: JSON.stringify(nextPayload) })
      .eq("id", applicationId);

    if (updateError) {
      throw updateError;
    }

    if (decision === "accepted") {
      const { error: membershipError } = await supabase.from("group_memberships").upsert(
        {
          group_id: application.group_id,
          user_id: application.user_id,
          role: "student",
        },
        { onConflict: "group_id,user_id" },
      );

      if (membershipError) {
        throw membershipError;
      }
    }

    return NextResponse.json({
      message: decision === "accepted" ? "Application accepted." : "Application refused.",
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
        error: error instanceof Error ? error.message : "Could not review this application.",
      },
      { status: 500 },
    );
  }
}
