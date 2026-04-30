import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { ensureLiveStudyContent } from "../../../../lib/live-group";
import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    fullName?: string;
    email?: string;
  };

  const fullName = body.fullName?.trim();
  const email = body.email?.trim().toLowerCase();

  if (!fullName || !email) {
    return NextResponse.json(
      { error: "Enter both the student's full name and email." },
      { status: 400 },
    );
  }

  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const group = await ensureLiveStudyContent(supabase, viewer.groupId);
    const temporaryPassword = `NoNameStudy-${randomUUID().slice(0, 8)}`;

    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (authError || !authUser.user) {
      throw authError ?? new Error("The auth user could not be created.");
    }

    const { error: profileError } = await supabase.from("users").upsert(
      {
        id: authUser.user.id,
        full_name: fullName,
        email,
      },
      { onConflict: "id" },
    );

    if (profileError) {
      throw profileError;
    }

    const { error: membershipError } = await supabase.from("group_memberships").insert({
      group_id: group.id,
      user_id: authUser.user.id,
      role: "student",
    });

    if (membershipError) {
      throw membershipError;
    }

    return NextResponse.json({
      student: {
        id: authUser.user.id,
        name: fullName,
        email,
      },
      temporaryPassword,
      message: `Created ${fullName} and added them to ${group.name}.`,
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
        error: error instanceof Error ? error.message : "Student creation failed.",
      },
      { status: 500 },
    );
  }
}
