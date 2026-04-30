import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../lib/request-auth";

export const dynamic = "force-dynamic";

interface ContactInfo {
  email: string;
  phone: string;
  facebook: string;
}

interface NotificationRow {
  body: string;
}

function parseContactInfo(body: string): ContactInfo | null {
  try {
    const parsed = JSON.parse(body) as {
      kind?: string;
      email?: string;
      phone?: string;
      facebook?: string;
    };

    if (parsed.kind !== "contact_info") {
      return null;
    }

    return {
      email: typeof parsed.email === "string" ? parsed.email : "",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
      facebook: typeof parsed.facebook === "string" ? parsed.facebook : "",
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { supabase } = await requireAuthenticatedUser(request);
    const { data, error } = await supabase
      .from("notification_events")
      .select("body")
      .eq("event_type", "streak_nudge")
      .eq("title", "Footer contact info")
      .order("created_at", { ascending: false })
      .limit(1);

    if (error) {
      throw error;
    }

    const contactInfo =
      ((data ?? []) as NotificationRow[]).map((entry) => parseContactInfo(entry.body)).find(Boolean) ?? {
        email: "",
        phone: "",
        facebook: "",
      };

    return NextResponse.json({ contactInfo });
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
        error: error instanceof Error ? error.message : "Could not load contact info.",
      },
      { status: 500 },
    );
  }
}
