import { NextResponse } from "next/server";

import { RequestAuthError, requireGroupViewer } from "../../../../../lib/request-auth";

interface RouteContext {
  params: Promise<{
    eventId: string;
  }>;
}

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

function parseEventBody(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string };
    return parsed.kind === "event";
  } catch {
    return false;
  }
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

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { eventId } = await context.params;
    const payload = buildEventPayload((await request.json()) as EventRequestBody);

    if (!payload) {
      return NextResponse.json({ error: "Enter an event name first." }, { status: 400 });
    }

    const { data: existingEvent, error: lookupError } = await supabase
      .from("notification_events")
      .select("id, group_id, body")
      .eq("id", eventId)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (!existingEvent || existingEvent.group_id !== viewer.groupId || !parseEventBody(existingEvent.body)) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const { error: updateError } = await supabase
      .from("notification_events")
      .update({
        title: `Event: ${payload.title}`,
        body: JSON.stringify(payload),
      })
      .eq("id", eventId);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      event: {
        id: eventId,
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
        error: error instanceof Error ? error.message : "Could not update event.",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request, "admin");
    const { eventId } = await context.params;

    const { data: existingEvent, error: lookupError } = await supabase
      .from("notification_events")
      .select("id, group_id, body")
      .eq("id", eventId)
      .maybeSingle();

    if (lookupError) {
      throw lookupError;
    }

    if (!existingEvent || existingEvent.group_id !== viewer.groupId || !parseEventBody(existingEvent.body)) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const { error: deleteError } = await supabase
      .from("notification_events")
      .delete()
      .eq("id", eventId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ deleted: true });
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
        error: error instanceof Error ? error.message : "Could not delete event.",
      },
      { status: 500 },
    );
  }
}
