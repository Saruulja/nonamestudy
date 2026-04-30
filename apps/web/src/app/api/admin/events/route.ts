import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../lib/request-auth";

export const dynamic = "force-dynamic";

interface EventRequestBody {
  title?: string;
  startsAt?: string;
  endsAt?: string;
  status?: "draft" | "ongoing" | "ended";
  firstPrize?: string;
  secondPrize?: string;
  thirdPrize?: string;
  description?: string;
}

function buildEventPayload(body: EventRequestBody) {
  const title = body.title?.trim() ?? "";

  if (!title) {
    return null;
  }

  return {
    kind: "event",
    title,
    startsAt: body.startsAt ?? "",
    endsAt: body.endsAt ?? "",
    status:
      body.status === "ongoing" || body.status === "ended" ? body.status : "draft",
    firstPrize: body.firstPrize?.trim() || "5000 MNT",
    secondPrize: body.secondPrize?.trim() || "3000 MNT",
    thirdPrize: body.thirdPrize?.trim() || "1000 MNT",
    description: body.description?.trim() || "Top students this week receive rewards.",
  };
}

export async function POST(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const payload = buildEventPayload((await request.json()) as EventRequestBody);

    if (!payload) {
      return NextResponse.json({ error: "Enter an event name first." }, { status: 400 });
    }

    const { data: inserted, error: insertError } = await supabase
      .from("notification_events")
      .insert({
        group_id: viewer.groupId,
        user_id: null,
        event_type: "streak_nudge",
        title: `Event: ${payload.title}`,
        body: JSON.stringify(payload),
      })
      .select("id")
      .maybeSingle();

    if (insertError || !inserted) {
      throw insertError ?? new Error("Could not save event.");
    }

    return NextResponse.json({
      event: {
        id: inserted.id,
        title: payload.title,
        startsAt: payload.startsAt,
        endsAt: payload.endsAt,
        status: payload.status,
        firstPrize: payload.firstPrize,
        secondPrize: payload.secondPrize,
        thirdPrize: payload.thirdPrize,
        description: payload.description,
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
        error: error instanceof Error ? error.message : "Could not save event.",
      },
      { status: 500 },
    );
  }
}
