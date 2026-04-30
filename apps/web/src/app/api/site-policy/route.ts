import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../lib/request-auth";

export const dynamic = "force-dynamic";

interface NotificationRow {
  body: string;
  created_at: string;
}

function parsePolicy(body: string) {
  try {
    const parsed = JSON.parse(body) as {
      kind?: string;
      title?: string;
      text?: string;
      version?: string;
    };

    if (
      parsed.kind !== "site_policy" ||
      typeof parsed.title !== "string" ||
      typeof parsed.text !== "string" ||
      typeof parsed.version !== "string"
    ) {
      return null;
    }

    return {
      title: parsed.title,
      text: parsed.text,
      version: parsed.version,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);
    const { data, error } = await supabase
      .from("notification_events")
      .select("body, created_at")
      .eq("event_type", "streak_nudge")
      .eq("title", "Site license and agreement")
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) {
      throw error;
    }

    const row = ((data ?? []) as NotificationRow[])[0];
    if (!row) {
      return NextResponse.json({ policy: null });
    }

    const policy = parsePolicy(row.body);
    if (!policy) {
      return NextResponse.json({ policy: null });
    }

    const acceptedVersion =
      typeof user.user_metadata?.accepted_site_policy_version === "string"
        ? user.user_metadata.accepted_site_policy_version
        : "";

    return NextResponse.json({
      policy: {
        ...policy,
        updatedAt: row.created_at,
        viewerAccepted: acceptedVersion === policy.version,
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
        error: error instanceof Error ? error.message : "Could not load the policy.",
      },
      { status: 500 },
    );
  }
}
