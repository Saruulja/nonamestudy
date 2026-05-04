import {
  type MaterialFormat,
  type NotificationEvent,
  type PracticeQuestion,
  type QuestionOption,
  type Topic,
} from "@nonamestudy/core";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { ViewerRole } from "./request-auth";

interface PrimaryGroup {
  id: string;
  name: string;
  created_by: string;
}

interface MembershipRow {
  group_id: string;
  user_id: string;
  role: "admin" | "student";
  created_at: string;
}

interface StudyGroupRow {
  id: string;
  name: string;
}

interface UserRow {
  id: string;
  full_name: string;
  email: string;
  created_at: string;
}

interface PracticeSetRow {
  id: string;
  title: string;
  description: string | null;
  question_limit?: number | null;
  attempt_limit?: number | null;
  test_mode?: "test" | "free_answer" | "mock_test" | null;
  published_at: string | null;
}

interface QuestionRow {
  id: string;
  practice_set_id: string;
  topic_id: string;
  question_type: "multiple_choice" | "free_text";
  prompt: string;
  difficulty: "foundation" | "core" | "stretch";
  rubric: string[] | null;
  correct_answer_text: string | null;
  correct_option_id: string | null;
  sort_order: number;
}

interface QuestionOptionRow {
  id: string;
  question_id: string;
  label: string;
  value: string;
  sort_order: number;
}

interface MaterialRow {
  id: string;
  group_id: string;
  topic_id: string | null;
  title: string;
  format: MaterialFormat;
  ingestion_status: "processing" | "ready" | "failed";
  page_count: number | null;
  created_at: string;
  uploaded_by: string;
  storage_path: string;
}

interface AttemptRow {
  id: string;
  practice_set_id: string;
  group_id: string;
  student_id: string;
  total_score: number | null;
  max_score: number | null;
  score_percent: number | null;
  submitted_at: string;
}

interface QuestionAttemptRow {
  id: string;
  attempt_id: string;
  question_id: string;
  selected_option_id: string | null;
  text_answer: string | null;
  auto_score: number | null;
  max_score: number | null;
}

interface TopicMasteryRow {
  student_id: string;
  topic_id: string;
  mastery_score: number;
  weak_signal_count: number;
  snapshot_at: string;
}

interface NotificationRow {
  id: string;
  group_id: string;
  event_type: NotificationEvent["type"];
  user_id: string | null;
  title: string;
  body: string;
  created_at: string;
}

interface TopicRow {
  id: string;
  title: string;
  description: string | null;
  color: string | null;
}

interface LiveStateViewer {
  id: string;
  fullName: string;
  email: string;
  role: ViewerRole;
  groupId: string;
  hideLeaderboardName: boolean;
  twoFactorEnabled: boolean;
}

export interface LiveStudentSummary {
  id: string;
  name: string;
  email: string;
  role: "admin" | "student";
  joinedAt: string;
  hideLeaderboardName: boolean;
  attemptsCount: number;
  averageScore: number;
  latestScore: number | null;
  totalErrors: number;
  totalScore: number;
  totalPossibleScore: number;
  manualScoreAdjustment: number;
  lastSubmittedAt: string | null;
  weakTopicLabels: string[];
  topicBreakdown: Array<{
    topicId: string;
    label: string;
    answered: number;
    errors: number;
    accuracy: number;
  }>;
  recentAttempts: Array<{
    id: string;
    scorePercent: number;
    submittedAt: string;
    errors: number;
  }>;
  attemptHistory: Array<{
    id: string;
    practiceSetId: string;
    practiceSetTitle: string;
    submittedAt: string;
    totalScore: number;
    maxScore: number;
    scorePercent: number;
    questions: Array<{
      questionId: string;
      prompt: string;
      questionType: "multiple_choice" | "free_text";
      studentAnswer: string;
      correctAnswer: string;
      score: number;
      maxScore: number;
      summary: string;
      explanation: string;
    }>;
  }>;
}

export interface LiveLeaderboardEntry {
  id: string;
  rank: number;
  displayName: string;
  realName: string | null;
  email: string | null;
  joinedAt: string | null;
  isNameHidden: boolean;
  totalScore: number;
  totalPossibleScore: number;
  averageScore: number;
  latestScore: number | null;
  attemptsCount: number;
  totalErrors: number;
  lastSubmittedAt: string | null;
  weakTopicLabels: string[];
}

export interface LiveMemberSummary {
  id: string;
  name: string;
  email: string;
  role: "admin" | "student";
  joinedAt: string;
  hideIdentity: boolean;
  isBanned: boolean;
  banReason: string;
  bannedIp: string;
  lastSeenIp: string;
  manualScoreAdjustment: number;
  attemptHistory: LiveStudentSummary["attemptHistory"];
  groups: Array<{
    groupId: string;
    groupName: string;
    role: "admin" | "student";
  }>;
}

export interface LiveGroupState {
  viewer: LiveStateViewer;
  groups: Array<{
    id: string;
    name: string;
    role: "admin" | "student";
    isActive: boolean;
  }>;
  group: {
    id: string;
    name: string;
    inviteCode: string | null;
    memberCount: number;
    studentCount: number;
    liveGroupCount: number;
  };
  topics: Topic[];
  currentPracticeSet: {
    id: string;
    title: string;
    description: string;
    publishedAt: string | null;
    isStarted: boolean;
    attemptCount: number;
    viewerAttemptCount: number;
    questionLimit: number;
    attemptLimit: number;
    testMode: "test" | "free_answer" | "mock_test";
    assignedStudentCount: number;
    questions: PracticeQuestion[];
  } | null;
  practiceSets: Array<{
    id: string;
    title: string;
    description: string;
    publishedAt: string | null;
    isStarted: boolean;
    attemptCount: number;
    viewerAttemptCount: number;
    questionLimit: number;
    attemptLimit: number;
    testMode: "test" | "free_answer" | "mock_test";
    assignedStudentCount: number;
    questions: PracticeQuestion[];
  }>;
  materials: Array<{
    id: string;
    groupId: string;
    topicId: string;
    title: string;
    format: MaterialFormat;
    status: "processing" | "ready" | "failed";
    pages: number;
    uploadedAt: string;
    uploadedBy: string;
    storagePath: string;
    isPinned: boolean;
  }>;
  homeworks: Array<{
    id: string;
    title: string;
    dueDate: string;
    topicId: string;
    attachmentType: "text" | "image";
    attachmentText: string | null;
    attachmentDataUrl: string | null;
    attachmentName: string | null;
    attachmentContentType: string | null;
    isTurnedIn: boolean;
    readStudentIds: string[];
    isPinned: boolean;
    groupId: string;
    groupName: string;
  }>;
  students: LiveStudentSummary[];
  members: LiveMemberSummary[];
  leaderboard: {
    viewerRank: number | null;
    totalStudents: number;
    entries: LiveLeaderboardEntry[];
  };
  weakTopics: Array<{
    topicId: string;
    label: string;
    missRate: number;
    studentsAffected: number;
  }>;
  notifications: NotificationEvent[];
}

function average(values: number[]) {
  if (values.length === 0) {
    return 0;
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

async function getPrimaryGroup(supabase: SupabaseClient, groupId?: string) {
  const query = supabase.from("study_groups").select("id, name, created_by");
  const { data, error } = groupId
    ? await query.eq("id", groupId).limit(1)
    : await query.order("created_at", { ascending: true }).limit(1);

  if (error) {
    throw error;
  }

  const group = data?.[0] as PrimaryGroup | undefined;
  if (!group) {
    throw new Error("No study group found.");
  }

  return group;
}

export async function ensureLiveStudyContent(supabase: SupabaseClient, groupId?: string) {
  return getPrimaryGroup(supabase, groupId);
}

function toLiveQuestion(
  question: QuestionRow,
  optionRows: QuestionOptionRow[],
): PracticeQuestion {
  if (question.question_type === "multiple_choice") {
    return {
      id: question.id,
      type: "multiple_choice",
      topicId: question.topic_id,
      prompt: question.prompt,
      difficulty: question.difficulty,
      explanation: "This answer is checked against the saved correct option.",
      correctOptionId: question.correct_option_id ?? "",
      options: optionRows
        .filter((option) => option.question_id === question.id)
        .sort((left, right) => left.sort_order - right.sort_order)
        .map<QuestionOption>((option) => ({
          id: option.id,
          label: option.label,
          value: option.value,
        })),
    };
  }

  return {
    id: question.id,
    type: "free_text",
    topicId: question.topic_id,
    prompt: question.prompt,
    difficulty: question.difficulty,
    rubric: question.rubric ?? [],
    modelAnswer: question.correct_answer_text ?? "",
  };
}

function buildQuestionResultSummary(questionAttempt: QuestionAttemptRow) {
  const score = questionAttempt.auto_score ?? 0;
  const maxScore = questionAttempt.max_score ?? 0;
  return score >= maxScore ? "Correct answer." : "Needs review.";
}

function buildQuestionResultExplanation(
  question: PracticeQuestion | undefined,
  questionAttempt: QuestionAttemptRow,
) {
  const score = questionAttempt.auto_score ?? 0;
  const maxScore = questionAttempt.max_score ?? 0;
  const isCorrect = score >= maxScore;

  if (question?.type === "multiple_choice") {
    return isCorrect
      ? "This answer matches the saved correct option."
      : "This answer does not match the saved correct option.";
  }

  return isCorrect
    ? "This answer covers the expected reasoning and final answer."
    : "Add clearer reasoning and make the final answer more complete.";
}

function parseMaterialPinState(body: string): { materialId: string; isPinned: boolean } | null {
  try {
    const parsed = JSON.parse(body) as { kind?: string; materialId?: string; isPinned?: boolean };
    if (parsed.kind !== "material_pin" || typeof parsed.materialId !== "string") {
      return null;
    }

    return {
      materialId: parsed.materialId,
      isPinned: Boolean(parsed.isPinned),
    };
  } catch {
    return null;
  }
}

function parseHomeworkNotification(
  notification: Pick<NotificationRow, "id" | "group_id" | "body">,
  groupNameMap: Map<string, string>,
): LiveGroupState["homeworks"][number] | null {
  try {
    const parsed = JSON.parse(notification.body) as {
      kind?: string;
      title?: string;
      dueDate?: string;
      topicId?: string;
      attachmentType?: "text" | "image";
      attachmentText?: string | null;
      attachmentDataUrl?: string | null;
      attachmentName?: string | null;
      attachmentContentType?: string | null;
      isPinned?: boolean;
    };

    if (parsed.kind !== "homework" || typeof parsed.title !== "string" || !parsed.title.trim()) {
      return null;
    }

    return {
      id: notification.id,
      title: parsed.title,
      dueDate: typeof parsed.dueDate === "string" ? parsed.dueDate : "",
      topicId: typeof parsed.topicId === "string" ? parsed.topicId : "",
      attachmentType: parsed.attachmentType === "image" ? "image" : "text",
      attachmentText: typeof parsed.attachmentText === "string" ? parsed.attachmentText : null,
      attachmentDataUrl:
        typeof parsed.attachmentDataUrl === "string" ? parsed.attachmentDataUrl : null,
      attachmentName: typeof parsed.attachmentName === "string" ? parsed.attachmentName : null,
      attachmentContentType:
        typeof parsed.attachmentContentType === "string" ? parsed.attachmentContentType : null,
      isTurnedIn: true,
      readStudentIds: [],
      isPinned: Boolean(parsed.isPinned),
      groupId: notification.group_id,
      groupName: groupNameMap.get(notification.group_id) ?? "Study group",
    };
  } catch {
    return null;
  }
}

function parseScoreAdjustment(body: string) {
  try {
    const parsed = JSON.parse(body) as {
      kind?: string;
      memberId?: string;
      delta?: number;
    };

    if (parsed.kind !== "score_adjustment" || typeof parsed.memberId !== "string") {
      return null;
    }

    return {
      memberId: parsed.memberId,
      delta: typeof parsed.delta === "number" && Number.isFinite(parsed.delta) ? Math.round(parsed.delta) : 0,
    };
  } catch {
    return null;
  }
}

export async function getLiveGroupState(
  supabase: SupabaseClient,
  viewer: LiveStateViewer,
): Promise<LiveGroupState> {
  const group = await ensureLiveStudyContent(supabase, viewer.groupId);

  const [
    inviteCodeResult,
    groupCountResult,
    membershipResult,
    allMembershipsResult,
    allGroupsResult,
    userResult,
    authUsersResult,
    topicResult,
    practiceSetResult,
    questionResult,
    optionResult,
    materialResult,
    attemptResult,
    questionAttemptResult,
    masteryResult,
    notificationResult,
    globalAnnouncementResult,
  ] = await Promise.all([
    supabase.from("invite_codes").select("code").eq("group_id", group.id).order("created_at", { ascending: true }).limit(1),
    supabase.from("study_groups").select("id"),
    supabase.from("group_memberships").select("group_id, user_id, role, created_at").eq("group_id", group.id),
    supabase.from("group_memberships").select("group_id, user_id, role, created_at"),
    supabase.from("study_groups").select("id, name"),
    supabase.from("users").select("id, full_name, email, created_at"),
    supabase.auth.admin.listUsers({ page: 1, perPage: 500 }),
    supabase
      .from("topics")
      .select("id, title, description, color")
      .eq("group_id", group.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("practice_sets")
      .select("*")
      .eq("group_id", group.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("questions")
      .select("id, practice_set_id, topic_id, question_type, prompt, difficulty, rubric, correct_answer_text, correct_option_id, sort_order")
      .order("sort_order", { ascending: true }),
    supabase.from("question_options").select("id, question_id, label, value, sort_order").order("sort_order", { ascending: true }),
    supabase.from("materials").select("id, group_id, topic_id, title, format, ingestion_status, page_count, created_at, uploaded_by, storage_path").eq("group_id", group.id).order("created_at", { ascending: false }),
    supabase.from("attempts").select("id, practice_set_id, group_id, student_id, total_score, max_score, score_percent, submitted_at").eq("group_id", group.id).order("submitted_at", { ascending: false }),
    supabase.from("question_attempts").select("id, attempt_id, question_id, selected_option_id, text_answer, auto_score, max_score"),
    supabase.from("topic_mastery_snapshots").select("student_id, topic_id, mastery_score, weak_signal_count, snapshot_at").eq("group_id", group.id),
    supabase.from("notification_events").select("id, event_type, user_id, title, body, created_at").eq("group_id", group.id).order("created_at", { ascending: false }).limit(100),
    supabase
      .from("notification_events")
      .select("id, event_type, user_id, title, body, created_at")
      .eq("event_type", "streak_nudge")
      .eq("title", "Global announcement")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const errors = [
    inviteCodeResult.error,
    groupCountResult.error,
    membershipResult.error,
    allMembershipsResult.error,
    allGroupsResult.error,
    userResult.error,
    authUsersResult.error,
    topicResult.error,
    practiceSetResult.error,
    questionResult.error,
    optionResult.error,
    materialResult.error,
    attemptResult.error,
    questionAttemptResult.error,
    masteryResult.error,
    notificationResult.error,
    globalAnnouncementResult.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw errors[0];
  }

  const inviteCode = inviteCodeResult.data?.[0]?.code ?? null;
  const memberships = (membershipResult.data ?? []) as MembershipRow[];
  const allMemberships = (allMembershipsResult.data ?? []) as MembershipRow[];
  const allGroups = (allGroupsResult.data ?? []) as StudyGroupRow[];
  const users = (userResult.data ?? []) as UserRow[];
  const userMap = new Map(users.map((user) => [user.id, user]));
  const groupNameMap = new Map(allGroups.map((entry) => [entry.id, entry.name]));
  const authUserMap = new Map(
    (authUsersResult.data?.users ?? []).map((authUser) => [
      authUser.id,
      {
        hideLeaderboardName: Boolean(authUser.user_metadata?.hide_leaderboard_name),
        isBanned: Boolean(authUser.user_metadata?.is_banned),
        banReason:
          typeof authUser.user_metadata?.ban_reason === "string"
            ? authUser.user_metadata.ban_reason
            : "",
        bannedIp:
          typeof authUser.user_metadata?.banned_ip === "string"
            ? authUser.user_metadata.banned_ip
            : "",
        lastSeenIp:
          typeof authUser.user_metadata?.last_seen_ip === "string"
            ? authUser.user_metadata.last_seen_ip
            : "",
      },
    ]),
  );
  const practiceSets = (practiceSetResult.data ?? []) as PracticeSetRow[];
  const liveTopics = ((topicResult.data ?? []) as TopicRow[]).map<Topic>((topic) => ({
    id: topic.id,
    title: topic.title,
    description: topic.description ?? "",
    color: topic.color ?? "#5b7cfa",
  }));
  const practiceSetIdSet = new Set(practiceSets.map((practiceSet) => practiceSet.id));
  const questionRows = ((questionResult.data ?? []) as QuestionRow[]).filter((question) =>
    practiceSetIdSet.has(question.practice_set_id),
  );
  const optionRows = (optionResult.data ?? []) as QuestionOptionRow[];
  const materialRows = (materialResult.data ?? []) as MaterialRow[];
  const attempts = (attemptResult.data ?? []) as AttemptRow[];
  const questionAttempts = (questionAttemptResult.data ?? []) as QuestionAttemptRow[];
  const masterySnapshots = (masteryResult.data ?? []) as TopicMasteryRow[];
  const groupNotifications = (notificationResult.data ?? []) as NotificationRow[];
  const globalAnnouncements = (globalAnnouncementResult.data ?? []) as NotificationRow[];
  const notifications = [...groupNotifications, ...globalAnnouncements]
    .filter(
      (notification, index, array) =>
        array.findIndex((entry) => entry.id === notification.id) === index,
    )
    .sort((left, right) => right.created_at.localeCompare(left.created_at));
  const scoreAdjustments = new Map<string, number>();
  for (const notification of notifications) {
    const adjustment = parseScoreAdjustment(notification.body);
    if (!adjustment) {
      continue;
    }

    scoreAdjustments.set(
      adjustment.memberId,
      (scoreAdjustments.get(adjustment.memberId) ?? 0) + adjustment.delta,
    );
  }
  const viewerGroupIds = allMemberships
    .filter((membership) => membership.user_id === viewer.id)
    .map((membership) => membership.group_id);
  const homeworkNotificationQuery =
    viewer.role === "student"
      ? supabase
          .from("notification_events")
          .select("id, group_id, event_type, user_id, title, body, created_at")
          .in("group_id", viewerGroupIds.length > 0 ? viewerGroupIds : [group.id])
          .order("created_at", { ascending: false })
          .limit(300)
      : supabase
          .from("notification_events")
          .select("id, group_id, event_type, user_id, title, body, created_at")
          .eq("group_id", group.id)
          .order("created_at", { ascending: false })
          .limit(300);
  const homeworkNotificationResult = await homeworkNotificationQuery;

  if (homeworkNotificationResult.error) {
    throw homeworkNotificationResult.error;
  }

  const homeworkNotifications = (homeworkNotificationResult.data ?? []) as NotificationRow[];

  const topicMap = new Map(liveTopics.map((topic) => [topic.id, topic]));
  const attemptMap = new Map(attempts.map((attempt) => [attempt.id, attempt]));
  const questionMap = new Map(questionRows.map((question) => [question.id, question]));

  const questionOptionsByQuestionId = new Map<string, QuestionOptionRow[]>();
  for (const option of optionRows) {
    const current = questionOptionsByQuestionId.get(option.question_id) ?? [];
    current.push(option);
    questionOptionsByQuestionId.set(option.question_id, current);
  }

  const practiceSetSummaries = practiceSets.map((practiceSet) => {
    const practiceSetQuestions = questionRows
      .filter((question) => question.practice_set_id === practiceSet.id)
      .map((question) => toLiveQuestion(question, questionOptionsByQuestionId.get(question.id) ?? []));

    return {
      id: practiceSet.id,
      title: practiceSet.title,
      description: practiceSet.description ?? "",
      publishedAt: practiceSet.published_at,
      isStarted: Boolean(practiceSet.published_at),
      attemptCount: attempts.filter((attempt) => attempt.practice_set_id === practiceSet.id).length,
      viewerAttemptCount: attempts.filter(
        (attempt) => attempt.practice_set_id === practiceSet.id && attempt.student_id === viewer.id,
      ).length,
      questionLimit: practiceSet.question_limit ?? 0,
      attemptLimit: practiceSet.attempt_limit ?? 0,
      testMode: practiceSet.test_mode ?? "test",
      assignedStudentCount: memberships.filter((membership) => membership.role === "student").length,
      questions: practiceSetQuestions,
    };
  });
  const liveQuestionById = new Map(
    practiceSetSummaries.flatMap((practiceSet) => practiceSet.questions).map((question) => [question.id, question]),
  );
  const visiblePracticeSets =
    viewer.role === "admin"
      ? practiceSetSummaries
      : practiceSetSummaries.filter((practiceSet) => practiceSet.isStarted);
  const currentPracticeSet = visiblePracticeSets[0] ?? null;

  const weakTopicStudentMap = new Map<string, Set<string>>();
  for (const questionAttempt of questionAttempts) {
    if ((questionAttempt.auto_score ?? 0) >= (questionAttempt.max_score ?? 0)) {
      continue;
    }

    const attempt = attemptMap.get(questionAttempt.attempt_id);
    const topicId = questionMap.get(questionAttempt.question_id)?.topic_id;
    if (!attempt || !topicId) {
      continue;
    }

    if (!weakTopicStudentMap.has(topicId)) {
      weakTopicStudentMap.set(topicId, new Set<string>());
    }

    weakTopicStudentMap.get(topicId)?.add(attempt.student_id);
  }

  const studentMembers = memberships.filter((membership) => membership.role === "student");
  const studentCount = studentMembers.length;

  const weakTopics = liveTopics.map((topic) => {
    const affectedStudents = weakTopicStudentMap.get(topic.id) ?? new Set<string>();
    return {
      topicId: topic.id,
      label: topic.title,
      studentsAffected: affectedStudents.size,
      missRate: studentCount === 0 ? 0 : Math.round((affectedStudents.size / studentCount) * 100),
    };
  });

  const studentSummaries = memberships
    .filter((membership) => membership.role === "student")
    .map<LiveStudentSummary>((membership) => {
      const studentAttempts = attempts.filter((attempt) => attempt.student_id === membership.user_id);
      const attemptIds = new Set(studentAttempts.map((attempt) => attempt.id));
      const studentQuestionAttempts = questionAttempts.filter((questionAttempt) => attemptIds.has(questionAttempt.attempt_id));
      const weakTopicLabels = [...new Set(
        studentQuestionAttempts
          .filter((questionAttempt) => (questionAttempt.auto_score ?? 0) < (questionAttempt.max_score ?? 0))
          .map((questionAttempt) => questionMap.get(questionAttempt.question_id)?.topic_id)
          .filter((topicId): topicId is string => Boolean(topicId)),
      )]
        .map((topicId) => topicMap.get(topicId)?.title ?? topicId)
        .slice(0, 3);

      const topicBreakdown = liveTopics.map((topic) => {
        const relevantQuestions = studentQuestionAttempts.filter(
          (questionAttempt) => questionMap.get(questionAttempt.question_id)?.topic_id === topic.id,
        );
        const answered = relevantQuestions.length;
        const errors = relevantQuestions.filter(
          (questionAttempt) => (questionAttempt.auto_score ?? 0) < (questionAttempt.max_score ?? 0),
        ).length;
        const earned = relevantQuestions.reduce((sum, questionAttempt) => sum + (questionAttempt.auto_score ?? 0), 0);
        const possible = relevantQuestions.reduce((sum, questionAttempt) => sum + (questionAttempt.max_score ?? 0), 0);

        return {
          topicId: topic.id,
          label: topic.title,
          answered,
          errors,
          accuracy: possible === 0 ? 0 : Math.round((earned / possible) * 100),
        };
      });

      const recentAttempts = studentAttempts.slice(0, 5).map((attempt) => ({
        id: attempt.id,
        scorePercent: Math.round(attempt.score_percent ?? 0),
        submittedAt: attempt.submitted_at,
        errors: studentQuestionAttempts.filter(
          (questionAttempt) =>
            questionAttempt.attempt_id === attempt.id &&
            (questionAttempt.auto_score ?? 0) < (questionAttempt.max_score ?? 0),
        ).length,
      }));
      const attemptHistory = studentAttempts.slice(0, 20).map((attempt) => {
        const practiceSet = practiceSets.find((entry) => entry.id === attempt.practice_set_id);
        const questionsForAttempt = studentQuestionAttempts
          .filter((questionAttempt) => questionAttempt.attempt_id === attempt.id)
          .map((questionAttempt) => {
            const question = liveQuestionById.get(questionAttempt.question_id);
            const selectedOption =
              question?.type === "multiple_choice"
                ? question.options.find((option) => option.id === questionAttempt.selected_option_id)
                : null;
            const correctOption =
              question?.type === "multiple_choice"
                ? question.options.find((option) => option.id === question.correctOptionId)
                : null;

            return {
              questionId: questionAttempt.question_id,
              prompt: question?.prompt ?? "Question",
              questionType: question?.type ?? "free_text",
              studentAnswer:
                question?.type === "multiple_choice"
                  ? selectedOption?.value ?? selectedOption?.label ?? "No answer"
                  : questionAttempt.text_answer?.trim() || "No answer",
              correctAnswer:
                question?.type === "multiple_choice"
                  ? correctOption?.value ?? correctOption?.label ?? "No saved correct answer"
                  : question?.modelAnswer?.trim() || "No saved correct answer",
              score: questionAttempt.auto_score ?? 0,
              maxScore: questionAttempt.max_score ?? 0,
              summary: buildQuestionResultSummary(questionAttempt),
              explanation: buildQuestionResultExplanation(question, questionAttempt),
            };
          });

        return {
          id: attempt.id,
          practiceSetId: attempt.practice_set_id,
          practiceSetTitle: practiceSet?.title ?? "Test",
          submittedAt: attempt.submitted_at,
          totalScore: attempt.total_score ?? 0,
          maxScore: attempt.max_score ?? 0,
          scorePercent: Math.round(attempt.score_percent ?? 0),
          questions: questionsForAttempt,
        };
      });
      const totalScore = studentAttempts.reduce((sum, attempt) => sum + (attempt.total_score ?? 0), 0);
      const totalPossibleScore = studentAttempts.reduce((sum, attempt) => sum + (attempt.max_score ?? 0), 0);
      const manualScoreAdjustment = scoreAdjustments.get(membership.user_id) ?? 0;

      return {
        id: membership.user_id,
        name: userMap.get(membership.user_id)?.full_name ?? "Student",
        email: userMap.get(membership.user_id)?.email ?? "No email",
        role: membership.role,
        joinedAt: userMap.get(membership.user_id)?.created_at ?? "",
        hideLeaderboardName: authUserMap.get(membership.user_id)?.hideLeaderboardName ?? false,
        attemptsCount: studentAttempts.length,
        averageScore: average(studentAttempts.map((attempt) => Math.round(attempt.score_percent ?? 0))),
        latestScore: studentAttempts[0] ? Math.round(studentAttempts[0].score_percent ?? 0) : null,
        totalErrors: studentQuestionAttempts.filter(
          (questionAttempt) => (questionAttempt.auto_score ?? 0) < (questionAttempt.max_score ?? 0),
        ).length,
        totalScore,
        totalPossibleScore,
        manualScoreAdjustment,
        lastSubmittedAt: studentAttempts[0]?.submitted_at ?? null,
        weakTopicLabels,
        topicBreakdown,
        recentAttempts,
        attemptHistory,
      };
    });

  const rankedStudents = [...studentSummaries].sort((left, right) => {
    const leftTotalScore = left.totalScore + left.manualScoreAdjustment;
    const rightTotalScore = right.totalScore + right.manualScoreAdjustment;

    if (rightTotalScore !== leftTotalScore) {
      return rightTotalScore - leftTotalScore;
    }

    if ((right.latestScore ?? -1) !== (left.latestScore ?? -1)) {
      return (right.latestScore ?? -1) - (left.latestScore ?? -1);
    }

    if (right.attemptsCount !== left.attemptsCount) {
      return right.attemptsCount - left.attemptsCount;
    }

    return left.joinedAt.localeCompare(right.joinedAt);
  });

  const viewerRank =
    viewer.role === "student"
      ? (() => {
          const index = rankedStudents.findIndex((student) => student.id === viewer.id);
          return index >= 0 ? index + 1 : null;
        })()
      : null;

  const leaderboardEntries = rankedStudents
    .slice(0, 10)
    .map<LiveLeaderboardEntry>((student, index) => {
      const canRevealIdentity =
        viewer.role === "admin" || student.id === viewer.id || !student.hideLeaderboardName;

      return {
        id: student.id,
        rank: index + 1,
        displayName: canRevealIdentity ? student.name : "----",
        realName: canRevealIdentity ? student.name : null,
        email: canRevealIdentity ? student.email : null,
        joinedAt: canRevealIdentity ? student.joinedAt : null,
        isNameHidden: student.hideLeaderboardName,
        totalScore: student.totalScore + student.manualScoreAdjustment,
        totalPossibleScore: student.totalPossibleScore,
        averageScore: student.averageScore,
        latestScore: student.latestScore,
        attemptsCount: student.attemptsCount,
        totalErrors: student.totalErrors,
        lastSubmittedAt: student.lastSubmittedAt,
        weakTopicLabels: student.weakTopicLabels,
      };
    });

  const viewerGroups = allMemberships
    .filter((membership) => membership.user_id === viewer.id)
    .map((membership) => ({
      id: membership.group_id,
      name: groupNameMap.get(membership.group_id) ?? "Study group",
      role: membership.role,
      isActive: membership.group_id === viewer.groupId,
    }))
    .sort((left, right) => Number(right.isActive) - Number(left.isActive) || left.name.localeCompare(right.name));

  const memberSummaries = memberships
    .map<LiveMemberSummary>((membership) => {
      const user = userMap.get(membership.user_id);
      const studentSummary = studentSummaries.find((entry) => entry.id === membership.user_id);
      const groups = allMemberships
        .filter((entry) => entry.user_id === membership.user_id)
        .map((entry) => ({
          groupId: entry.group_id,
          groupName: groupNameMap.get(entry.group_id) ?? "Study group",
          role: entry.role,
        }))
        .sort((left, right) => left.groupName.localeCompare(right.groupName));

      return {
        id: membership.user_id,
        name: user?.full_name ?? "Member",
        email: user?.email ?? "No email",
        role: membership.role,
        joinedAt: user?.created_at ?? membership.created_at,
        hideIdentity: authUserMap.get(membership.user_id)?.hideLeaderboardName ?? false,
        isBanned: authUserMap.get(membership.user_id)?.isBanned ?? false,
        banReason: authUserMap.get(membership.user_id)?.banReason ?? "",
        bannedIp: authUserMap.get(membership.user_id)?.bannedIp ?? "",
        lastSeenIp: authUserMap.get(membership.user_id)?.lastSeenIp ?? "",
        manualScoreAdjustment: scoreAdjustments.get(membership.user_id) ?? 0,
        attemptHistory: studentSummary?.attemptHistory ?? [],
        groups,
      };
    })
    .sort((left, right) => {
      if (left.role !== right.role) {
        return left.role === "admin" ? -1 : 1;
      }

      return left.name.localeCompare(right.name);
    });

  const liveNotifications = notifications.map<NotificationEvent & { userId?: string | null }>((notification) => ({
    id: notification.id,
    type: notification.event_type,
    title: notification.title,
    body: notification.body,
    createdAt: notification.created_at,
    userId: notification.user_id,
  }));

  const materialPinState = new Map<string, boolean>();
  for (const notification of notifications) {
    const pinState = parseMaterialPinState(notification.body);
    if (pinState && !materialPinState.has(pinState.materialId)) {
      materialPinState.set(pinState.materialId, pinState.isPinned);
    }
  }

  const liveMaterials = materialRows.map((material) => ({
    id: material.id,
    groupId: material.group_id,
    topicId: material.topic_id ?? "",
    title: material.title,
    format: material.format,
    status: material.ingestion_status,
    pages: material.page_count ?? 1,
    uploadedAt: material.created_at,
    uploadedBy: material.uploaded_by,
    storagePath: material.storage_path,
    isPinned: materialPinState.get(material.id) ?? false,
  }));

  // Favor saved mastery snapshots when they exist.
  for (const student of studentSummaries) {
    const relevantSnapshots = masterySnapshots.filter((snapshot) => snapshot.student_id === student.id);
    if (relevantSnapshots.length === 0) {
      continue;
    }

    student.topicBreakdown = student.topicBreakdown.map((topicEntry) => {
      const snapshots = relevantSnapshots
        .filter((snapshot) => snapshot.topic_id === topicEntry.topicId)
        .sort((left, right) => right.snapshot_at.localeCompare(left.snapshot_at));

      return snapshots[0]
        ? {
            ...topicEntry,
            accuracy: Math.round(snapshots[0].mastery_score),
          }
        : topicEntry;
    });
  }

  const visibleStudents = studentSummaries;

  const visibleWeakTopics =
    viewer.role === "admin"
      ? weakTopics
      : (visibleStudents[0]?.topicBreakdown ?? []).map((topicEntry) => ({
          topicId: topicEntry.topicId,
          label: topicEntry.label,
          studentsAffected: topicEntry.errors > 0 ? 1 : 0,
          missRate: topicEntry.answered === 0 ? 0 : Math.max(0, 100 - topicEntry.accuracy),
        }));

  const visibleNotifications =
    viewer.role === "admin"
      ? liveNotifications
      : liveNotifications.filter((notification) => !notification.userId || notification.userId === viewer.id);

  const visibleMaterials =
    viewer.role === "admin"
      ? liveMaterials
      : liveMaterials.filter((material) => material.status === "ready");
  const visibleHomeworks = homeworkNotifications
    .map((notification) => parseHomeworkNotification(notification, groupNameMap))
    .filter(
      (
        homework,
      ): homework is NonNullable<ReturnType<typeof parseHomeworkNotification>> => Boolean(homework),
    );

  return {
    viewer,
    groups: viewerGroups,
    group: {
      id: group.id,
      name: group.name,
      inviteCode: viewer.role === "admin" ? inviteCode : null,
      memberCount: memberships.length,
      studentCount,
      liveGroupCount: groupCountResult.data?.length ?? 1,
    },
    topics: liveTopics,
    currentPracticeSet,
    practiceSets: visiblePracticeSets,
    materials: visibleMaterials,
    homeworks: visibleHomeworks,
    students: visibleStudents,
    members: viewer.role === "admin" ? memberSummaries : [],
    leaderboard: {
      viewerRank,
      totalStudents: studentSummaries.length,
      entries: leaderboardEntries,
    },
    weakTopics: visibleWeakTopics,
    notifications: visibleNotifications,
  };
}
