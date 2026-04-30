import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

interface ContactInfoRequestBody {
  email?: string;
  phone?: string;
  facebook?: string;
}

interface NotificationRow {
  id: string;
  body: string;
}

function isContactInfoEvent(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string };
    return parsed.kind === "contact_info";
  } catch {
    return false;
  }
}

async function deleteExistingContactInfo(
  supabase: Awaited<ReturnType<typeof requireGroupViewer>>["supabase"],
) {
  const { data, error } = await supabase
    .from("notification_events")
    .select("id, body")
    .eq("event_type", "streak_nudge")
    .eq("title", "Footer contact info")
    .limit(200);

  if (error) {
    throw error;
  }

  const contactIds = ((data ?? []) as NotificationRow[])
    .filter((entry) => isContactInfoEvent(entry.body))
    .map((entry) => entry.id);

  if (contactIds.length === 0) {
    return;
  }

  const { error: deleteError } = await supabase
    .from("notification_events")
    .delete()
    .in("id", contactIds);

  if (deleteError) {
    throw deleteError;
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const body = (await request.json()) as ContactInfoRequestBody;
    const contactInfo = {
      email: body.email?.trim() ?? "",
      phone: body.phone?.trim() ?? "",
      facebook: body.facebook?.trim() ?? "",
    };

    await deleteExistingContactInfo(supabase);

    if (!contactInfo.email && !contactInfo.phone && !contactInfo.facebook) {
      return NextResponse.json({ contactInfo, message: "Contact info removed." });
    }

    const { error } = await supabase.from("notification_events").insert({
      group_id: viewer.groupId,
      user_id: viewer.id,
      event_type: "streak_nudge",
      title: "Footer contact info",
      body: JSON.stringify({
        kind: "contact_info",
        ...contactInfo,
      }),
    });

    if (error) {
      throw error;
    }

    return NextResponse.json({ contactInfo, message: "Contact info saved." });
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
        error: error instanceof Error ? error.message : "Could not save contact info.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { supabase } = await requireGroupViewer(request, "admin");
    const contactInfo = { email: "", phone: "", facebook: "" };

    await deleteExistingContactInfo(supabase);

    return NextResponse.json({ contactInfo, message: "Contact info removed." });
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
        error: error instanceof Error ? error.message : "Could not remove contact info.",
      },
      { status: 500 },
    );
  }
}
