import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    groupId: string;
  }>;
}

function parseApplicationStatus(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string; status?: string };
    if (parsed.kind !== "group_application") {
      return null;
    }

    return parsed.status === "accepted" || parsed.status === "refused" ? parsed.status : "pending";
  } catch {
    return null;
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const { groupId } = await context.params;

    const { data: group, error: groupError } = await supabase
      .from("study_groups")
      .select("id, name")
      .eq("id", groupId)
      .maybeSingle();

    if (groupError) {
      throw groupError;
    }

    if (!group) {
      return NextResponse.json({ error: "That group no longer exists." }, { status: 404 });
    }

    const { data: membership, error: membershipError } = await supabase
      .from("group_memberships")
      .select("id")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) {
      throw membershipError;
    }

    if (membership) {
      return NextResponse.json({ message: "You are already in this group." });
    }

    const { data: existingApplications, error: applicationLookupError } = await supabase
      .from("notification_events")
      .select("body")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .eq("event_type", "invite")
      .order("created_at", { ascending: false });

    if (applicationLookupError) {
      throw applicationLookupError;
    }

    const latestStatus = (existingApplications ?? [])
      .map((entry) => parseApplicationStatus(entry.body))
      .find(Boolean);

    if (latestStatus === "pending") {
      return NextResponse.json({ message: "You already applied to this group." });
    }

    const { data: profile } = await supabase
      .from("users")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle();

    const { error: insertError } = await supabase.from("notification_events").insert({
      group_id: groupId,
      user_id: user.id,
      event_type: "invite",
      title: `Group application: ${profile?.full_name ?? user.email ?? "Student"}`,
      body: JSON.stringify({
        kind: "group_application",
        status: "pending",
        studentId: user.id,
        studentName: profile?.full_name ?? "Student",
        studentEmail: profile?.email ?? user.email ?? "No email",
      }),
    });

    if (insertError) {
      throw insertError;
    }

    return NextResponse.json({ message: "Application sent." });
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
        error: error instanceof Error ? error.message : "Could not apply to this group.",
      },
      { status: 500 },
    );
  }
}
