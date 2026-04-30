import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    groupId: string;
  }>;
}

function normalizeInviteCode(value: string) {
  return value.trim().toUpperCase();
}

function isInviteCodeValid(value: string) {
  return /^[A-Z0-9-]{4,32}$/.test(value);
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { groupId } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      inviteCode?: string;
    };

    if (groupId !== viewer.groupId) {
      return NextResponse.json(
        { error: "Switch into that group before editing it." },
        { status: 400 },
      );
    }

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

    const { error: groupError } = await supabase
      .from("study_groups")
      .update({ name })
      .eq("id", groupId);

    if (groupError) {
      throw groupError;
    }

    const { data: existingInvite, error: inviteLookupError } = await supabase
      .from("invite_codes")
      .select("id")
      .eq("group_id", groupId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (inviteLookupError) {
      throw inviteLookupError;
    }

    if (existingInvite) {
      const { error: inviteUpdateError } = await supabase
        .from("invite_codes")
        .update({ code: inviteCode })
        .eq("id", existingInvite.id);

      if (inviteUpdateError) {
        throw inviteUpdateError;
      }
    } else {
      const { error: inviteInsertError } = await supabase.from("invite_codes").insert({
        group_id: groupId,
        code: inviteCode,
        created_by: viewer.id,
      });

      if (inviteInsertError) {
        throw inviteInsertError;
      }
    }

    return NextResponse.json({
      updated: true,
      group: {
        id: groupId,
        name,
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
          : "Could not update this group.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { groupId } = await context.params;

    if (groupId !== viewer.groupId) {
      return NextResponse.json(
        { error: "Switch into that group before deleting it." },
        { status: 400 },
      );
    }

    const { data: group, error: groupLookupError } = await supabase
      .from("study_groups")
      .select("id, name")
      .eq("id", groupId)
      .maybeSingle();

    if (groupLookupError) {
      throw groupLookupError;
    }

    if (!group) {
      return NextResponse.json({ error: "That group no longer exists." }, { status: 404 });
    }

    const { error: deleteError } = await supabase.from("study_groups").delete().eq("id", groupId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({
      deleted: true,
      group: {
        id: group.id,
        name: group.name,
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
        error: error instanceof Error ? error.message : "Could not delete this group.",
      },
      { status: 500 },
    );
  }
}
