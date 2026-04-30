import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../../../lib/request-auth";

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const body = (await request.json()) as { version?: string };
    const version = body.version?.trim() ?? "";

    if (!version) {
      return NextResponse.json({ error: "Missing policy version." }, { status: 400 });
    }

    const { error } = await supabase.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        accepted_site_policy_version: version,
      },
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ accepted: true });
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
        error: error instanceof Error ? error.message : "Could not save your agreement.",
      },
      { status: 500 },
    );
  }
}
