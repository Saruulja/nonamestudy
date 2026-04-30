import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    memberId: string;
  }>;
}

function isOwnerEmail(email?: string | null) {
  return email?.trim().toLowerCase() === "zavhaasaruul@gmail.com";
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { memberId } = await context.params;
    const body = (await request.json()) as { reason?: string };
    const reason = body.reason?.trim() ?? "";

    if (!reason) {
      return NextResponse.json({ error: "Enter a ban reason first." }, { status: 400 });
    }

    if (memberId === viewer.id) {
      return NextResponse.json({ error: "You cannot ban your own account." }, { status: 400 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("email")
      .eq("id", memberId)
      .maybeSingle();

    if (profileError) {
      throw profileError;
    }

    if (!profile) {
      return NextResponse.json({ error: "That member could not be found." }, { status: 404 });
    }

    if (isOwnerEmail(profile.email)) {
      return NextResponse.json({ error: "The owner account cannot be banned." }, { status: 400 });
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

    const { data: authUser, error: authUserError } = await supabase.auth.admin.getUserById(memberId);
    if (authUserError) {
      throw authUserError;
    }

    const lastSeenIp =
      typeof authUser.user.user_metadata?.last_seen_ip === "string"
        ? authUser.user.user_metadata.last_seen_ip.trim()
        : "";

    if (!lastSeenIp) {
      return NextResponse.json(
        { error: "This user does not have a saved IP address yet." },
        { status: 400 },
      );
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(memberId, {
      user_metadata: {
        ...authUser.user.user_metadata,
        is_banned: true,
        ban_reason: reason,
        banned_ip: lastSeenIp,
        banned_at: new Date().toISOString(),
        banned_by: viewer.id,
      },
    });

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({ banned: true, bannedIp: lastSeenIp });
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
        error: error instanceof Error ? error.message : "Could not ban this member.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { memberId } = await context.params;

    if (memberId === viewer.id) {
      return NextResponse.json({ error: "You cannot revoke yourself here." }, { status: 400 });
    }

    const { data: authUser, error: authUserError } = await supabase.auth.admin.getUserById(memberId);
    if (authUserError) {
      throw authUserError;
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(memberId, {
      user_metadata: {
        ...authUser.user.user_metadata,
        is_banned: false,
        ban_reason: "",
        banned_ip: "",
        banned_at: "",
        banned_by: viewer.id,
      },
    });

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({ banned: false });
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
        error: error instanceof Error ? error.message : "Could not revoke this ban.",
      },
      { status: 500 },
    );
  }
}
