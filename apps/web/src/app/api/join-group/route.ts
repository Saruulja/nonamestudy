import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../lib/request-auth";

interface InviteCodeRow {
  id: string;
  group_id: string;
  code: string;
  expires_at: string | null;
  max_uses: number | null;
  use_count: number;
  study_groups: {
    id: string;
    name: string;
  } | null;
}

type GroupStatus = "draft" | "coming_soon" | "live";

function parseGroupStatus(body: string): GroupStatus | null {
  try {
    const parsed = JSON.parse(body) as { kind?: string; status?: string };
    if (parsed.kind !== "group_status") {
      return null;
    }

    if (parsed.status === "live") {
      return "live";
    }

    if (parsed.status === "draft") {
      return "draft";
    }

    return "coming_soon";
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as { inviteCode?: string };
  const inviteCode = body.inviteCode?.trim().toUpperCase();

  if (!inviteCode) {
    return NextResponse.json({ ok: false, message: "Enter an invite code to join the group." }, { status: 400 });
  }

  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const { data, error } = await supabase
      .from("invite_codes")
      .select("id, group_id, code, expires_at, max_uses, use_count, study_groups(id, name)")
      .eq("code", inviteCode)
      .maybeSingle();

    if (error) {
      throw error;
    }

    const invite = data as InviteCodeRow | null;
    if (!invite || !invite.study_groups) {
      return NextResponse.json(
        { ok: false, message: "That invite code is not valid for this study group." },
        { status: 404 },
      );
    }

    if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, message: "That invite code has expired." },
        { status: 410 },
      );
    }

    if (invite.max_uses !== null && invite.use_count >= invite.max_uses) {
      return NextResponse.json(
        { ok: false, message: "That invite code has reached its usage limit." },
        { status: 409 },
      );
    }

    const { data: statusEvents, error: statusError } = await supabase
      .from("notification_events")
      .select("body")
      .eq("group_id", invite.group_id)
      .eq("event_type", "streak_nudge")
      .order("created_at", { ascending: false });

    if (statusError) {
      throw statusError;
    }

    const groupStatus =
      (statusEvents ?? []).map((event) => parseGroupStatus(event.body)).find(Boolean) ?? "live";

    if (groupStatus !== "live") {
      return NextResponse.json(
        { ok: false, message: "This group is not live yet. Apply from the Groups page first." },
        { status: 403 },
      );
    }

    const { error: profileError } = await supabase.from("users").upsert(
      {
        id: user.id,
        full_name:
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : user.email?.split("@")[0] ?? "NoNameStudy student",
        email: user.email ?? "unknown@email.com",
      },
      { onConflict: "id" },
    );

    if (profileError) {
      throw profileError;
    }

    const { data: existingMembership, error: membershipLookupError } = await supabase
      .from("group_memberships")
      .select("group_id")
      .eq("group_id", invite.group_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipLookupError) {
      throw membershipLookupError;
    }

    if (!existingMembership) {
      const { error: membershipInsertError } = await supabase.from("group_memberships").insert({
        group_id: invite.group_id,
        user_id: user.id,
        role: "student",
      });

      if (membershipInsertError) {
        throw membershipInsertError;
      }

      const { error: usageError } = await supabase
        .from("invite_codes")
        .update({ use_count: invite.use_count + 1 })
        .eq("code", invite.code);

      if (usageError) {
        throw usageError;
      }
    }

    return NextResponse.json({
      ok: true,
      message: existingMembership
        ? `You're already in ${invite.study_groups.name}.`
        : `Joined ${invite.study_groups.name}.`,
      group: {
        id: invite.study_groups.id,
        name: invite.study_groups.name,
      },
    });
  } catch (error) {
    if (error instanceof RequestAuthError) {
      return NextResponse.json(
        {
          ok: false,
          message: error.message,
          code: error.code,
        },
        { status: error.status },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Invite validation failed.",
      },
      { status: 500 },
    );
  }
}
