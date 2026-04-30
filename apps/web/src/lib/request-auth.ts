import type { User } from "@supabase/supabase-js";

import { getServerSupabaseClient } from "./supabase-server";

export type ViewerRole = "admin" | "student";

export interface AuthenticatedUserContext {
  supabase: ReturnType<typeof getServerSupabaseClient>;
  user: User;
}

export interface GroupViewerContext extends AuthenticatedUserContext {
  viewer: {
    id: string;
    email: string;
    fullName: string;
    role: ViewerRole;
    groupId: string;
    hideLeaderboardName: boolean;
    twoFactorEnabled: boolean;
  };
}

function readClientIp(request: Request) {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwardedFor) {
    return forwardedFor;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const connectingIp = request.headers.get("cf-connecting-ip")?.trim();
  if (connectingIp) {
    return connectingIp;
  }

  return "";
}

export class RequestAuthError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "RequestAuthError";
    this.status = status;
    this.code = code;
  }
}

function readBearerToken(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const [scheme, token] = authorization.split(" ");

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new RequestAuthError(401, "AUTH_REQUIRED", "Please sign in first.");
  }

  return token;
}

function readRequestedGroupId(request: Request) {
  const headerGroupId = request.headers.get("x-active-group-id")?.trim();
  if (headerGroupId) {
    return headerGroupId;
  }

  const url = new URL(request.url);
  return url.searchParams.get("groupId")?.trim() ?? "";
}

export async function requireAuthenticatedUser(
  request: Request,
): Promise<AuthenticatedUserContext> {
  const supabase = getServerSupabaseClient();
  const currentIp = readClientIp(request);
  const token = readBearerToken(request);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);

  if (error || !user) {
    throw new RequestAuthError(401, "INVALID_SESSION", "Your session is no longer valid. Please sign in again.");
  }

  const userMetadata = {
    ...user.user_metadata,
  };

  if (currentIp && userMetadata.last_seen_ip !== currentIp) {
    const { error: lastSeenUpdateError } = await supabase.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...userMetadata,
        last_seen_ip: currentIp,
      },
    });

    if (!lastSeenUpdateError) {
      userMetadata.last_seen_ip = currentIp;
    }
  }

  const isBanned = Boolean(userMetadata.is_banned);
  const bannedIp =
    typeof userMetadata.banned_ip === "string" ? userMetadata.banned_ip.trim() : "";
  const banReason =
    typeof userMetadata.ban_reason === "string" ? userMetadata.ban_reason.trim() : "";
  const ipMatches = !bannedIp || (currentIp && bannedIp === currentIp);

  if (isBanned && ipMatches) {
    throw new RequestAuthError(
      403,
      "BANNED",
      banReason
        ? `This account is banned. Reason: ${banReason}`
        : "This account is banned.",
    );
  }

  return { supabase, user };
}

export async function requireGroupViewer(
  request: Request,
  requiredRole?: ViewerRole,
): Promise<GroupViewerContext> {
  const { supabase, user } = await requireAuthenticatedUser(request);
  const requestedGroupId = readRequestedGroupId(request);

  let membershipQuery = supabase
    .from("group_memberships")
    .select("group_id, role")
    .eq("user_id", user.id);

  if (requestedGroupId) {
    membershipQuery = membershipQuery.eq("group_id", requestedGroupId);
  } else {
    membershipQuery = membershipQuery.order("created_at", { ascending: true }).limit(1);
  }

  const { data: membership, error: membershipError } = await membershipQuery.maybeSingle();

  if (membershipError) {
    throw new RequestAuthError(500, "MEMBERSHIP_LOOKUP_FAILED", membershipError.message);
  }

  if (!membership) {
    throw new RequestAuthError(
      403,
      "NO_GROUP_MEMBERSHIP",
      "You're signed in, but you have not joined a study group yet.",
    );
  }

  const role = membership.role as ViewerRole;
  if (requiredRole && role !== requiredRole) {
    throw new RequestAuthError(
      403,
      "FORBIDDEN",
      requiredRole === "admin"
        ? "Only admins can do that."
        : "Only students can do that.",
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    throw new RequestAuthError(500, "PROFILE_LOOKUP_FAILED", profileError.message);
  }

  return {
    supabase,
    user,
    viewer: {
      id: user.id,
      email: profile?.email ?? user.email ?? "unknown@email.com",
      fullName:
        profile?.full_name ??
        (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : null) ??
        "NoNameStudy user",
      role,
      groupId: membership.group_id,
      hideLeaderboardName: Boolean(user.user_metadata?.hide_leaderboard_name),
      twoFactorEnabled: Boolean(user.user_metadata?.two_factor_email_enabled),
    },
  };
}
