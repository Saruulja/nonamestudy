import { getGroupAnalytics, notificationEvents, practiceSets, studyGroup } from "@nonamestudy/core";
import { NextResponse } from "next/server";

import { getServerSupabaseClient } from "../../../lib/supabase-server";

export async function GET() {
  let liveBootstrap: {
    connected: boolean;
    groupCount: number;
    firstGroupName: string | null;
    firstInviteCode: string | null;
    membershipCount: number;
    error: string | null;
  } = {
    connected: false,
    groupCount: 0,
    firstGroupName: null,
    firstInviteCode: null,
    membershipCount: 0,
    error: null,
  };

  try {
    const supabase = getServerSupabaseClient();

    const [{ data: groups, error: groupError }, { data: memberships, error: membershipError }] =
      await Promise.all([
        supabase
          .from("study_groups")
          .select("id, name, invite_codes(code)")
          .order("created_at", { ascending: true }),
        supabase.from("group_memberships").select("id, group_id"),
      ]);

    if (groupError) {
      throw groupError;
    }

    if (membershipError) {
      throw membershipError;
    }

    const firstGroup = groups?.[0] as
      | {
          id: string;
          name: string;
          invite_codes?: Array<{ code: string }>;
        }
      | undefined;

    liveBootstrap = {
      connected: true,
      groupCount: groups?.length ?? 0,
      firstGroupName: firstGroup?.name ?? null,
      firstInviteCode: firstGroup?.invite_codes?.[0]?.code ?? null,
      membershipCount: memberships?.length ?? 0,
      error: null,
    };
  } catch (error) {
    liveBootstrap = {
      connected: false,
      groupCount: 0,
      firstGroupName: null,
      firstInviteCode: null,
      membershipCount: 0,
      error: error instanceof Error ? error.message : "Unknown Supabase error",
    };
  }

  return NextResponse.json({
    studyGroup,
    practiceSets,
    analytics: getGroupAnalytics(),
    notifications: notificationEvents,
    liveBootstrap,
  });
}
