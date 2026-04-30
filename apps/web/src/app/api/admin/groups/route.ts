import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

function normalizeInviteCode(value: string) {
  return value.trim().toUpperCase();
}

function isInviteCodeValid(value: string) {
  return /^[A-Z0-9-]{4,32}$/.test(value);
}

function isOwnerEmail(email: string) {
  return email.trim().toLowerCase() === "zavhaasaruul@gmail.com";
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    if (!isOwnerEmail(viewer.email)) {
      return NextResponse.json(
        { error: "Only the owner account can create new groups." },
        { status: 403 },
      );
    }

    const body = (await request.json()) as {
      name?: string;
      inviteCode?: string;
    };

    const name = body.name?.trim() ?? "";
    const inviteCode = normalizeInviteCode(body.inviteCode ?? "");

    if (!name) {
      return NextResponse.json({ error: "Enter a group name first." }, { status: 400 });
    }

    if (!isInviteCodeValid(inviteCode)) {
      return NextResponse.json(
        { error: "Invite codes must be 4 to 32 characters using letters, numbers, or hyphens." },
        { status: 400 },
      );
    }

    const { data: group, error: groupError } = await supabase
      .from("study_groups")
      .insert({
        name,
        created_by: viewer.id,
      })
      .select("id, name")
      .single();

    if (groupError || !group) {
      throw groupError ?? new Error("Could not create the group.");
    }

    const { error: membershipError } = await supabase.from("group_memberships").insert({
      group_id: group.id,
      user_id: viewer.id,
      role: "admin",
    });

    if (membershipError) {
      throw membershipError;
    }

    const { error: inviteError } = await supabase.from("invite_codes").insert({
      group_id: group.id,
      code: inviteCode,
      created_by: viewer.id,
    });

    if (inviteError) {
      throw inviteError;
    }

    const { error: statusError } = await supabase.from("notification_events").insert({
      group_id: group.id,
      user_id: viewer.id,
      event_type: "streak_nudge",
      title: "Group status: Draft",
      body: JSON.stringify({
        kind: "group_status",
        status: "draft",
      }),
    });

    if (statusError) {
      throw statusError;
    }

    return NextResponse.json({
      created: true,
      group: {
        id: group.id,
        name: group.name,
        inviteCode,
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

    const message =
      error instanceof Error && error.message.includes("duplicate key")
        ? "That invite code is already being used by another group."
        : error instanceof Error
          ? error.message
          : "Could not create the group.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
