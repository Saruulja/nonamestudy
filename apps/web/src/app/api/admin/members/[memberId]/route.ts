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
    const body = (await request.json()) as { role?: "admin" | "student" };

    if (!body.role || !["admin", "student"].includes(body.role)) {
      return NextResponse.json({ error: "Choose a valid role." }, { status: 400 });
    }

    if (memberId === viewer.id && body.role !== "admin") {
      return NextResponse.json(
        { error: "You cannot demote your own admin account from this page." },
        { status: 400 },
      );
    }

    const { data: targetProfile, error: targetProfileError } = await supabase
      .from("users")
      .select("email")
      .eq("id", memberId)
      .maybeSingle();

    if (targetProfileError) {
      throw targetProfileError;
    }

    if (isOwnerEmail(targetProfile?.email) && body.role !== "admin") {
      return NextResponse.json(
        { error: "The owner account cannot be made a student." },
        { status: 400 },
      );
    }

    const { data: currentMembership, error: membershipLookupError } = await supabase
      .from("group_memberships")
      .select("role")
      .eq("group_id", viewer.groupId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (membershipLookupError) {
      throw membershipLookupError;
    }

    if (!currentMembership) {
      return NextResponse.json({ error: "That member is not in this group anymore." }, { status: 404 });
    }

    if (currentMembership.role === "admin" && body.role === "student") {
      const { data: adminMemberships, error: adminCountError } = await supabase
        .from("group_memberships")
        .select("user_id")
        .eq("group_id", viewer.groupId)
        .eq("role", "admin");

      if (adminCountError) {
        throw adminCountError;
      }

      if ((adminMemberships?.length ?? 0) <= 1) {
        return NextResponse.json(
          { error: "This group needs at least one admin." },
          { status: 400 },
        );
      }
    }

    const { error: updateError } = await supabase
      .from("group_memberships")
      .update({ role: body.role })
      .eq("group_id", viewer.groupId)
      .eq("user_id", memberId);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({ updated: true });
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
        error: error instanceof Error ? error.message : "Could not update this member.",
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
      return NextResponse.json(
        { error: "Use another admin account before removing yourself from this group." },
        { status: 400 },
      );
    }

    const { data: targetProfile, error: targetProfileError } = await supabase
      .from("users")
      .select("email")
      .eq("id", memberId)
      .maybeSingle();

    if (targetProfileError) {
      throw targetProfileError;
    }

    if (isOwnerEmail(targetProfile?.email)) {
      return NextResponse.json(
        { error: "The owner account cannot be removed from a group." },
        { status: 400 },
      );
    }

    const { data: currentMembership, error: membershipLookupError } = await supabase
      .from("group_memberships")
      .select("role")
      .eq("group_id", viewer.groupId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (membershipLookupError) {
      throw membershipLookupError;
    }

    if (!currentMembership) {
      return NextResponse.json({ error: "That member is not in this group anymore." }, { status: 404 });
    }

    if (currentMembership.role === "admin") {
      const { data: adminMemberships, error: adminCountError } = await supabase
        .from("group_memberships")
        .select("user_id")
        .eq("group_id", viewer.groupId)
        .eq("role", "admin");

      if (adminCountError) {
        throw adminCountError;
      }

      if ((adminMemberships?.length ?? 0) <= 1) {
        return NextResponse.json(
          { error: "This group needs at least one admin." },
          { status: 400 },
        );
      }
    }

    const { error: deleteError } = await supabase
      .from("group_memberships")
      .delete()
      .eq("group_id", viewer.groupId)
      .eq("user_id", memberId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ removed: true });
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
        error: error instanceof Error ? error.message : "Could not remove this member from the group.",
      },
      { status: 500 },
    );
  }
}
