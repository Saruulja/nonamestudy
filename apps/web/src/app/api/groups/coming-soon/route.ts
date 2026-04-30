import { NextResponse } from "next/server";

import { RequestAuthError, requireAuthenticatedUser } from "../../../../lib/request-auth";

export const dynamic = "force-dynamic";

type GroupStatus = "draft" | "coming_soon" | "live";
type ApplicationStatus = "pending" | "accepted" | "refused";

interface StudyGroupRow {
  id: string;
  name: string;
  created_at: string;
}

interface MembershipRow {
  group_id: string;
  user_id: string;
  role: "admin" | "student";
}

interface UserRow {
  id: string;
  full_name: string;
  email: string;
}

interface NotificationRow {
  id: string;
  group_id: string;
  user_id: string | null;
  title: string;
  body: string;
  created_at: string;
}

function isOwnerEmail(email?: string | null) {
  return email?.trim().toLowerCase() === "zavhaasaruul@gmail.com";
}

function parseGroupStatus(body: string): GroupStatus | null {
  try {
    const parsed = JSON.parse(body) as { kind?: string; status?: string };
    if (parsed.kind !== "group_status") {
      return null;
    }

    if (parsed.status === "live") {
      return "live";
    }

    if (parsed.status === "draft") {
      return "draft";
    }

    return "coming_soon";
  } catch {
    return null;
  }
}

function parseOngoingEventTitle(body: string): string | null {
  try {
    const parsed = JSON.parse(body) as { kind?: string; status?: string; title?: string };
    if (parsed.kind !== "event" || parsed.status !== "ongoing") {
      return null;
    }

    return parsed.title?.trim() || "Event";
  } catch {
    return null;
  }
}

function parseApplicationStatus(body: string): ApplicationStatus | null {
  try {
    const parsed = JSON.parse(body) as { kind?: string; status?: string };
    if (parsed.kind !== "group_application") {
      return null;
    }

    if (parsed.status === "accepted" || parsed.status === "refused") {
      return parsed.status;
    }

    return "pending";
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireAuthenticatedUser(request);

    const [groupsResult, membershipsResult, usersResult, notificationsResult] = await Promise.all([
      supabase.from("study_groups").select("id, name, created_at").order("created_at", { ascending: false }),
      supabase.from("group_memberships").select("group_id, user_id, role"),
      supabase.from("users").select("id, full_name, email"),
      supabase
        .from("notification_events")
        .select("id, group_id, user_id, title, body, created_at")
        .in("event_type", ["invite", "streak_nudge"])
        .order("created_at", { ascending: false }),
    ]);

    const error =
      groupsResult.error ?? membershipsResult.error ?? usersResult.error ?? notificationsResult.error;
    if (error) {
      throw error;
    }

    const groups = (groupsResult.data ?? []) as StudyGroupRow[];
    const memberships = (membershipsResult.data ?? []) as MembershipRow[];
    const users = (usersResult.data ?? []) as UserRow[];
    const notifications = (notificationsResult.data ?? []) as NotificationRow[];
    const userMap = new Map(users.map((entry) => [entry.id, entry]));

    const statusByGroupId = new Map<string, GroupStatus>();
    const applicationsByGroupId = new Map<
      string,
      Array<{
        id: string;
        studentId: string;
        studentName: string;
        studentEmail: string;
        status: ApplicationStatus;
        createdAt: string;
      }>
    >();
    const ongoingEventByGroupId = new Map<string, string>();

    for (const notification of notifications) {
      const status = parseGroupStatus(notification.body);
      if (status && !statusByGroupId.has(notification.group_id)) {
        statusByGroupId.set(notification.group_id, status);
      }

      const ongoingEventTitle = parseOngoingEventTitle(notification.body);
      if (ongoingEventTitle && !ongoingEventByGroupId.has(notification.group_id)) {
        ongoingEventByGroupId.set(notification.group_id, ongoingEventTitle);
      }

      const applicationStatus = parseApplicationStatus(notification.body);
      if (applicationStatus && notification.user_id) {
        const applicant = userMap.get(notification.user_id);
        const current = applicationsByGroupId.get(notification.group_id) ?? [];
        current.push({
          id: notification.id,
          studentId: notification.user_id,
          studentName: applicant?.full_name ?? "Student",
          studentEmail: applicant?.email ?? "No email",
          status: applicationStatus,
          createdAt: notification.created_at,
        });
        applicationsByGroupId.set(notification.group_id, current);
      }
    }

    const visibleGroups = groups
      .map((group) => {
        const groupMemberships = memberships.filter((membership) => membership.group_id === group.id);
        const viewerMembership = groupMemberships.find((membership) => membership.user_id === user.id);
        const applications = applicationsByGroupId.get(group.id) ?? [];
        const viewerApplication = applications.find((application) => application.studentId === user.id);
        const status = statusByGroupId.get(group.id) ?? "live";

        return {
          id: group.id,
          name: group.name,
          status,
          memberCount: groupMemberships.length,
          studentCount: groupMemberships.filter((membership) => membership.role === "student").length,
          viewerRole: viewerMembership?.role ?? null,
          applicationStatus: viewerApplication?.status ?? null,
          ongoingEventTitle: ongoingEventByGroupId.get(group.id) ?? null,
          applications,
        };
      })
      .filter(
        (group) =>
          group.status !== "draft" ||
          group.viewerRole === "admin" ||
          isOwnerEmail(user.email),
      );

    return NextResponse.json({
      groups: visibleGroups,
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
        error: error instanceof Error ? error.message : "Could not load coming soon groups.",
      },
      { status: 500 },
    );
  }
}
