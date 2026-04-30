import { NextResponse } from "next/server";

import { getLiveGroupState } from "../../../lib/live-group";
import { RequestAuthError, requireGroupViewer } from "../../../lib/request-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { supabase, viewer } = await requireGroupViewer(request);
    const liveState = await getLiveGroupState(supabase, viewer);

    return NextResponse.json(liveState);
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
        error: error instanceof Error ? error.message : "Could not load live state",
      },
      { status: 500 },
    );
  }
}
