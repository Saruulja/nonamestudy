import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

export async function PATCH(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request);
    const body = (await request.json()) as {
      fullName?: string;
      hideLeaderboardName?: boolean;
      twoFactorEnabled?: boolean;
    };
    const fullName = body.fullName?.trim();
    const hideLeaderboardName = Boolean(body.hideLeaderboardName);
    const twoFactorEnabled = Boolean(body.twoFactorEnabled);

    if (!fullName) {
      return NextResponse.json(
        { error: "Enter the full name you want to save." },
        { status: 400 },
      );
    }

    const { error: profileError } = await supabase
      .from("users")
      .update({ full_name: fullName })
      .eq("id", viewer.id);

    if (profileError) {
      throw profileError;
    }

    const { error: authUpdateError } = await supabase.auth.admin.updateUserById(viewer.id, {
      user_metadata: {
        full_name: fullName,
        hide_leaderboard_name: hideLeaderboardName,
        two_factor_email_enabled: twoFactorEnabled,
      },
    });

    if (authUpdateError) {
      throw authUpdateError;
    }

    return NextResponse.json({
      updated: true,
      viewer: {
        ...viewer,
        fullName,
        hideLeaderboardName,
        twoFactorEnabled,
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
        error: error instanceof Error ? error.message : "Could not update your profile.",
      },
      { status: 500 },
    );
  }
}
