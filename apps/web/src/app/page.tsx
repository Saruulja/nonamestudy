"use client";
/* eslint-disable react-hooks/set-state-in-effect, react-hooks/exhaustive-deps, react/no-unescaped-entities */

import Image from "next/image";
import katex from "katex";
import {
  type AttemptEvaluation,
  type Material,
  type PracticeQuestion,
  type SubmissionAnswer,
  type Topic,
} from "@nonamestudy/core";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";

import { getPublicSupabaseEnv } from "../lib/env";
import { getBrowserSupabaseClient } from "../lib/supabase-browser";

type SurfaceTab =
  | "welcome"
  | "student"
  | "materials"
  | "homeworks"
  | "coming-soon"
  | "events"
  | "students"
  | "leaderboard"
  | "admin"
  | "bans"
  | "members"
  | "ops"
  | "settings";
type AuthMode = "signIn" | "signUp";
type ThemeMode = "light" | "dark";
type GroupStatus = "draft" | "coming_soon" | "live";
type CategoryCreateTarget =
  | { kind: "material-upload" }
  | { kind: "material-edit"; materialId: string }
  | { kind: "homework" }
  | { kind: "new-question" }
  | { kind: "question-edit"; questionId: string };

interface ViewerSummary {
  id: string;
  fullName: string;
  email: string;
  role: "admin" | "student";
  groupId: string;
  hideLeaderboardName: boolean;
  twoFactorEnabled: boolean;
}

interface LiveBootstrapStatus {
  connected: boolean;
  groupCount: number;
  firstGroupName: string | null;
  firstInviteCode: string | null;
  membershipCount: number;
  error: string | null;
}

interface LiveStudentSummary {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin";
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

interface LiveLeaderboardEntry {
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

interface LiveMemberSummary {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin";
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
    role: "student" | "admin";
  }>;
}

interface LiveGroupState {
  viewer: ViewerSummary;
  groups: Array<{
    id: string;
    name: string;
    role: "student" | "admin";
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
  materials: Material[];
  homeworks: HomeworkItem[];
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
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    createdAt: string;
  }>;
}

interface AuthVerificationState {
  mode: "signup" | "twoFactor";
  email: string;
  inviteCode: string;
}

interface TwoFactorConfirmationState {
  nextEnabled: boolean;
}

interface ComingSoonGroup {
  id: string;
  name: string;
  status: GroupStatus;
  memberCount: number;
  studentCount: number;
  viewerRole: "admin" | "student" | null;
  applicationStatus: "pending" | "accepted" | "refused" | null;
  ongoingEventTitle: string | null;
  applications: Array<{
    id: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    status: "pending" | "accepted" | "refused";
    createdAt: string;
  }>;
}

interface ContactInfo {
  email: string;
  phone: string;
  facebook: string;
}

interface SitePolicy {
  title: string;
  text: string;
  version: string;
  updatedAt: string;
  viewerAccepted: boolean;
}

interface PolicyUpdateConfirmationState {
  title: string;
  text: string;
}

interface BannedState {
  message: string;
}

interface StudyEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  status: "draft" | "ongoing" | "ended";
  firstPrize: string;
  secondPrize: string;
  thirdPrize: string;
  description: string;
}

interface MaterialIngestionResult {
  id: string;
  title: string;
  status: string;
  chunks: number;
  error?: string;
}

interface MaterialPreviewState {
  title: string;
  kind: "loading" | "image" | "text" | "pdf" | "unsupported" | "error";
  contentType: string;
  objectUrl: string | null;
  text: string | null;
  error: string | null;
}

interface DeleteConfirmationState {
  materialId: string;
  title: string;
  step: 1 | 2;
}

interface RoleChangeVerificationState {
  memberId: string;
  memberName: string;
  nextRole: "admin" | "student";
}

interface GroupDeleteConfirmationState {
  groupId: string;
  groupName: string;
}

interface GroupStatusConfirmationState {
  groupId: string;
  groupName: string;
  nextStatus: GroupStatus;
}

interface CategoryDeleteConfirmationState {
  topicId: string;
  topicTitle: string;
  surface: "materials" | "questions" | "homework";
}

interface PracticeSetDeleteConfirmationState {
  practiceSetId: string;
  practiceSetTitle: string;
}

interface PracticeSetStartConfirmationState {
  practiceSetId: string;
  practiceSetTitle: string;
}

interface PracticeSetCreateConfirmationState {
  title: string;
}

interface StudentParticipateConfirmationState {
  practiceSetId: string;
  practiceSetTitle: string;
}

interface StudentSubmitConfirmationState {
  practiceSetId: string;
  practiceSetTitle: string;
}

interface NotificationDeleteConfirmationState {
  mode: "single" | "all";
  notificationId?: string;
  title: string;
}

interface EventActionConfirmationState {
  mode: "start" | "end" | "delete" | "save";
  eventId?: string;
  title: string;
}

interface PracticeSetDraft {
  title: string;
  questionLimit: string;
  attemptLimit: string;
  testMode: "test" | "free_answer" | "mock_test";
}

interface QuestionDraft {
  topicId: string;
  difficulty: "foundation" | "core" | "stretch";
  type: "multiple_choice" | "free_text";
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOptionIndex: string;
  rubricText: string;
  modelAnswer: string;
}

interface QuestionDeleteConfirmationState {
  questionId: string;
  prompt: string;
}

interface AttemptDeleteConfirmationState {
  attemptId: string;
  title: string;
}

interface ScoreAdjustmentConfirmationState {
  memberId: string;
  memberName: string;
  mode: "add" | "minus" | "reset";
  delta?: number;
}

interface HomeworkItem {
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
}

interface PersistedHomeworkPayload {
  kind: "homework";
  title: string;
  dueDate: string;
  topicId: string;
  attachmentType: "text" | "image";
  attachmentText: string | null;
  attachmentDataUrl: string | null;
  attachmentName: string | null;
  attachmentContentType: string | null;
  isPinned?: boolean;
}

interface PersistedStudyEventPayload {
  kind: "event";
  title: string;
  startsAt: string;
  endsAt: string;
  status: "draft" | "ongoing" | "ended";
  firstPrize: string;
  secondPrize: string;
  thirdPrize: string;
  description: string;
}

interface DailyPlanItem {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
}

const publicSupabaseEnv = getPublicSupabaseEnv();
const pendingGoogleInviteStorageKey = "nonamestudy-pending-google-invite";
const activeGroupStorageKey = "nonamestudy-active-group-id";
const themeModeStorageKey = "nonamestudy-theme-mode";
const homeworkStorageKey = "nonamestudy-homeworks";
const contactInfoStorageKey = "nonamestudy-contact-info";
const eventsStorageKey = "nonamestudy-events";
const dailyPlansStorageKey = "nonamestudy-daily-plans";
const readNotificationsStorageKey = "nonamestudy-read-notifications";
const deletedNotificationsStorageKey = "nonamestudy-deleted-notifications";
const ownerEmail = "zavhaasaruul@gmail.com";

function isOwnerEmail(email?: string | null) {
  return email?.trim().toLowerCase() === ownerEmail;
}

function getNotificationKind(body: string) {
  try {
    const parsed = JSON.parse(body) as { kind?: string };
    return parsed.kind ?? "";
  } catch {
    return "";
  }
}

function parseNotificationPayload(body: string) {
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function getNotificationDisplayTitle(notification: { title: string; body: string }) {
  const parsed = parseNotificationPayload(notification.body);

  if (parsed?.kind === "announcement" && typeof parsed.topic === "string" && parsed.topic.trim()) {
    return parsed.topic;
  }

  if (parsed?.kind === "site_policy" && typeof parsed.title === "string" && parsed.title.trim()) {
    return parsed.title;
  }

  if (parsed?.kind === "event" && typeof parsed.title === "string" && parsed.title.trim()) {
    return parsed.title;
  }

  return notification.title;
}

function getNotificationDisplayBody(notification: { body: string }) {
  const parsed = parseNotificationPayload(notification.body);

  if (parsed?.kind === "announcement" && typeof parsed.text === "string") {
    return parsed.text;
  }

  if (parsed?.kind === "site_policy" && typeof parsed.text === "string") {
    return parsed.text;
  }

  if (parsed?.kind === "event" && typeof parsed.description === "string") {
    return parsed.description;
  }

  if (parsed?.kind === "group_status" && typeof parsed.status === "string") {
    return `This group is now ${parsed.status.replaceAll("_", " ")}.`;
  }

  return notification.body;
}

function formatNotificationTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unknown time";
  }

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getGroupStatusLabel(status: GroupStatus) {
  if (status === "live") {
    return "Live";
  }

  if (status === "draft") {
    return "Draft";
  }

  return "Coming soon";
}

function getGroupStatusPillTone(status: GroupStatus) {
  if (status === "live") {
    return "bg-emerald-100 text-emerald-800";
  }

  if (status === "draft") {
    return "bg-slate-100 text-slate-700";
  }

  return "bg-[#edf1ff] text-[#3d58c8]";
}

function formatDate(value: string | null) {
  if (!value) {
    return "No submissions yet";
  }

  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function timeValueToMinutes(value: string) {
  const [hoursText, minutesText] = value.split(":");
  const hours = Number(hoursText);
  const minutes = Number(minutesText);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null;
  }

  return hours * 60 + minutes;
}

function compareDailyPlans(left: DailyPlanItem, right: DailyPlanItem) {
  return (timeValueToMinutes(left.startTime) ?? 0) - (timeValueToMinutes(right.startTime) ?? 0);
}

function formatDailyPlanWindow(plan: DailyPlanItem) {
  return `${plan.startTime} - ${plan.endTime}`;
}

function renderTextWithFormulas(text: string) {
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g);

  return parts.map((part, index) => {
    if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
      const formula = part.slice(2, -2).trim();
      const html = katex.renderToString(formula, { displayMode: true, throwOnError: false });
      return (
        <div
          key={`math-block-${index}`}
          className="my-2 overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      const formula = part.slice(1, -1).trim();
      const html = katex.renderToString(formula, { displayMode: false, throwOnError: false });
      return (
        <span
          key={`math-inline-${index}`}
          className="inline-block align-middle"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }

    return <span key={`text-${index}`}>{part}</span>;
  });
}

function formatJoinedDate(value: string | null) {
  if (!value) {
    return "Not available";
  }

  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getTimeGreeting(value: Date | null) {
  if (!value) {
    return "Good day";
  }

  const hour = value.getHours();

  if (hour < 12) {
    return "Good morning";
  }

  if (hour < 18) {
    return "Good afternoon";
  }

  return "Good evening";
}

function formatSecondScreenDateTime(value: Date | null) {
  if (!value) {
    return "Loading local time";
  }

  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function formatHomeworkDueDate(value: string) {
  if (!value) {
    return "No due date";
  }

  return new Date(`${value}T00:00:00`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getHomeworkDaysLeft(value: string) {
  if (!value) {
    return null;
  }

  const dueDate = new Date(`${value}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.ceil((dueDate.getTime() - today.getTime()) / 86_400_000);
}

function formatHomeworkTimeLeft(value: string) {
  const daysLeft = getHomeworkDaysLeft(value);
  if (daysLeft === null) {
    return "No due date";
  }

  if (daysLeft < 0) {
    return "Past due";
  }

  if (daysLeft === 0) {
    return "Due today";
  }

  if (daysLeft === 1) {
    return "1 day left";
  }

  return `${daysLeft} days left`;
}

function getProfileInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return initials || "NS";
}

function getStudentVisibilityLabel(
  student: { name: string; hideLeaderboardName: boolean; id: string },
  viewer: ViewerSummary | null,
) {
  const isSelf = viewer?.id === student.id;
  const canReveal = viewer?.role === "admin" || isSelf || !student.hideLeaderboardName;

  return {
    displayName: canReveal ? student.name : "Hidden student",
    isHiddenForViewer: !canReveal,
  };
}

function getStatusTone(status: Material["status"]) {
  if (status === "ready") {
    return "bg-emerald-100 text-emerald-800";
  }

  if (status === "processing") {
    return "bg-amber-100 text-amber-800";
  }

  return "bg-rose-100 text-rose-800";
}

function getMaterialFormatLabel(material: Pick<Material, "format" | "title">) {
  if (material.format === "text" || material.title.toLowerCase().endsWith(".txt")) {
    return "TEXT";
  }

  return material.format.toUpperCase();
}

function sortPinnedFirst<T extends { isPinned: boolean; title: string }>(items: T[]) {
  return [...items].sort((first, second) => {
    if (first.isPinned !== second.isPinned) {
      return first.isPinned ? -1 : 1;
    }

    return first.title.localeCompare(second.title);
  });
}

function getPracticeSetModeLabel(testMode: "test" | "free_answer" | "mock_test") {
  if (testMode === "free_answer") {
    return "Free answer";
  }

  if (testMode === "mock_test") {
    return "Mock test";
  }

  return "Test";
}

function parsePersistedHomework(
  notification: {
    id: string;
    groupId?: string;
    groupName?: string;
    title: string;
    body: string;
  },
  fallbackGroup?: { id: string; name: string },
): HomeworkItem | null {
  try {
    const parsed = JSON.parse(notification.body) as Partial<PersistedHomeworkPayload>;

    if (parsed.kind !== "homework" || !parsed.title) {
      return null;
    }

    return {
      id: notification.id,
      title: parsed.title,
      dueDate: parsed.dueDate ?? "",
      topicId: parsed.topicId ?? "",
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
      groupId: notification.groupId ?? fallbackGroup?.id ?? "",
      groupName: notification.groupName ?? fallbackGroup?.name ?? "Study group",
    };
  } catch {
    return null;
  }
}

function parsePersistedStudyEvent(notification: {
  id: string;
  title: string;
  body: string;
}): StudyEvent | null {
  try {
    const parsed = JSON.parse(notification.body) as Partial<PersistedStudyEventPayload>;

    if (parsed.kind !== "event" || !parsed.title) {
      return null;
    }

    return {
      id: notification.id,
      title: parsed.title,
      startsAt: parsed.startsAt ?? "",
      endsAt: parsed.endsAt ?? "",
      status:
        parsed.status === "ongoing" || parsed.status === "ended" ? parsed.status : "draft",
      firstPrize: parsed.firstPrize ?? "5000 MNT",
      secondPrize: parsed.secondPrize ?? "3000 MNT",
      thirdPrize: parsed.thirdPrize ?? "1000 MNT",
      description: parsed.description ?? "Top students this week receive rewards.",
    };
  } catch {
    return null;
  }
}

function ThemeSwitch({
  themeMode,
  onToggle,
}: {
  themeMode: ThemeMode;
  onToggle: () => void;
}) {
  const isDark = themeMode === "dark";

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`inline-flex h-8 w-[3.25rem] items-center rounded-full border border-black/10 px-1 transition ${
        isDark ? "bg-[#1a1b1f]" : "bg-[#eef1f6]"
      }`}
      aria-pressed={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Dark mode" : "Light mode"}
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full bg-white text-[11px] shadow-sm transition-transform ${
          isDark ? "translate-x-[1.05rem]" : "translate-x-0"
        }`}
      >
        {isDark ? "D" : "L"}
      </span>
    </button>
  );
}

function buildPracticeSetDrafts(
  practiceSets: LiveGroupState["practiceSets"],
): Record<string, PracticeSetDraft> {
  return Object.fromEntries(
    practiceSets.map((practiceSet) => [
      practiceSet.id,
      {
        title: practiceSet.title,
        questionLimit: String(practiceSet.questionLimit),
        attemptLimit: String(practiceSet.attemptLimit),
        testMode: practiceSet.testMode,
      },
    ]),
  );
}

function buildQuestionDraft(
  question?: PracticeQuestion,
  defaultTopicId = "",
): QuestionDraft {
  if (!question) {
    return {
      topicId: defaultTopicId,
      difficulty: "core",
      type: "multiple_choice",
      prompt: "",
      optionA: "",
      optionB: "",
      optionC: "",
      optionD: "",
      correctOptionIndex: "0",
      rubricText: "",
      modelAnswer: "",
    };
  }

  if (question.type === "multiple_choice") {
    return {
      topicId: question.topicId,
      difficulty: question.difficulty,
      type: "multiple_choice",
      prompt: question.prompt,
      optionA: question.options[0]?.value ?? "",
      optionB: question.options[1]?.value ?? "",
      optionC: question.options[2]?.value ?? "",
      optionD: question.options[3]?.value ?? "",
      correctOptionIndex: String(
        Math.max(
          0,
          question.options.findIndex((option) => option.id === question.correctOptionId),
        ),
      ),
      rubricText: "",
      modelAnswer: "",
    };
  }

  return {
    topicId: question.topicId,
    difficulty: question.difficulty,
    type: "free_text",
    prompt: question.prompt,
    optionA: "",
    optionB: "",
    optionC: "",
    optionD: "",
    correctOptionIndex: "0",
    rubricText: question.rubric.join("\n"),
    modelAnswer: question.modelAnswer,
  };
}

function buildQuestionDrafts(
  practiceSets: LiveGroupState["practiceSets"],
): Record<string, QuestionDraft> {
  return Object.fromEntries(
    practiceSets.flatMap((practiceSet) =>
      practiceSet.questions.map((question) => [question.id, buildQuestionDraft(question)]),
    ),
  );
}

function getVisibleQuestionsForPracticeSet(
  practiceSet: LiveGroupState["practiceSets"][number] | null,
) {
  if (!practiceSet) {
    return [] as PracticeQuestion[];
  }

  const typedQuestions =
    practiceSet.testMode === "free_answer"
      ? practiceSet.questions.filter((question) => question.type === "free_text")
      : practiceSet.questions;

  if (practiceSet.questionLimit <= 0) {
    return typedQuestions;
  }

  return typedQuestions.slice(0, practiceSet.questionLimit);
}

export default function Home() {
  const [surface, setSurface] = useState<SurfaceTab>("welcome");
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("signIn");
  const [authFullName, setAuthFullName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [authInviteCode, setAuthInviteCode] = useState("");
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authVerification, setAuthVerification] = useState<AuthVerificationState | null>(null);
  const [authVerificationCode, setAuthVerificationCode] = useState("");
  const [isVerifyingAuthCode, setIsVerifyingAuthCode] = useState(false);
  const [isResendingAuthCode, setIsResendingAuthCode] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [settingsFullName, setSettingsFullName] = useState("");
  const [hideLeaderboardName, setHideLeaderboardName] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [twoFactorConfirmation, setTwoFactorConfirmation] =
    useState<TwoFactorConfirmationState | null>(null);
  const [isSavingTwoFactor, setIsSavingTwoFactor] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [answerState, setAnswerState] = useState<Record<string, SubmissionAnswer>>({});
  const [evaluation, setEvaluation] = useState<AttemptEvaluation | null>(null);
  const [selectedPracticeSetId, setSelectedPracticeSetId] = useState<string>("");
  const [joinCode, setJoinCode] = useState("");
  const [joinResult, setJoinResult] = useState<string | null>(null);
  const [liveState, setLiveState] = useState<LiveGroupState | null>(null);
  const [comingSoonGroups, setComingSoonGroups] = useState<ComingSoonGroup[]>([]);
  const [comingSoonMessage, setComingSoonMessage] = useState<string | null>(null);
  const [groupStatusFilter, setGroupStatusFilter] =
    useState<"all" | GroupStatus>("all");
  const [applicationStatusFilter, setApplicationStatusFilter] =
    useState<"all" | "pending" | "accepted" | "refused">("all");
  const [actingGroupApplicationId, setActingGroupApplicationId] = useState<string | null>(null);
  const [actingComingSoonGroupId, setActingComingSoonGroupId] = useState<string | null>(null);
  const [liveBootstrap, setLiveBootstrap] = useState<LiveBootstrapStatus | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [selectedMemberId, setSelectedMemberId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [memberActionMessage, setMemberActionMessage] = useState<string | null>(null);
  const [actingMemberId, setActingMemberId] = useState<string | null>(null);
  const [roleChangeVerification, setRoleChangeVerification] =
    useState<RoleChangeVerificationState | null>(null);
  const [roleChangeMessage, setRoleChangeMessage] = useState<string | null>(null);
  const [isConfirmingRoleChange, setIsConfirmingRoleChange] = useState(false);
  const [selectedLeaderboardStudentId, setSelectedLeaderboardStudentId] = useState<string>("");
  const [studentProfileModalId, setStudentProfileModalId] = useState<string | null>(null);
  const [leaderboardProfileModalId, setLeaderboardProfileModalId] = useState<string | null>(null);
  const [leaderboardRefreshSeconds, setLeaderboardRefreshSeconds] = useState(60);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null);
  const [notificationFilter, setNotificationFilter] =
    useState<"all" | "unread" | "homework" | "groups" | "tests" | "announcements">("all");
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);
  const [deletedNotificationIds, setDeletedNotificationIds] = useState<string[]>([]);
  const [notificationDeleteConfirmation, setNotificationDeleteConfirmation] =
    useState<NotificationDeleteConfirmationState | null>(null);
  const [isUploadingMaterials, setIsUploadingMaterials] = useState(false);
  const [materialUploadMessage, setMaterialUploadMessage] = useState<string | null>(null);
  const [turningInMaterialId, setTurningInMaterialId] = useState<string | null>(null);
  const [isMaterialUploadChoiceOpen, setIsMaterialUploadChoiceOpen] = useState(false);
  const [isTextMaterialModalOpen, setIsTextMaterialModalOpen] = useState(false);
  const [isTextMaterialPreviewOpen, setIsTextMaterialPreviewOpen] = useState(true);
  const [textMaterialTitle, setTextMaterialTitle] = useState("");
  const [textMaterialBody, setTextMaterialBody] = useState("");
  const [materialPreview, setMaterialPreview] = useState<MaterialPreviewState | null>(null);
  const [materialPreviewZoom, setMaterialPreviewZoom] = useState(1);
  const [deletingMaterialId, setDeletingMaterialId] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState<DeleteConfirmationState | null>(null);
  const [savingMaterialId, setSavingMaterialId] = useState<string | null>(null);
  const [pinningMaterialId, setPinningMaterialId] = useState<string | null>(null);
  const [materialTopicDrafts, setMaterialTopicDrafts] = useState<Record<string, string>>({});
  const [selectedMaterialTopicId, setSelectedMaterialTopicId] = useState<string>("");
  const [selectedMaterialLibraryCategoryId, setSelectedMaterialLibraryCategoryId] =
    useState<string | null>(null);
  const [categoryCreateTarget, setCategoryCreateTarget] =
    useState<CategoryCreateTarget | null>(null);
  const [newCategoryTitle, setNewCategoryTitle] = useState("");
  const [newCategoryDescription, setNewCategoryDescription] = useState("");
  const [categoryCreateMessage, setCategoryCreateMessage] = useState<string | null>(null);
  const [isSavingCategory, setIsSavingCategory] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);
  const [categoryDeleteConfirmation, setCategoryDeleteConfirmation] =
    useState<CategoryDeleteConfirmationState | null>(null);
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentEmail, setNewStudentEmail] = useState("");
  const [studentCreateMessage, setStudentCreateMessage] = useState<string | null>(null);
  const [isCreatingStudent, setIsCreatingStudent] = useState(false);
  const [scoreAdjustmentAmount, setScoreAdjustmentAmount] = useState("1");
  const [scoreAdjustmentMessage, setScoreAdjustmentMessage] = useState<string | null>(null);
  const [scoreAdjustingMemberId, setScoreAdjustingMemberId] = useState<string | null>(null);
  const [scoreAdjustmentConfirmation, setScoreAdjustmentConfirmation] =
    useState<ScoreAdjustmentConfirmationState | null>(null);
  const [deletingAttemptId, setDeletingAttemptId] = useState<string | null>(null);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupInviteCode, setNewGroupInviteCode] = useState("");
  const [groupNameDraft, setGroupNameDraft] = useState("");
  const [groupInviteCodeDraft, setGroupInviteCodeDraft] = useState("");
  const [groupActionMessage, setGroupActionMessage] = useState<string | null>(null);
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [isSecondScreenCreateOpen, setIsSecondScreenCreateOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSavingGroupSettings, setIsSavingGroupSettings] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null);
  const [groupDeleteConfirmation, setGroupDeleteConfirmation] =
    useState<GroupDeleteConfirmationState | null>(null);
  const [groupStatusConfirmation, setGroupStatusConfirmation] =
    useState<GroupStatusConfirmationState | null>(null);
  const [newPracticeSetTitle, setNewPracticeSetTitle] = useState("");
  const [practiceSetMessage, setPracticeSetMessage] = useState<string | null>(null);
  const [isCreatingPracticeSet, setIsCreatingPracticeSet] = useState(false);
  const [savingPracticeSetId, setSavingPracticeSetId] = useState<string | null>(null);
  const [startingPracticeSetId, setStartingPracticeSetId] = useState<string | null>(null);
  const [deletingPracticeSetId, setDeletingPracticeSetId] = useState<string | null>(null);
  const [practiceSetDrafts, setPracticeSetDrafts] = useState<Record<string, PracticeSetDraft>>({});
  const [questionDrafts, setQuestionDrafts] = useState<Record<string, QuestionDraft>>({});
  const [newQuestionDraft, setNewQuestionDraft] = useState<QuestionDraft>(buildQuestionDraft());
  const [questionMessage, setQuestionMessage] = useState<string | null>(null);
  const [savingQuestionId, setSavingQuestionId] = useState<string | null>(null);
  const [isCreatingQuestion, setIsCreatingQuestion] = useState(false);
  const [deletingQuestionId, setDeletingQuestionId] = useState<string | null>(null);
  const [questionDeleteConfirmation, setQuestionDeleteConfirmation] =
    useState<QuestionDeleteConfirmationState | null>(null);
  const [attemptDeleteConfirmation, setAttemptDeleteConfirmation] =
    useState<AttemptDeleteConfirmationState | null>(null);
  const [practiceSetCreateConfirmation, setPracticeSetCreateConfirmation] =
    useState<PracticeSetCreateConfirmationState | null>(null);
  const [practiceSetStartConfirmation, setPracticeSetStartConfirmation] =
    useState<PracticeSetStartConfirmationState | null>(null);
  const [practiceSetDeleteConfirmation, setPracticeSetDeleteConfirmation] =
    useState<PracticeSetDeleteConfirmationState | null>(null);
  const [activeStudentTestId, setActiveStudentTestId] = useState<string | null>(null);
  const [studentParticipateConfirmation, setStudentParticipateConfirmation] =
    useState<StudentParticipateConfirmationState | null>(null);
  const [studentSubmitConfirmation, setStudentSubmitConfirmation] =
    useState<StudentSubmitConfirmationState | null>(null);
  const [studentTestMessage, setStudentTestMessage] = useState<string | null>(null);
  const [isSubmittingTest, setIsSubmittingTest] = useState(false);
  const [needsGroupJoin, setNeedsGroupJoin] = useState(false);
  const [liveLoadError, setLiveLoadError] = useState<string | null>(null);
  const [secondScreenNow, setSecondScreenNow] = useState<Date | null>(null);
  const [homeworkItems, setHomeworkItems] = useState<HomeworkItem[]>([]);
  const [newHomeworkTitle, setNewHomeworkTitle] = useState("");
  const [newHomeworkDueDate, setNewHomeworkDueDate] = useState("");
  const [newHomeworkText, setNewHomeworkText] = useState("");
  const [newHomeworkImage, setNewHomeworkImage] = useState<{
    name: string;
    dataUrl: string;
    contentType: string;
  } | null>(null);
  const [selectedHomeworkTopicId, setSelectedHomeworkTopicId] = useState("");
  const [homeworkUploadChoiceOpen, setHomeworkUploadChoiceOpen] = useState(false);
  const [homeworkUploadMode, setHomeworkUploadMode] = useState<"text" | "image">("text");
  const [isHomeworkCreateOpen, setIsHomeworkCreateOpen] = useState(false);
  const [homeworkPreview, setHomeworkPreview] = useState<HomeworkItem | null>(null);
  const [homeworkMessage, setHomeworkMessage] = useState<string | null>(null);
  const [homeworkStorageReady, setHomeworkStorageReady] = useState(false);
  const [deleteAllHomeworkConfirmation, setDeleteAllHomeworkConfirmation] = useState(false);
  const [isDeletingAllHomework, setIsDeletingAllHomework] = useState(false);
  const [pinningHomeworkId, setPinningHomeworkId] = useState<string | null>(null);
  const [contactInfo, setContactInfo] = useState<ContactInfo>({ email: "", phone: "", facebook: "" });
  const [contactDraft, setContactDraft] = useState<ContactInfo>({ email: "", phone: "", facebook: "" });
  const [contactMessage, setContactMessage] = useState<string | null>(null);
  const [sitePolicy, setSitePolicy] = useState<SitePolicy | null>(null);
  const [policyDraftTitle, setPolicyDraftTitle] = useState("");
  const [policyDraftText, setPolicyDraftText] = useState("");
  const [policyMessage, setPolicyMessage] = useState<string | null>(null);
  const [policyUpdateConfirmation, setPolicyUpdateConfirmation] =
    useState<PolicyUpdateConfirmationState | null>(null);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);
  const [policyCountdown, setPolicyCountdown] = useState(5);
  const [isAcceptingPolicy, setIsAcceptingPolicy] = useState(false);
  const [announcementDraftTitle, setAnnouncementDraftTitle] = useState("");
  const [announcementDraftText, setAnnouncementDraftText] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState<string | null>(null);
  const [isSendingAnnouncement, setIsSendingAnnouncement] = useState(false);
  const [banFilter, setBanFilter] = useState<"all" | "banned">("all");
  const [banReasonDraft, setBanReasonDraft] = useState("");
  const [banningMemberId, setBanningMemberId] = useState<string | null>(null);
  const [banMessage, setBanMessage] = useState<string | null>(null);
  const [bannedState, setBannedState] = useState<BannedState | null>(null);
  const [studyEvents, setStudyEvents] = useState<StudyEvent[]>([]);
  const [eventActionConfirmation, setEventActionConfirmation] =
    useState<EventActionConfirmationState | null>(null);
  const [syncingEventIds, setSyncingEventIds] = useState<string[]>([]);
  const [eventDraft, setEventDraft] = useState<StudyEvent>({
    id: "",
    title: "Weekly leaderboard challenge",
    startsAt: "",
    endsAt: "",
    status: "draft",
    firstPrize: "5000 MNT",
    secondPrize: "3000 MNT",
    thirdPrize: "1000 MNT",
    description: "Top students this week receive rewards.",
  });
  const [dailyPlans, setDailyPlans] = useState<DailyPlanItem[]>([]);
  const [planDraftTitle, setPlanDraftTitle] = useState("");
  const [planDraftStartTime, setPlanDraftStartTime] = useState("11:00");
  const [planDraftEndTime, setPlanDraftEndTime] = useState("12:00");
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [welcomeHomeworkIndex, setWelcomeHomeworkIndex] = useState(0);
  const supabaseConfigured = publicSupabaseEnv.isConfigured;
  const projectHost = publicSupabaseEnv.url ? new URL(publicSupabaseEnv.url).host : "Not configured";

  const browserSupabase = useMemo(() => {
    if (!supabaseConfigured) {
      return null;
    }

    return getBrowserSupabaseClient();
  }, [supabaseConfigured]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const storedGroupId = window.localStorage.getItem(activeGroupStorageKey)?.trim() ?? "";
    if (storedGroupId) {
      setSelectedGroupId((current) => current || storedGroupId);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setSecondScreenNow(new Date());
    }, 0);
    const intervalId = window.setInterval(() => {
      setSecondScreenNow(new Date());
    }, 1000);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const viewerId = liveState?.viewer.id;
    const studentViewer = liveState?.viewer.role === "student";

    if (typeof window === "undefined" || !viewerId || !studentViewer) {
      setDailyPlans([]);
      return;
    }

    try {
      const stored = window.localStorage.getItem(`${dailyPlansStorageKey}:${viewerId}`);
      if (!stored) {
        setDailyPlans([]);
        return;
      }

      const parsed = JSON.parse(stored) as DailyPlanItem[];
      setDailyPlans(
        Array.isArray(parsed)
          ? parsed
              .filter(
                (item) =>
                  item &&
                  typeof item.id === "string" &&
                  typeof item.title === "string" &&
                  typeof item.startTime === "string" &&
                  typeof item.endTime === "string",
              )
              .sort(compareDailyPlans)
          : [],
      );
    } catch {
      setDailyPlans([]);
    }
  }, [liveState?.viewer.id, liveState?.viewer.role]);

  useEffect(() => {
    const viewerId = liveState?.viewer.id;
    const studentViewer = liveState?.viewer.role === "student";

    if (typeof window === "undefined" || !viewerId || !studentViewer) {
      return;
    }

    window.localStorage.setItem(
      `${dailyPlansStorageKey}:${viewerId}`,
      JSON.stringify(dailyPlans),
    );
  }, [dailyPlans, liveState?.viewer.id, liveState?.viewer.role]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const storedHomework = window.localStorage.getItem(homeworkStorageKey);
      const parsedHomework = storedHomework ? (JSON.parse(storedHomework) as unknown) : [];

      if (Array.isArray(parsedHomework)) {
        setHomeworkItems(
          parsedHomework
            .filter(
              (
                item,
              ): item is {
                id: string;
                title: string;
                dueDate: string;
                topicId?: string;
                groupId?: string;
                groupName?: string;
                attachmentType?: "text" | "image";
                attachmentText?: string | null;
                attachmentDataUrl?: string | null;
                attachmentName?: string | null;
                attachmentContentType?: string | null;
                isTurnedIn?: boolean;
                readStudentIds?: string[];
                turnedInStudentIds?: string[];
                isPinned?: boolean;
              } =>
                Boolean(item) &&
                typeof item === "object" &&
                "id" in item &&
                "title" in item &&
                "dueDate" in item &&
                typeof item.id === "string" &&
                typeof item.title === "string" &&
                typeof item.dueDate === "string" &&
                (!("topicId" in item) || typeof item.topicId === "string"),
            )
            .filter((item) => item.title.trim().length > 0)
            .map((item) => ({
              id: item.id,
              title: item.title,
              dueDate: item.dueDate,
              topicId: item.topicId ?? "",
              groupId: typeof item.groupId === "string" ? item.groupId : "",
              groupName: typeof item.groupName === "string" ? item.groupName : "Study group",
              attachmentType: item.attachmentType === "image" ? "image" : "text",
              attachmentText: typeof item.attachmentText === "string" ? item.attachmentText : null,
              attachmentDataUrl:
                typeof item.attachmentDataUrl === "string" ? item.attachmentDataUrl : null,
              attachmentName: typeof item.attachmentName === "string" ? item.attachmentName : null,
              attachmentContentType:
                typeof item.attachmentContentType === "string" ? item.attachmentContentType : null,
              isTurnedIn: Boolean(item.isTurnedIn),
              readStudentIds: Array.isArray(item.readStudentIds)
                ? item.readStudentIds.filter((id): id is string => typeof id === "string")
                : Array.isArray(item.turnedInStudentIds)
                  ? item.turnedInStudentIds.filter((id): id is string => typeof id === "string")
                : [],
              isPinned: Boolean(item.isPinned),
            })),
        );
      }
    } catch {
      setHomeworkItems([]);
    } finally {
      setHomeworkStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !homeworkStorageReady) {
      return;
    }

    window.localStorage.setItem(homeworkStorageKey, JSON.stringify(homeworkItems));
  }, [homeworkItems, homeworkStorageReady]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const storedRead = window.localStorage.getItem(readNotificationsStorageKey);
      const parsedRead = storedRead ? (JSON.parse(storedRead) as unknown) : [];
      if (Array.isArray(parsedRead)) {
        setReadNotificationIds(parsedRead.filter((id): id is string => typeof id === "string"));
      }

      const storedDeleted = window.localStorage.getItem(deletedNotificationsStorageKey);
      const parsedDeleted = storedDeleted ? (JSON.parse(storedDeleted) as unknown) : [];
      if (Array.isArray(parsedDeleted)) {
        setDeletedNotificationIds(
          parsedDeleted.filter((id): id is string => typeof id === "string"),
        );
      }
    } catch {
      setReadNotificationIds([]);
      setDeletedNotificationIds([]);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(readNotificationsStorageKey, JSON.stringify(readNotificationIds));
  }, [readNotificationIds]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(
      deletedNotificationsStorageKey,
      JSON.stringify(deletedNotificationIds),
    );
  }, [deletedNotificationIds]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const storedContact = window.localStorage.getItem(contactInfoStorageKey);
      const parsedContact = storedContact ? (JSON.parse(storedContact) as Partial<ContactInfo>) : {};
      const nextContact = {
        email: typeof parsedContact.email === "string" ? parsedContact.email : "",
        phone: typeof parsedContact.phone === "string" ? parsedContact.phone : "",
        facebook: typeof parsedContact.facebook === "string" ? parsedContact.facebook : "",
      };
      setContactInfo(nextContact);
      setContactDraft(nextContact);

      const storedEvents = window.localStorage.getItem(eventsStorageKey);
      const parsedEvents = storedEvents ? (JSON.parse(storedEvents) as unknown) : [];
      if (Array.isArray(parsedEvents)) {
        setStudyEvents(
          parsedEvents.filter(
            (event): event is StudyEvent =>
              Boolean(event) &&
              typeof event === "object" &&
              "id" in event &&
              "title" in event &&
              typeof event.id === "string" &&
              typeof event.title === "string",
          ),
        );
      }
    } catch {
      setContactInfo({ email: "", phone: "", facebook: "" });
      setContactDraft({ email: "", phone: "", facebook: "" });
      setStudyEvents([]);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(contactInfoStorageKey, JSON.stringify(contactInfo));
  }, [contactInfo]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    window.localStorage.setItem(eventsStorageKey, JSON.stringify(studyEvents));
  }, [studyEvents]);

  useEffect(() => {
    if (surface !== "leaderboard") {
      return;
    }

    const intervalId = window.setInterval(() => {
      setLeaderboardRefreshSeconds((current) => {
        if (current <= 1) {
          void loadLiveState().catch(() => {
            // The existing live-state banner handles visible load errors.
          });
          return 60;
        }

        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [surface, session?.access_token, selectedGroupId]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const storedTheme = window.localStorage.getItem(themeModeStorageKey);
    if (storedTheme === "light" || storedTheme === "dark") {
      setThemeMode(storedTheme);
      return;
    }

    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    setThemeMode(prefersDark ? "dark" : "light");
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    document.body.dataset.theme = themeMode;
    document.documentElement.dataset.theme = themeMode;

    if (typeof window !== "undefined") {
      window.localStorage.setItem(themeModeStorageKey, themeMode);
    }
  }, [themeMode]);

  const viewer = liveState?.viewer ?? null;
  const isOwner = isOwnerEmail(viewer?.email);
  const isAdmin = viewer?.role === "admin";
  const isStudent = viewer?.role === "student";
  const practiceSets = liveState?.practiceSets ?? [];
  const currentPracticeSet =
    practiceSets.find((practiceSet) => practiceSet.id === selectedPracticeSetId) ??
    practiceSets[0] ??
    null;
  const practiceQuestions = getVisibleQuestionsForPracticeSet(currentPracticeSet);
  const activeStudentTest =
    practiceSets.find((practiceSet) => practiceSet.id === activeStudentTestId) ?? null;
  const activeStudentQuestions = getVisibleQuestionsForPracticeSet(activeStudentTest);
  const materials = liveState?.materials ?? [];
  const categoryOptions = liveState?.topics ?? [];
  const getCategoryLabel = (topicId: string) =>
    categoryOptions.find((topic) => topic.id === topicId)?.title ?? "Uncategorized";
  const canRemoveCategory = (topicId: string) => Boolean(topicId);
  const materialLibraryCategories = useMemo(
    () =>
      categoryOptions.map((category) => {
        const categoryMaterials = sortPinnedFirst(
          materials.filter((material) => material.topicId === category.id),
        );

        return {
          ...category,
          materials: categoryMaterials,
          readyCount: categoryMaterials.filter((material) => material.status === "ready").length,
        };
      }),
    [categoryOptions, materials],
  );
  const selectedMaterialLibraryCategory =
    materialLibraryCategories.find((category) => category.id === selectedMaterialLibraryCategoryId) ??
    null;
  const students = liveState?.students ?? [];
  const memberDirectory = liveState?.members ?? [];
  const visibleBannedMembers = useMemo(
    () =>
      banFilter === "banned"
        ? memberDirectory.filter((member) => member.isBanned)
        : memberDirectory,
    [banFilter, memberDirectory],
  );
  const viewerGroups = liveState?.groups ?? [];
  const activeSidebarGroupId = selectedGroupId || liveState?.group.id || "";
  const homeGreetingName = viewer?.fullName?.trim() || session?.user.email?.split("@")[0] || "there";
  const secondScreenGreeting = getTimeGreeting(secondScreenNow);
  const secondScreenDateTime = formatSecondScreenDateTime(secondScreenNow);
  const homeworkFallbackGroup = liveState
    ? { id: liveState.group.id, name: liveState.group.name }
    : undefined;
  const persistedHomeworkItems = useMemo(
    () => {
      if (isStudent) {
        return liveState?.homeworks ?? [];
      }

      return (liveState?.notifications ?? [])
        .map((notification) => parsePersistedHomework(notification, homeworkFallbackGroup))
        .filter((homework): homework is HomeworkItem => Boolean(homework));
    },
    [homeworkFallbackGroup, isStudent, liveState?.homeworks, liveState?.notifications],
  );
  const combinedHomeworkItems = useMemo(() => {
    const localHomeworkById = new Map(homeworkItems.map((homework) => [homework.id, homework]));
    const persistedWithLocalReadState = persistedHomeworkItems.map((homework) => {
      const localHomework = localHomeworkById.get(homework.id);

      return localHomework
        ? {
            ...homework,
            readStudentIds: localHomework.readStudentIds,
          }
        : homework;
    });
    const persistedIds = new Set(persistedHomeworkItems.map((homework) => homework.id));
    return [
      ...persistedWithLocalReadState,
      ...homeworkItems.filter((homework) => !persistedIds.has(homework.id) && !homework.isTurnedIn),
    ];
  }, [homeworkItems, persistedHomeworkItems]);
  const sortedHomeworkItems = useMemo(
    () =>
      [...combinedHomeworkItems].sort((first, second) => {
        if (first.isPinned !== second.isPinned) {
          return first.isPinned ? -1 : 1;
        }

        if (!first.dueDate && !second.dueDate) {
          return first.title.localeCompare(second.title);
        }

        if (!first.dueDate) {
          return 1;
        }

        if (!second.dueDate) {
          return -1;
        }

        return first.dueDate.localeCompare(second.dueDate);
      }),
    [combinedHomeworkItems],
  );
  const studentHomeworkItems = useMemo(
    () => sortedHomeworkItems.filter((homework) => homework.isTurnedIn),
    [sortedHomeworkItems],
  );
  const upcomingHomeworkItems = useMemo(
    () =>
      studentHomeworkItems.filter((homework) => {
        const daysLeft = getHomeworkDaysLeft(homework.dueDate);
        return daysLeft !== null && daysLeft >= 0 && daysLeft <= 2;
      }),
    [studentHomeworkItems],
  );
  const sortedDailyPlans = useMemo(
    () => [...dailyPlans].sort(compareDailyPlans),
    [dailyPlans],
  );
  const currentPlanMinutes =
    secondScreenNow instanceof Date
      ? secondScreenNow.getHours() * 60 + secondScreenNow.getMinutes()
      : null;
  const ongoingDailyPlan =
    currentPlanMinutes === null
      ? null
      : sortedDailyPlans.find((plan) => {
          const start = timeValueToMinutes(plan.startTime);
          const end = timeValueToMinutes(plan.endTime);
          if (start === null || end === null) {
            return false;
          }

          return currentPlanMinutes >= start && currentPlanMinutes < end;
        }) ?? null;
  const welcomeHomeworkItems = useMemo(
    () => (upcomingHomeworkItems.length > 0 ? upcomingHomeworkItems : studentHomeworkItems),
    [studentHomeworkItems, upcomingHomeworkItems],
  );
  const activeWelcomeHomework =
    welcomeHomeworkItems.length === 0
      ? null
      : welcomeHomeworkItems[
          ((welcomeHomeworkIndex % welcomeHomeworkItems.length) + welcomeHomeworkItems.length) %
            welcomeHomeworkItems.length
        ];
  const activeWelcomeHomeworkPosition =
    welcomeHomeworkItems.length === 0
      ? 0
      : ((welcomeHomeworkIndex % welcomeHomeworkItems.length) + welcomeHomeworkItems.length) %
          welcomeHomeworkItems.length;
  useEffect(() => {
    if (welcomeHomeworkItems.length === 0) {
      setWelcomeHomeworkIndex(0);
      return;
    }

    setWelcomeHomeworkIndex((current) => current % welcomeHomeworkItems.length);
  }, [welcomeHomeworkItems.length]);
  const leaderboard = liveState?.leaderboard ?? {
    viewerRank: null,
    totalStudents: 0,
    entries: [] as LiveLeaderboardEntry[],
  };
  const currentStudent = isStudent
    ? students.find((student) => student.id === viewer?.id) ?? null
    : null;
  const selectedStudent =
    students.find((student) => student.id === selectedStudentId) ?? students[0] ?? null;
  const selectedMember =
    memberDirectory.find((member) => member.id === selectedMemberId) ?? memberDirectory[0] ?? null;
  const selectedLeaderboardEntry =
    leaderboard.entries.find((entry) => entry.id === selectedLeaderboardStudentId) ??
    leaderboard.entries[0] ??
    null;
  const leaderboardRows = useMemo(
    () =>
      Array.from({ length: 10 }, (_, index) => {
        const entry = leaderboard.entries[index];
        return (
          entry ?? {
            id: `placeholder-${index + 1}`,
            rank: index + 1,
            displayName: "----",
            realName: null,
            email: null,
            joinedAt: null,
            isNameHidden: false,
            totalScore: 0,
            totalPossibleScore: 0,
            averageScore: 0,
            latestScore: null,
            attemptsCount: 0,
            totalErrors: 0,
            lastSubmittedAt: null,
            weakTopicLabels: [],
          }
        );
      }),
    [leaderboard.entries],
  );
  const scorePercent = useMemo(() => {
    if (!evaluation || evaluation.maxScore === 0) {
      return null;
    }

    return Math.round((evaluation.overallScore / evaluation.maxScore) * 100);
  }, [evaluation]);
  const hasSubmittedStudentTest = Boolean(
    isStudent && activeStudentTest && activeStudentTest.viewerAttemptCount >= 1,
  );
  const comingSoonCount = comingSoonGroups.filter((group) => group.status === "coming_soon").length;
  const draftGroupStatusCount = comingSoonGroups.filter((group) => group.status === "draft").length;
  const liveGroupStatusCount = comingSoonGroups.filter((group) => group.status === "live").length;
  const visibleComingSoonGroups = useMemo(
    () =>
      comingSoonGroups.filter(
        (group) => groupStatusFilter === "all" || group.status === groupStatusFilter,
      ),
    [comingSoonGroups, groupStatusFilter],
  );
  const hasContactInfo = Boolean(
    contactInfo.email.trim() || contactInfo.phone.trim() || contactInfo.facebook.trim(),
  );
  const persistedStudyEvents = useMemo(
    () =>
      (liveState?.notifications ?? [])
        .map(parsePersistedStudyEvent)
        .filter((event): event is StudyEvent => Boolean(event)),
    [liveState?.notifications],
  );
  const allStudyEvents = useMemo(() => {
    const persistedIds = new Set(persistedStudyEvents.map((event) => event.id));
    const persistedTitleSet = new Set(persistedStudyEvents.map((event) => event.title));
    return [
      ...persistedStudyEvents,
      ...studyEvents.filter(
        (event) =>
          !persistedIds.has(event.id) &&
          (event.title !== "Weekly leaderboard challenge" ||
            persistedTitleSet.has("Weekly leaderboard challenge")),
      ),
    ];
  }, [persistedStudyEvents, studyEvents]);
  const ongoingEvent = allStudyEvents.find((event) => event.status === "ongoing") ?? null;
  const ongoingEventGroups = useMemo(
    () => comingSoonGroups.filter((group) => group.ongoingEventTitle),
    [comingSoonGroups],
  );
  const visibleNotifications = useMemo(() => {
    const roleFiltered = (liveState?.notifications ?? []).filter((notification) => {
      const kind = getNotificationKind(notification.body);
      if (isStudent && kind === "group_application") {
        return false;
      }
      return !deletedNotificationIds.includes(notification.id);
    });

    return roleFiltered.filter((notification) => {
      const kind = getNotificationKind(notification.body);
      const unread = !readNotificationIds.includes(notification.id);

      if (notificationFilter === "unread") {
        return unread;
      }
      if (notificationFilter === "homework") {
        return kind === "homework";
      }
      if (notificationFilter === "groups") {
        return kind === "group_application" || kind === "group_status";
      }
      if (notificationFilter === "tests") {
        return notification.type === "result_ready";
      }
      if (notificationFilter === "announcements") {
        return kind === "announcement";
      }

      return true;
    });
  }, [deletedNotificationIds, isStudent, liveState?.notifications, notificationFilter, readNotificationIds]);
  const unreadNotificationCount = visibleNotifications.filter(
    (notification) => !readNotificationIds.includes(notification.id),
  ).length;
  const selectedNotification =
    visibleNotifications.find((notification) => notification.id === selectedNotificationId) ?? null;

  useEffect(() => {
    if (!isAdmin || !liveState || studyEvents.length === 0) {
      return;
    }

    const persistedIds = new Set(persistedStudyEvents.map((event) => event.id));
    const localOnlyEvent = studyEvents.find(
      (event) =>
        !persistedIds.has(event.id) &&
        event.title !== "Weekly leaderboard challenge" &&
        !syncingEventIds.includes(event.id),
    );

    if (!localOnlyEvent) {
      return;
    }

    const eventToSync = localOnlyEvent;
    setSyncingEventIds((current) => [...current, eventToSync.id]);

    async function syncLocalEvent() {
      try {
        const response = await fetchWithAuth("/api/admin/events", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(eventToSync),
        });
        const payload = (await response.json()) as { error?: string; event?: StudyEvent };

        if (!response.ok || !payload.event) {
          throw new Error(payload.error ?? "Could not publish event.");
        }

        setStudyEvents((current) =>
          current.map((event) => (event.id === eventToSync.id ? payload.event as StudyEvent : event)),
        );
        await loadLiveState();
      } catch {
        // Keep the local event visible for the admin if publishing fails.
      } finally {
        setSyncingEventIds((current) => current.filter((id) => id !== eventToSync.id));
      }
    }

    void syncLocalEvent();
  }, [isAdmin, liveState, persistedStudyEvents, studyEvents, syncingEventIds]);

  const availableTabs = useMemo(() => {
    const tabs: SurfaceTab[] = [];

    if (isStudent) {
      tabs.push("welcome", "coming-soon", "student", "materials", "homeworks", "events", "students", "leaderboard");
    }

    if (isAdmin) {
      tabs.push("coming-soon", "events", "students", "leaderboard", "admin", "bans", "members", "ops");
    }

    return tabs;
  }, [isAdmin, isStudent]);

  async function fetchWithAuth(input: string, init?: RequestInit) {
    if (!browserSupabase) {
      throw new Error("Supabase browser client is not configured.");
    }

    const {
      data: { session: currentSession },
    } = await browserSupabase.auth.getSession();

    if (!currentSession?.access_token) {
      throw new Error("Please sign in first.");
    }

    const headers = new Headers(init?.headers ?? {});
    headers.set("Authorization", `Bearer ${currentSession.access_token}`);
    if (selectedGroupId) {
      headers.set("x-active-group-id", selectedGroupId);
    }

    return fetch(input, {
      ...init,
      headers,
    });
  }

  async function loadLiveState() {
    const response = await fetchWithAuth("/api/live-state", { cache: "no-store" });
    const payload = (await response.json()) as LiveGroupState & {
      error?: string;
      code?: string;
    };

    if (!response.ok) {
      const error = new Error(payload.error ?? "Could not load live state.");
      (error as Error & { code?: string }).code = payload.code;
      throw error;
    }

    setNeedsGroupJoin(false);
    setLiveLoadError(null);
    setLiveState(payload);
    setLiveBootstrap({
      connected: true,
      groupCount: payload.group.liveGroupCount,
      firstGroupName: payload.group.name,
      firstInviteCode: payload.group.inviteCode,
      membershipCount: payload.group.memberCount,
      error: null,
    });
    setSelectedGroupId(payload.group.id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(activeGroupStorageKey, payload.group.id);
    }
    setSettingsFullName(payload.viewer.fullName);
    setHideLeaderboardName(payload.viewer.hideLeaderboardName);
    setTwoFactorEnabled(payload.viewer.twoFactorEnabled);
    setGroupNameDraft(payload.group.name);
    setGroupInviteCodeDraft(payload.group.inviteCode ?? "");
    setSelectedMaterialTopicId((current) =>
      current && payload.topics.some((topic) => topic.id === current)
        ? current
        : payload.topics[0]?.id ?? "",
    );
    setSelectedHomeworkTopicId((current) =>
      current && payload.topics.some((topic) => topic.id === current)
        ? current
        : payload.topics[0]?.id ?? "",
    );
    setMaterialTopicDrafts(
      Object.fromEntries(payload.materials.map((material) => [material.id, material.topicId])),
    );
    setPracticeSetDrafts(buildPracticeSetDrafts(payload.practiceSets));
    setQuestionDrafts(buildQuestionDrafts(payload.practiceSets));
    setNewQuestionDraft(buildQuestionDraft(undefined, payload.topics[0]?.id ?? ""));
    setSelectedPracticeSetId((current) =>
      current && payload.practiceSets.some((practiceSet) => practiceSet.id === current)
        ? current
        : payload.practiceSets[0]?.id ?? "",
    );
    setActiveStudentTestId((current) =>
      current && payload.practiceSets.some((practiceSet) => practiceSet.id === current)
        ? current
        : null,
    );

    setSelectedStudentId((current) => {
      if (current && payload.students.some((student) => student.id === current)) {
        return current;
      }

      if (payload.viewer.role === "student") {
        return payload.viewer.id;
      }

      return payload.students[0]?.id ?? "";
    });
    setSelectedMemberId((current) =>
      current && payload.members.some((member) => member.id === current)
        ? current
        : payload.members[0]?.id ?? "",
    );
    setSelectedLeaderboardStudentId((current) =>
      current && payload.leaderboard.entries.some((entry) => entry.id === current)
        ? current
        : payload.leaderboard.entries[0]?.id ?? "",
    );

    setSurface((current) => {
      if (payload.viewer.role === "admin") {
        return current === "welcome" || current === "student" ? "admin" : current;
      }

      return current === "welcome" ||
        current === "student" ||
        current === "materials" ||
        current === "homeworks" ||
        current === "coming-soon" ||
        current === "events" ||
        current === "leaderboard" ||
        current === "settings" ||
        current === "students"
        ? current
        : "welcome";
    });
  }

  async function loadComingSoonGroups() {
    const response = await fetchWithAuth("/api/groups/coming-soon", { cache: "no-store" });
    const payload = (await response.json()) as {
      groups?: ComingSoonGroup[];
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? "Could not load coming soon groups.");
    }

    setComingSoonGroups(payload.groups ?? []);
  }

  async function loadContactInfo() {
    const response = await fetchWithAuth("/api/contact-info", { cache: "no-store" });
    const payload = (await response.json()) as {
      contactInfo?: ContactInfo;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(payload.error ?? "Could not load contact info.");
    }

    const nextContact = payload.contactInfo ?? { email: "", phone: "", facebook: "" };
    setContactInfo(nextContact);
    setContactDraft(nextContact);
  }

  async function loadSitePolicy() {
    const response = await fetchWithAuth("/api/site-policy", { cache: "no-store" });
    const payload = (await response.json()) as {
      policy?: SitePolicy | null;
      error?: string;
      code?: string;
    };

    if (!response.ok) {
      const error = new Error(payload.error ?? "Could not load the site policy.");
      (error as Error & { code?: string }).code = payload.code;
      throw error;
    }

    const nextPolicy = payload.policy ?? null;
    setSitePolicy(nextPolicy);
    setPolicyDraftTitle(nextPolicy?.title ?? "");
    setPolicyDraftText(nextPolicy?.text ?? "");
  }

  useEffect(() => {
    if (!browserSupabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    const authBootstrapTimeout = window.setTimeout(() => {
      if (!active) {
        return;
      }

      setAuthReady(true);
    }, 4000);

    void browserSupabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) {
          return;
        }

        window.clearTimeout(authBootstrapTimeout);
        setSession(data.session);
        setAuthReady(true);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        window.clearTimeout(authBootstrapTimeout);
        setSession(null);
        setAuthReady(true);
      });

    const {
      data: { subscription },
    } = browserSupabase.auth.onAuthStateChange((_event, nextSession) => {
      window.clearTimeout(authBootstrapTimeout);
      setSession(nextSession);
      setAuthReady(true);
      setBannedState(null);

      if (!nextSession) {
        setLiveState(null);
        setSitePolicy(null);
        setNeedsGroupJoin(false);
        setLiveLoadError(null);
        setLiveBootstrap(null);
        setComingSoonGroups([]);
        setEvaluation(null);
        setAnswerState({});
      }
    });

    return () => {
      active = false;
      window.clearTimeout(authBootstrapTimeout);
      subscription.unsubscribe();
    };
  }, [browserSupabase]);

  useEffect(() => {
    if (!authReady || !session) {
      return;
    }

    let isMounted = true;

    async function hydrate() {
      try {
        await loadSitePolicy();
        await loadLiveState();
        await loadContactInfo().catch(() => {
          // Contact info is decorative; the app should still load if it is missing.
        });
      } catch (error) {
        if (!isMounted) {
          return;
        }

        const nextError = error as Error & { code?: string };
        if (nextError.code === "BANNED") {
          setBannedState({ message: nextError.message });
          if (browserSupabase) {
            void browserSupabase.auth.signOut();
          }
          return;
        }

        if (nextError.code === "NO_GROUP_MEMBERSHIP") {
          setNeedsGroupJoin(true);
          setLiveState(null);
          setLiveLoadError(nextError.message);
          setSurface("welcome");
          return;
        }

        setLiveLoadError(nextError.message);
        setLiveBootstrap({
          connected: false,
          groupCount: 0,
          firstGroupName: null,
          firstInviteCode: null,
          membershipCount: 0,
          error: nextError.message,
        });
      }
    }

    void hydrate();

    return () => {
      isMounted = false;
    };
  }, [authReady, browserSupabase, session?.access_token, selectedGroupId]);

  useEffect(() => {
    if (!sitePolicy || sitePolicy.viewerAccepted) {
      setPolicyCountdown(5);
      return;
    }

    setPolicyCountdown(5);
    const intervalId = window.setInterval(() => {
      setPolicyCountdown((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [sitePolicy?.version, sitePolicy?.viewerAccepted]);

  useEffect(() => {
    setBanReasonDraft(selectedMember?.banReason ?? "");
  }, [selectedMember?.banReason, selectedMember?.id]);

  useEffect(() => {
    if (!authReady || !session) {
      return;
    }

    void loadComingSoonGroups().catch((error) => {
      setComingSoonMessage(
        error instanceof Error ? error.message : "Could not load coming soon groups.",
      );
    });
  }, [authReady, session?.access_token, selectedGroupId]);

  useEffect(() => {
    if (!browserSupabase || !session?.access_token) {
      return;
    }

    const accessToken = session.access_token;
    const pendingInviteCode =
      window.localStorage.getItem(pendingGoogleInviteStorageKey)?.trim() ?? "";
    if (!pendingInviteCode) {
      return;
    }

    let cancelled = false;

    async function finishPendingInviteJoin() {
      try {
        const response = await fetch("/api/join-group", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ inviteCode: pendingInviteCode }),
        });

        const payload = (await response.json()) as { message?: string };
        if (!response.ok) {
          throw new Error(payload.message ?? "Your Google account signed in, but the invite code could not be used.");
        }

        if (!cancelled) {
          setJoinCode(pendingInviteCode);
          setJoinResult(payload.message ?? `Joined with ${pendingInviteCode}.`);
        }
      } catch (error) {
        if (!cancelled) {
          setAuthMessage(error instanceof Error ? error.message : "Could not finish joining the group.");
        }
      } finally {
        window.localStorage.removeItem(pendingGoogleInviteStorageKey);
        if (!cancelled) {
          void loadLiveState().catch(() => {
            // The regular hydrate path will surface any remaining membership issues.
          });
          setIsSigningIn(false);
        }
      }
    }

    void finishPendingInviteJoin();

    return () => {
      cancelled = true;
    };
  }, [browserSupabase, session?.access_token]);

  useEffect(() => {
    const canUseSettingsSurface = surface === "settings" && Boolean(viewer);

    if (!canUseSettingsSurface && !availableTabs.includes(surface) && availableTabs.length > 0) {
      setSurface(availableTabs[0]);
    }
  }, [availableTabs, surface, viewer]);

  useEffect(() => {
    const objectUrl = materialPreview?.objectUrl;

    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [materialPreview?.objectUrl]);

  function updateTextAnswer(questionId: string, textAnswer: string) {
    setAnswerState((current) => ({
      ...current,
      [questionId]: { questionId, textAnswer },
    }));
  }

  function updateSelectedOption(questionId: string, selectedOptionId: string) {
    setAnswerState((current) => ({
      ...current,
      [questionId]: { questionId, selectedOptionId },
    }));
  }

  async function sendEmailCode(email: string) {
    if (!browserSupabase) {
      throw new Error("Supabase is not configured yet.");
    }

    const { error } = await browserSupabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
      },
    });

    if (error) {
      throw error;
    }
  }

  async function finishInviteJoinWithToken(inviteCode: string, accessToken: string) {
    if (!inviteCode) {
      return;
    }

    const response = await fetch("/api/join-group", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ inviteCode }),
    });

    const payload = (await response.json()) as { message?: string };
    if (!response.ok) {
      throw new Error(payload.message ?? "Your account was verified, but the invite code could not be used.");
    }

    setJoinCode(inviteCode);
    setJoinResult(payload.message ?? `Joined with ${inviteCode}.`);
  }

  async function handleSignIn() {
    if (!browserSupabase) {
      setAuthMessage("Supabase is not configured yet.");
      return;
    }

    setIsSigningIn(true);
    setAuthMessage(null);

    try {
      const { data, error } = await browserSupabase.auth.signInWithPassword({
        email: authEmail.trim(),
        password: authPassword,
      });

      if (error) {
        throw error;
      }

      const email = authEmail.trim().toLowerCase();
      const requiresTwoFactor = Boolean(data.user?.user_metadata?.two_factor_email_enabled);
      if (requiresTwoFactor) {
        await browserSupabase.auth.signOut();
        await sendEmailCode(email);
        setAuthVerification({
          mode: "twoFactor",
          email,
          inviteCode: "",
        });
        setAuthVerificationCode("");
        setAuthMessage("We sent you a verification code. Enter it to finish signing in.");
        setAuthPassword("");
        return;
      }

      setAuthPassword("");
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setIsSigningIn(false);
    }
  }

  async function handleSignUp() {
    if (!browserSupabase) {
      setAuthMessage("Supabase is not configured yet.");
      return;
    }

    const fullName = authFullName.trim();
    const email = authEmail.trim().toLowerCase();
    const inviteCode = authInviteCode.trim().toUpperCase();

    if (!fullName) {
      setAuthMessage("Enter your full name to create the account.");
      return;
    }

    if (!email) {
      setAuthMessage("Enter your email address to create the account.");
      return;
    }

    if (authPassword.length < 8) {
      setAuthMessage("Choose a password with at least 8 characters.");
      return;
    }

    if (authPassword !== authConfirmPassword) {
      setAuthMessage("Your password confirmation does not match.");
      return;
    }

    setIsSigningIn(true);
    setAuthMessage(null);

    try {
      const { data, error } = await browserSupabase.auth.signUp({
        email,
        password: authPassword,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

      if (error) {
        throw error;
      }

      if (data.session) {
        await browserSupabase.auth.signOut();
      }

      await sendEmailCode(email);
      setAuthVerification({
        mode: "signup",
        email,
        inviteCode,
      });
      setAuthVerificationCode("");

      setAuthPassword("");
      setAuthConfirmPassword("");
      setAuthMessage(
        inviteCode
          ? "Account created. We sent a verification code, then we will join your invite after you confirm it."
          : "Account created. We sent a verification code to finish your sign-up.",
      );
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Could not create the account.");
    } finally {
      setIsSigningIn(false);
    }
  }

  async function handleGoogleSignIn() {
    if (!browserSupabase) {
      setAuthMessage("Supabase is not configured yet.");
      return;
    }

    const inviteCode =
      authMode === "signUp" ? authInviteCode.trim().toUpperCase() : joinCode.trim().toUpperCase();

    setIsSigningIn(true);
    setAuthMessage(null);

    try {
      if (inviteCode) {
        window.localStorage.setItem(pendingGoogleInviteStorageKey, inviteCode);
      } else {
        window.localStorage.removeItem(pendingGoogleInviteStorageKey);
      }

      const { error } = await browserSupabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });

      if (error) {
        throw error;
      }
    } catch (error) {
      setIsSigningIn(false);
      setAuthMessage(error instanceof Error ? error.message : "Could not start Google sign-in.");
    }
  }

  async function handleVerifyAuthCode() {
    if (!browserSupabase || !authVerification) {
      return;
    }

    const code = authVerificationCode.trim();
    if (!code) {
      setAuthMessage("Enter the verification code first.");
      return;
    }

    setIsVerifyingAuthCode(true);
    setAuthMessage(null);

    try {
      const { data, error } = await browserSupabase.auth.verifyOtp({
        email: authVerification.email,
        token: code,
        type: "email",
      });

      if (error) {
        throw error;
      }

      const verificationMode = authVerification.mode;
      const inviteCode = authVerification.inviteCode;

      setAuthVerification(null);
      setAuthVerificationCode("");
      setAuthPassword("");
      setAuthConfirmPassword("");
      setAuthInviteCode("");

      if (data.session?.access_token && inviteCode) {
        await finishInviteJoinWithToken(inviteCode, data.session.access_token);
      }
      setAuthMessage(
        verificationMode === "signup"
          ? "Your account is verified and ready."
          : "Two-factor check complete. Welcome back.",
      );
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Could not verify that code.");
    } finally {
      setIsVerifyingAuthCode(false);
    }
  }

  async function handleResendAuthCode() {
    if (!authVerification) {
      return;
    }

    setIsResendingAuthCode(true);
    setAuthMessage(null);

    try {
      await sendEmailCode(authVerification.email);
      setAuthMessage("We sent a fresh verification code.");
    } catch (error) {
      setAuthMessage(error instanceof Error ? error.message : "Could not resend the code.");
    } finally {
      setIsResendingAuthCode(false);
    }
  }

  async function handleSignOut() {
    if (!browserSupabase) {
      return;
    }

    await browserSupabase.auth.signOut();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(activeGroupStorageKey);
    }
    setSelectedGroupId("");
    setSurface("welcome");
  }

  function handleSelectGroup(groupId: string) {
    const targetGroupStatus = comingSoonGroups.find((group) => group.id === groupId)?.status;
    const targetViewerRole = comingSoonGroups.find((group) => group.id === groupId)?.viewerRole;
    if (viewer?.role === "student" && targetViewerRole !== "admin" && targetGroupStatus && targetGroupStatus !== "live") {
      setSurface("coming-soon");
      setComingSoonMessage(`ðŸ”’ ${getGroupStatusLabel(targetGroupStatus)}`);
      setIsSidebarOpen(false);
      return;
    }

    setSelectedGroupId(groupId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(activeGroupStorageKey, groupId);
    }
    setGroupActionMessage(null);
    setIsSidebarOpen(false);
  }

  async function handleApplyToGroup(groupId: string) {
    setActingComingSoonGroupId(groupId);
    setComingSoonMessage(null);

    try {
      const response = await fetchWithAuth(`/api/groups/coming-soon/${groupId}/apply`, {
        method: "POST",
      });
      const payload = (await response.json()) as { error?: string; message?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not apply to this group.");
      }

      setComingSoonMessage(payload.message ?? "Application sent.");
      await loadComingSoonGroups();
    } catch (error) {
      setComingSoonMessage(error instanceof Error ? error.message : "Could not apply to this group.");
    } finally {
      setActingComingSoonGroupId(null);
    }
  }

  async function handleSetGroupStatus(groupId: string, status: GroupStatus) {
    setActingComingSoonGroupId(groupId);
    setComingSoonMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/groups/${groupId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      const payload = (await response.json()) as { error?: string; message?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update group status.");
      }

      setComingSoonMessage(payload.message ?? "Group status updated.");
      await loadComingSoonGroups();
    } catch (error) {
      setComingSoonMessage(error instanceof Error ? error.message : "Could not update group status.");
    } finally {
      setActingComingSoonGroupId(null);
    }
  }

  function handleRequestGroupStatusChange(
    groupId: string,
    groupName: string,
    nextStatus: GroupStatus,
  ) {
    const group = comingSoonGroups.find((entry) => entry.id === groupId);
    if (group?.status === nextStatus) {
      return;
    }

    setGroupStatusConfirmation({ groupId, groupName, nextStatus });
  }

  async function handleConfirmGroupStatusChange() {
    if (!groupStatusConfirmation) {
      return;
    }

    const { groupId, nextStatus } = groupStatusConfirmation;
    setGroupStatusConfirmation(null);
    await handleSetGroupStatus(groupId, nextStatus);
  }

  async function handleReviewGroupApplication(
    applicationId: string,
    decision: "accepted" | "refused",
  ) {
    setActingGroupApplicationId(applicationId);
    setComingSoonMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/group-applications/${applicationId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ decision }),
      });
      const payload = (await response.json()) as { error?: string; message?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update this application.");
      }

      setComingSoonMessage(payload.message ?? "Application updated.");
      await Promise.all([loadComingSoonGroups(), loadLiveState()]);
    } catch (error) {
      setComingSoonMessage(
        error instanceof Error ? error.message : "Could not update this application.",
      );
    } finally {
      setActingGroupApplicationId(null);
    }
  }

  function resetHomeworkDraft() {
    setNewHomeworkTitle("");
    setNewHomeworkDueDate("");
    setNewHomeworkText("");
    setNewHomeworkImage(null);
  }

  function openHomeworkUploadChoice() {
    resetHomeworkDraft();
    setHomeworkMessage(null);
    setHomeworkUploadChoiceOpen(true);
  }

  function openHomeworkCreator(mode: "text" | "image") {
    setHomeworkUploadMode(mode);
    setHomeworkUploadChoiceOpen(false);
    setIsHomeworkCreateOpen(true);
  }

  async function handleHomeworkImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setHomeworkMessage("Choose an image file for this homework.");
      event.target.value = "";
      return;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Could not read this image."));
      reader.readAsDataURL(file);
    });

    setNewHomeworkImage({
      name: file.name,
      dataUrl,
      contentType: file.type || "image/*",
    });
    setNewHomeworkTitle((current) => current || file.name);
  }

  function handleAddHomework() {
    const title = newHomeworkTitle.trim();
    const topicId = selectedHomeworkTopicId || (categoryOptions[0]?.id ?? "");
    const text = newHomeworkText.trim();

    if (!title) {
      setHomeworkMessage("Enter a homework title first.");
      return;
    }

    if (!topicId) {
      setHomeworkMessage("Choose a category before adding homework.");
      return;
    }

    if (homeworkUploadMode === "text" && !text) {
      setHomeworkMessage("Enter homework text before saving.");
      return;
    }

    if (homeworkUploadMode === "image" && !newHomeworkImage) {
      setHomeworkMessage("Choose an image before saving.");
      return;
    }

    setHomeworkItems((current) => [
      ...current,
      {
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}`,
        title,
        dueDate: newHomeworkDueDate,
        topicId,
        attachmentType: homeworkUploadMode,
        attachmentText: homeworkUploadMode === "text" ? text : null,
        attachmentDataUrl: homeworkUploadMode === "image" ? newHomeworkImage?.dataUrl ?? null : null,
        attachmentName:
          homeworkUploadMode === "image"
            ? newHomeworkImage?.name ?? title
            : `${title}.txt`,
        attachmentContentType:
          homeworkUploadMode === "image"
            ? newHomeworkImage?.contentType ?? "image/*"
            : "text/plain; charset=utf-8",
        isTurnedIn: false,
        readStudentIds: [],
        isPinned: false,
        groupId: liveState?.group.id ?? "",
        groupName: liveState?.group.name ?? "Study group",
      },
    ]);
    resetHomeworkDraft();
    setIsHomeworkCreateOpen(false);
    setHomeworkMessage(`Added ${title}.`);
  }

  async function handleRemoveHomework(homeworkId: string) {
    const homework = combinedHomeworkItems.find((item) => item.id === homeworkId);
    if (!homework) {
      setHomeworkMessage("Homework not found.");
      return;
    }

    if (!homework.isTurnedIn) {
      setHomeworkItems((current) => current.filter((item) => item.id !== homeworkId));
      setHomeworkMessage("Removed homework.");
      return;
    }

    try {
      const response = await fetchWithAuth(`/api/admin/homeworks/${homeworkId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not remove homework.");
      }

      setHomeworkItems((current) => current.filter((item) => item.id !== homeworkId));
      setHomeworkMessage("Removed homework.");
      await loadLiveState();
    } catch (error) {
      setHomeworkMessage(error instanceof Error ? error.message : "Could not remove homework.");
    }
  }

  async function handleDeleteAllLiveHomeworks() {
    setIsDeletingAllHomework(true);
    setHomeworkMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/homeworks", {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string; deletedCount?: number };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete live homeworks.");
      }

      setHomeworkItems((current) => current.filter((homework) => !homework.isTurnedIn));
      setHomeworkMessage(`Deleted ${payload.deletedCount ?? 0} live homework${payload.deletedCount === 1 ? "" : "s"}.`);
      await loadLiveState();
    } catch (error) {
      setHomeworkMessage(error instanceof Error ? error.message : "Could not delete live homeworks.");
    } finally {
      setIsDeletingAllHomework(false);
      setDeleteAllHomeworkConfirmation(false);
    }
  }

  async function handleToggleHomeworkPin(homework: HomeworkItem) {
    if (!homework.isTurnedIn) {
      setHomeworkMessage("Turn in this homework before pinning it.");
      return;
    }

    setPinningHomeworkId(homework.id);
    setHomeworkMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/homeworks/${homework.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isPinned: !homework.isPinned }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update homework pin.");
      }

      setHomeworkMessage(!homework.isPinned ? "Homework pinned." : "Homework unpinned.");
      await loadLiveState();
    } catch (error) {
      setHomeworkMessage(error instanceof Error ? error.message : "Could not update homework pin.");
    } finally {
      setPinningHomeworkId(null);
    }
  }

  async function handleTurnInHomework(homeworkId: string) {
    const homework = combinedHomeworkItems.find((item) => item.id === homeworkId);
    if (!homework) {
      setHomeworkMessage("Choose a homework first.");
      return;
    }

    if (homework.isTurnedIn) {
      setHomeworkMessage("This homework is already turned in.");
      return;
    }

    try {
      const response = await fetchWithAuth("/api/admin/homeworks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: homework.title,
          dueDate: homework.dueDate,
          topicId: homework.topicId,
          attachmentType: homework.attachmentType,
          attachmentText: homework.attachmentText,
          attachmentDataUrl: homework.attachmentDataUrl,
          attachmentName: homework.attachmentName,
          attachmentContentType: homework.attachmentContentType,
        }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not turn in homework.");
      }

      setHomeworkItems((current) => current.filter((item) => item.id !== homeworkId));
      setHomeworkMessage("Homework turned in.");
      await loadLiveState();
    } catch (error) {
      setHomeworkMessage(error instanceof Error ? error.message : "Could not turn in homework.");
    }
  }

  function handleMarkHomeworkRead(homeworkId: string) {
    if (!viewer) {
      return;
    }

    const selectedHomework = combinedHomeworkItems.find((homework) => homework.id === homeworkId);
    if (!selectedHomework) {
      return;
    }

    setHomeworkItems((current) =>
      current.some((homework) => homework.id === homeworkId)
        ? current.map((homework) =>
            homework.id === homeworkId
              ? {
                  ...homework,
                  readStudentIds: homework.readStudentIds.includes(viewer.id)
                    ? homework.readStudentIds
                    : [...homework.readStudentIds, viewer.id],
                }
              : homework,
          )
        : [
            ...current,
            {
              ...selectedHomework,
              readStudentIds: [viewer.id],
            },
          ],
    );
    setHomeworkMessage("Marked as read.");
  }

  function handleAddDailyPlan() {
    const title = planDraftTitle.trim();
    const start = planDraftStartTime.trim();
    const end = planDraftEndTime.trim();
    const startMinutes = timeValueToMinutes(start);
    const endMinutes = timeValueToMinutes(end);

    if (!title) {
      setPlanMessage("Add a plan title first.");
      return;
    }

    if (startMinutes === null || endMinutes === null || startMinutes >= endMinutes) {
      setPlanMessage("Pick a valid start and end time.");
      return;
    }

    setDailyPlans((current) =>
      [
        ...current,
        {
          id: `plan-${Date.now()}`,
          title,
          startTime: start,
          endTime: end,
        },
      ].sort(compareDailyPlans),
    );
    setPlanDraftTitle("");
    setPlanDraftStartTime("11:00");
    setPlanDraftEndTime("12:00");
    setPlanMessage("Plan saved.");
  }

  function handleRemoveDailyPlan(planId: string) {
    setDailyPlans((current) => current.filter((plan) => plan.id !== planId));
    setPlanMessage("Plan removed.");
  }

  async function handleSaveContactInfo() {
    const nextContact = {
      email: contactDraft.email.trim(),
      phone: contactDraft.phone.trim(),
      facebook: contactDraft.facebook.trim(),
    };

    setContactMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/contact-info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextContact),
      });
      const payload = (await response.json()) as {
        contactInfo?: ContactInfo;
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save contact info.");
      }

      const savedContact = payload.contactInfo ?? nextContact;
      setContactInfo(savedContact);
      setContactDraft(savedContact);
      setContactMessage(payload.message ?? "Contact info saved.");
    } catch (error) {
      setContactMessage(error instanceof Error ? error.message : "Could not save contact info.");
    }
  }

  async function handleClearContactInfo() {
    const blank = { email: "", phone: "", facebook: "" };

    setContactMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/contact-info", {
        method: "DELETE",
      });
      const payload = (await response.json()) as {
        contactInfo?: ContactInfo;
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not remove contact info.");
      }

      setContactInfo(payload.contactInfo ?? blank);
      setContactDraft(payload.contactInfo ?? blank);
      setContactMessage(payload.message ?? "Contact info removed.");
    } catch (error) {
      setContactMessage(error instanceof Error ? error.message : "Could not remove contact info.");
    }
  }

  async function handleSaveEvent() {
    const title = eventDraft.title.trim();
    if (!title) {
      return;
    }

    const eventId =
      eventDraft.id ||
      (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`);
    const nextEvent: StudyEvent = {
      ...eventDraft,
      id: eventId,
      title,
      firstPrize: eventDraft.firstPrize.trim() || "5000 MNT",
      secondPrize: eventDraft.secondPrize.trim() || "3000 MNT",
      thirdPrize: eventDraft.thirdPrize.trim() || "1000 MNT",
      description: eventDraft.description.trim() || "Top students this week receive rewards.",
    };

    try {
      const method = eventDraft.id ? "PATCH" : "POST";
      const endpoint = eventDraft.id ? `/api/admin/events/${eventDraft.id}` : "/api/admin/events";
      const response = await fetchWithAuth(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(nextEvent),
      });
      const payload = (await response.json()) as {
        error?: string;
        event?: StudyEvent;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save event.");
      }

      const savedEvent = payload.event ?? nextEvent;
      setStudyEvents((current) =>
        current.some((event) => event.id === savedEvent.id)
          ? current.map((event) => (event.id === savedEvent.id ? savedEvent : event))
          : [savedEvent, ...current.filter((event) => event.id !== eventDraft.id)],
      );
      await loadLiveState();
    } catch {
      setStudyEvents((current) =>
        current.some((event) => event.id === eventId)
          ? current.map((event) => (event.id === eventId ? nextEvent : event))
          : [nextEvent, ...current],
      );
    }

    setEventDraft({
      id: "",
      title: "Weekly leaderboard challenge",
      startsAt: "",
      endsAt: "",
      status: "draft",
      firstPrize: "5000 MNT",
      secondPrize: "3000 MNT",
      thirdPrize: "1000 MNT",
      description: "Top students this week receive rewards.",
    });
  }

  async function handleStartEvent(eventId: string) {
    const currentEvent = allStudyEvents.find((event) => event.id === eventId);
    if (!currentEvent) {
      return;
    }

    const nextEvent = {
      ...currentEvent,
      status: currentEvent.status === "ongoing" ? "ended" : "ongoing",
    } satisfies StudyEvent;

    try {
      const response = await fetchWithAuth(`/api/admin/events/${eventId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(nextEvent),
      });
      const payload = (await response.json()) as { error?: string; event?: StudyEvent };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update event.");
      }

      const savedEvent = payload.event ?? nextEvent;
      setStudyEvents((current) =>
        current.some((event) => event.id === savedEvent.id)
          ? current.map((event) => (event.id === savedEvent.id ? savedEvent : event))
          : [savedEvent, ...current],
      );
      await loadLiveState();
    } catch {
      setStudyEvents((current) =>
        current.map((event) => (event.id === eventId ? nextEvent : event)),
      );
    }
  }

  async function handleDeleteEvent(eventId: string) {
    try {
      const response = await fetchWithAuth(`/api/admin/events/${eventId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete event.");
      }

      await loadLiveState();
    } catch {
      // Local-only draft fallback.
    } finally {
      setStudyEvents((current) => current.filter((event) => event.id !== eventId));
    }
  }

  function handleRequestEventAction(
    mode: EventActionConfirmationState["mode"],
    eventId?: string,
  ) {
    const existingEvent = eventId ? allStudyEvents.find((event) => event.id === eventId) : null;
    const title = (existingEvent?.title ?? eventDraft.title.trim()) || "this event";
    setEventActionConfirmation({ mode, eventId, title });
  }

  async function handleConfirmEventAction() {
    if (!eventActionConfirmation) {
      return;
    }

    const { mode, eventId } = eventActionConfirmation;
    setEventActionConfirmation(null);

    if (mode === "save") {
      await handleSaveEvent();
      return;
    }

    if (!eventId) {
      return;
    }

    if (mode === "delete") {
      await handleDeleteEvent(eventId);
      return;
    }

    await handleStartEvent(eventId);
  }

  function handleOpenNotification(notificationId: string) {
    setSelectedNotificationId(notificationId);
    setReadNotificationIds((current) =>
      current.includes(notificationId) ? current : [...current, notificationId],
    );
  }

  function handleMarkAllNotificationsRead() {
    setReadNotificationIds((current) => [
      ...new Set([...current, ...visibleNotifications.map((notification) => notification.id)]),
    ]);
  }

  function handleDeleteAllNotifications() {
    setNotificationDeleteConfirmation({
      mode: "all",
      title: "Delete all notifications?",
    });
  }

  function handleRequestDeleteNotification(notificationId: string, title: string) {
    setNotificationDeleteConfirmation({
      mode: "single",
      notificationId,
      title,
    });
  }

  function handleConfirmDeleteNotification() {
    if (!notificationDeleteConfirmation) {
      return;
    }

    if (notificationDeleteConfirmation.mode === "all") {
      setDeletedNotificationIds((current) => [
        ...new Set([...current, ...visibleNotifications.map((notification) => notification.id)]),
      ]);
      setSelectedNotificationId(null);
      setNotificationDeleteConfirmation(null);
      return;
    }

    if (notificationDeleteConfirmation.notificationId) {
      setDeletedNotificationIds((current) => [
        ...new Set([...current, notificationDeleteConfirmation.notificationId as string]),
      ]);
      setSelectedNotificationId(null);
    }

    setNotificationDeleteConfirmation(null);
  }

  async function handleCreateGroup() {
    if (!isOwner) {
      setGroupActionMessage("Only the owner account can create new groups.");
      return;
    }

    const name = newGroupName.trim();
    const inviteCode = newGroupInviteCode.trim().toUpperCase();

    if (!name) {
      setGroupActionMessage("Enter a new group name first.");
      return;
    }

    if (!inviteCode) {
      setGroupActionMessage("Enter a custom invite code for the new group.");
      return;
    }

    setIsCreatingGroup(true);
    setGroupActionMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/groups", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, inviteCode }),
      });

      const payload = (await response.json()) as {
        error?: string;
        group?: { id: string; name: string; inviteCode: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create the group.");
      }

      const createdGroupId = payload.group?.id ?? "";
      setNewGroupName("");
      setNewGroupInviteCode("");
      setGroupActionMessage(`Created ${payload.group?.name ?? name}. It is draft by default.`);
      setIsSecondScreenCreateOpen(false);
      await loadComingSoonGroups();

      if (createdGroupId) {
        setSelectedGroupId(createdGroupId);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(activeGroupStorageKey, createdGroupId);
        }
        return;
      }

      await loadLiveState();
    } catch (error) {
      setGroupActionMessage(error instanceof Error ? error.message : "Could not create the group.");
    } finally {
      setIsCreatingGroup(false);
    }
  }

  async function handleSaveGroupSettings() {
    if (!liveState) {
      return;
    }

    const name = groupNameDraft.trim();
    const inviteCode = groupInviteCodeDraft.trim().toUpperCase();

    if (!name) {
      setGroupActionMessage("Enter the group name you want to save.");
      return;
    }

    if (!inviteCode) {
      setGroupActionMessage("Enter the invite code you want this group to use.");
      return;
    }

    setIsSavingGroupSettings(true);
    setGroupActionMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/groups/${liveState.group.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, inviteCode }),
      });

      const payload = (await response.json()) as {
        error?: string;
        group?: { name: string; inviteCode: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update this group.");
      }

      setGroupActionMessage(`Saved changes to ${payload.group?.name ?? name}.`);
      await loadLiveState();
    } catch (error) {
      setGroupActionMessage(error instanceof Error ? error.message : "Could not update this group.");
    } finally {
      setIsSavingGroupSettings(false);
    }
  }

  function updatePracticeSetDraft(
    practiceSetId: string,
    field: keyof PracticeSetDraft,
    value: string,
  ) {
    setPracticeSetDrafts((current) => ({
      ...current,
      [practiceSetId]: {
        ...(current[practiceSetId] ?? {
          title: "",
          questionLimit: "0",
          attemptLimit: "0",
          testMode: "test",
        }),
        [field]: value,
      },
    }));
  }

  function updateQuestionDraft(
    target: "new" | string,
    field: keyof QuestionDraft,
    value: string,
  ) {
    if (target === "new") {
      setNewQuestionDraft((current) => ({
        ...current,
        [field]: value,
      }));
      return;
    }

    setQuestionDrafts((current) => ({
      ...current,
      [target]: {
        ...(current[target] ?? buildQuestionDraft()),
        [field]: value,
      },
    }));
  }

  function openCategoryCreator(target: CategoryCreateTarget) {
    setCategoryCreateTarget(target);
    setNewCategoryTitle("");
    setNewCategoryDescription("");
    setCategoryCreateMessage(null);
  }

  function closeCategoryCreator() {
    setCategoryCreateTarget(null);
    setNewCategoryTitle("");
    setNewCategoryDescription("");
    setCategoryCreateMessage(null);
  }

  function applyCreatedCategory(topicId: string, target: CategoryCreateTarget) {
    if (target.kind === "material-upload") {
      setSelectedMaterialTopicId(topicId);
      return;
    }

    if (target.kind === "homework") {
      setSelectedHomeworkTopicId(topicId);
      return;
    }

    if (target.kind === "material-edit") {
      setMaterialTopicDrafts((current) => ({
        ...current,
        [target.materialId]: topicId,
      }));
      return;
    }

    if (target.kind === "new-question") {
      updateQuestionDraft("new", "topicId", topicId);
      return;
    }

    updateQuestionDraft(target.questionId, "topicId", topicId);
  }

  async function handleCreateCategory() {
    if (!categoryCreateTarget) {
      return;
    }

    const title = newCategoryTitle.trim();
    const description = newCategoryDescription.trim();
    if (!title) {
      setCategoryCreateMessage("Enter a category name first.");
      return;
    }

    setIsSavingCategory(true);
    setCategoryCreateMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/topics", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title, description }),
      });

      const payload = (await response.json()) as {
        error?: string;
        topic?: Topic;
        created?: boolean;
      };

      if (!response.ok || !payload.topic) {
        throw new Error(payload.error ?? "Could not create the category.");
      }

      await loadLiveState();
      applyCreatedCategory(payload.topic.id, categoryCreateTarget);
      setCategoryCreateMessage(
        payload.created
          ? `Saved ${payload.topic.title}.`
          : `${payload.topic.title} already exists, so I selected it.`,
      );
      setNewCategoryTitle("");
      setNewCategoryDescription("");
      setCategoryCreateTarget(null);
    } catch (error) {
      setCategoryCreateMessage(
        error instanceof Error ? error.message : "Could not create the category.",
      );
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function handleRemoveCategory(topicId: string, surface: "materials" | "questions" | "homework") {
    const normalizedTopicId = topicId.trim();
    const setMessage =
      surface === "materials"
        ? setMaterialUploadMessage
        : surface === "homework"
          ? setHomeworkMessage
          : setQuestionMessage;

    if (!normalizedTopicId) {
      setMessage("Choose a category to remove.");
      return;
    }

    setDeletingCategoryId(normalizedTopicId);
    setMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/topics/${normalizedTopicId}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as {
        error?: string;
        topic?: { id: string; title: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not remove the category.");
      }

      await loadLiveState();
      setMessage(`Removed ${payload.topic?.title ?? "category"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove the category.");
    } finally {
      setDeletingCategoryId(null);
    }
  }

  function handleRequestRemoveCategory(
    topicId: string,
    surface: "materials" | "questions" | "homework",
  ) {
    const normalizedTopicId = topicId.trim();
    const setMessage =
      surface === "materials"
        ? setMaterialUploadMessage
        : surface === "homework"
          ? setHomeworkMessage
          : setQuestionMessage;

    if (!normalizedTopicId) {
      setMessage("Choose a category to remove.");
      return;
    }

    setCategoryDeleteConfirmation({
      topicId: normalizedTopicId,
      topicTitle: getCategoryLabel(normalizedTopicId),
      surface,
    });
  }

  async function handleConfirmRemoveCategory() {
    if (!categoryDeleteConfirmation) {
      return;
    }

    const { topicId, surface } = categoryDeleteConfirmation;
    setCategoryDeleteConfirmation(null);
    await handleRemoveCategory(topicId, surface);
  }

  function buildQuestionPayload(draft: QuestionDraft) {
    return {
      topicId: draft.topicId,
      difficulty: draft.difficulty,
      type: draft.type,
      prompt: draft.prompt,
      options: [draft.optionA, draft.optionB, draft.optionC, draft.optionD],
      correctOptionIndex: Number.parseInt(draft.correctOptionIndex || "0", 10) || 0,
      rubricText: draft.rubricText,
      modelAnswer: draft.modelAnswer,
    };
  }

  function handleCreatePracticeSet() {
    const title = newPracticeSetTitle.trim();

    if (!title) {
      setPracticeSetMessage("Enter a test name first.");
      return;
    }

    setPracticeSetMessage(null);
    setPracticeSetCreateConfirmation({ title });
  }

  async function handleConfirmCreatePracticeSet() {
    if (!practiceSetCreateConfirmation) {
      return;
    }

    const title = practiceSetCreateConfirmation.title;
    setIsCreatingPracticeSet(true);
    setPracticeSetMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/practice-sets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          description: "A full practice test for this study group.",
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        practiceSet?: { id: string; title: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create this test.");
      }

      setNewPracticeSetTitle("");
      setPracticeSetCreateConfirmation(null);
      setPracticeSetMessage(`Created ${payload.practiceSet?.title ?? title}.`);
      await loadLiveState();
      if (payload.practiceSet?.id) {
        setSelectedPracticeSetId(payload.practiceSet.id);
      }
    } catch (error) {
      setPracticeSetMessage(error instanceof Error ? error.message : "Could not create this test.");
    } finally {
      setIsCreatingPracticeSet(false);
    }
  }

  async function handleCreateQuestion() {
    if (!currentPracticeSet) {
      setQuestionMessage("Choose a test first.");
      return;
    }

    setIsCreatingQuestion(true);
    setQuestionMessage(null);

    try {
      const response = await fetchWithAuth(
        `/api/admin/practice-sets/${currentPracticeSet.id}/questions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(buildQuestionPayload(newQuestionDraft)),
        },
      );

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create the question.");
      }

      setQuestionMessage("Added the new question.");
      setNewQuestionDraft(buildQuestionDraft());
      await loadLiveState();
    } catch (error) {
      setQuestionMessage(error instanceof Error ? error.message : "Could not create the question.");
    } finally {
      setIsCreatingQuestion(false);
    }
  }

  async function handleSaveQuestion(questionId: string) {
    if (!currentPracticeSet) {
      setQuestionMessage("Choose a test first.");
      return;
    }

    const draft = questionDrafts[questionId];
    if (!draft) {
      setQuestionMessage("Open the question first, then try saving again.");
      return;
    }

    setSavingQuestionId(questionId);
    setQuestionMessage(null);

    try {
      const response = await fetchWithAuth(
        `/api/admin/practice-sets/${currentPracticeSet.id}/questions/${questionId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(buildQuestionPayload(draft)),
        },
      );

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save the question.");
      }

      setQuestionMessage("Saved the question.");
      await loadLiveState();
    } catch (error) {
      setQuestionMessage(error instanceof Error ? error.message : "Could not save the question.");
    } finally {
      setSavingQuestionId(null);
    }
  }

  function handleDeleteQuestion(questionId: string, prompt: string) {
    setQuestionDeleteConfirmation({ questionId, prompt });
    setQuestionMessage(null);
  }

  async function handleConfirmDeleteQuestion() {
    if (!questionDeleteConfirmation || !currentPracticeSet) {
      return;
    }

    const { questionId, prompt } = questionDeleteConfirmation;
    setQuestionDeleteConfirmation(null);
    setDeletingQuestionId(questionId);
    setQuestionMessage(null);

    try {
      const response = await fetchWithAuth(
        `/api/admin/practice-sets/${currentPracticeSet.id}/questions/${questionId}`,
        {
          method: "DELETE",
        },
      );

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete the question.");
      }

      setQuestionMessage(`Deleted "${prompt}".`);
      await loadLiveState();
    } catch (error) {
      setQuestionMessage(error instanceof Error ? error.message : "Could not delete the question.");
    } finally {
      setDeletingQuestionId(null);
    }
  }

  async function handleSavePracticeSet(practiceSetId: string) {
    const draft = practiceSetDrafts[practiceSetId];
    if (!draft) {
      setPracticeSetMessage("Open the test row first, then try saving again.");
      return;
    }

    const title = draft.title.trim();
    const questionLimit = Number.parseInt(draft.questionLimit || "0", 10);
    const attemptLimit = Number.parseInt(draft.attemptLimit || "0", 10);

    if (!title) {
      setPracticeSetMessage("Each test needs a name.");
      return;
    }

    if (Number.isNaN(questionLimit) || questionLimit < 0) {
      setPracticeSetMessage("Question count must be 0 or higher.");
      return;
    }

    if (Number.isNaN(attemptLimit) || attemptLimit < 0) {
      setPracticeSetMessage("Attempt limit must be 0 or higher.");
      return;
    }

    setSavingPracticeSetId(practiceSetId);
    setPracticeSetMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/practice-sets/${practiceSetId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          questionLimit,
          attemptLimit,
          testMode: draft.testMode,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        practiceSet?: { id: string; title: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save this test.");
      }

      setPracticeSetMessage(`Saved ${payload.practiceSet?.title ?? title}.`);
      await loadLiveState();
    } catch (error) {
      setPracticeSetMessage(error instanceof Error ? error.message : "Could not save this test.");
    } finally {
      setSavingPracticeSetId(null);
    }
  }

  function handleStartPracticeSet(practiceSetId: string, practiceSetTitle: string) {
    setPracticeSetStartConfirmation({
      practiceSetId,
      practiceSetTitle,
    });
    setPracticeSetMessage(null);
  }

  async function handleConfirmStartPracticeSet() {
    if (!practiceSetStartConfirmation) {
      return;
    }

    const { practiceSetId, practiceSetTitle } = practiceSetStartConfirmation;
    const draft = practiceSetDrafts[practiceSetId];
    setPracticeSetStartConfirmation(null);
    setStartingPracticeSetId(practiceSetId);
    setPracticeSetMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/practice-sets/${practiceSetId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: draft?.title?.trim() || practiceSetTitle,
          questionLimit: Number.parseInt(draft?.questionLimit || "0", 10) || 0,
          attemptLimit: Number.parseInt(draft?.attemptLimit || "0", 10) || 0,
          testMode: draft?.testMode ?? "test",
          startTest: true,
        }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not start this test.");
      }

      setPracticeSetMessage(`${practiceSetTitle} is now live for students.`);
      await loadLiveState();
    } catch (error) {
      setPracticeSetMessage(error instanceof Error ? error.message : "Could not start this test.");
    } finally {
      setStartingPracticeSetId(null);
    }
  }

  function handleDeletePracticeSet(practiceSetId: string, practiceSetTitle: string) {
    setPracticeSetDeleteConfirmation({
      practiceSetId,
      practiceSetTitle,
    });
    setPracticeSetMessage(null);
  }

  async function handleConfirmDeletePracticeSet() {
    if (!practiceSetDeleteConfirmation) {
      return;
    }

    const { practiceSetId, practiceSetTitle } = practiceSetDeleteConfirmation;

    setPracticeSetDeleteConfirmation(null);
    setDeletingPracticeSetId(practiceSetId);
    setPracticeSetMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/practice-sets/${practiceSetId}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as {
        error?: string;
        practiceSet?: { id: string; title: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete this test.");
      }

      if (selectedPracticeSetId === practiceSetId) {
        setSelectedPracticeSetId("");
      }
      setPracticeSetMessage(`Deleted ${payload.practiceSet?.title ?? practiceSetTitle}.`);
      await loadLiveState();
    } catch (error) {
      setPracticeSetMessage(error instanceof Error ? error.message : "Could not delete this test.");
    } finally {
      setDeletingPracticeSetId(null);
    }
  }

  function handleDeleteGroup(groupId: string, groupName: string) {
    setGroupDeleteConfirmation({
      groupId,
      groupName,
    });
    setGroupActionMessage(null);
  }

  async function handleConfirmDeleteGroup() {
    if (!groupDeleteConfirmation) {
      return;
    }

    const { groupId, groupName } = groupDeleteConfirmation;
    const fallbackGroupId =
      viewerGroups.find((group) => group.id !== groupId)?.id ?? "";

    setGroupDeleteConfirmation(null);
    setDeletingGroupId(groupId);
    setGroupActionMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/groups/${groupId}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as {
        error?: string;
        group?: { id: string; name: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete this group.");
      }

      if (typeof window !== "undefined") {
        if (fallbackGroupId) {
          window.localStorage.setItem(activeGroupStorageKey, fallbackGroupId);
        } else {
          window.localStorage.removeItem(activeGroupStorageKey);
        }
      }

      setSelectedGroupId(fallbackGroupId);
      setGroupActionMessage(`Deleted ${payload.group?.name ?? groupName}.`);
    } catch (error) {
      setGroupActionMessage(error instanceof Error ? error.message : "Could not delete this group.");
    } finally {
      setDeletingGroupId(null);
    }
  }

  async function handleSaveProfileSettings() {
    const fullName = settingsFullName.trim();
    if (!fullName) {
      setSettingsMessage("Enter the name you want to save.");
      return;
    }

    setIsSavingSettings(true);
    setSettingsMessage(null);

    try {
      const response = await fetchWithAuth("/api/account/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fullName, hideLeaderboardName, twoFactorEnabled }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update your profile.");
      }

      setSettingsMessage("Your NoNameStudy profile has been updated.");
      await loadLiveState();
    } catch (error) {
      setSettingsMessage(
        error instanceof Error ? error.message : "Could not update your profile.",
      );
    } finally {
      setIsSavingSettings(false);
    }
  }

  async function handleAdjustMemberScore(memberId: string, delta: number) {
    if (!Number.isFinite(delta) || Math.round(delta) === 0) {
      setScoreAdjustmentMessage("Enter a valid score amount first.");
      return;
    }

    try {
      setScoreAdjustingMemberId(memberId);
      setScoreAdjustmentMessage(null);

      const response = await fetchWithAuth(`/api/admin/scores/${memberId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ delta: Math.round(delta) }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update the score.");
      }

      setScoreAdjustmentMessage(`Score updated by ${Math.round(delta)}.`);
      await loadLiveState();
    } catch (error) {
      setScoreAdjustmentMessage(error instanceof Error ? error.message : "Could not update the score.");
    } finally {
      setScoreAdjustingMemberId(null);
    }
  }

  async function handleResetMemberScore(memberId: string) {
    try {
      setScoreAdjustingMemberId(memberId);
      setScoreAdjustmentMessage(null);

      const response = await fetchWithAuth(`/api/admin/scores/${memberId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not reset the score.");
      }

      setScoreAdjustmentMessage("Manual score changes were reset.");
      await loadLiveState();
    } catch (error) {
      setScoreAdjustmentMessage(error instanceof Error ? error.message : "Could not reset the score.");
    } finally {
      setScoreAdjustingMemberId(null);
    }
  }

  function handleRequestAdjustMemberScore(
    memberId: string,
    memberName: string,
    mode: "add" | "minus",
    delta: number,
  ) {
    if (!Number.isFinite(delta) || Math.round(delta) === 0) {
      setScoreAdjustmentMessage("Enter a valid score amount first.");
      return;
    }

    setScoreAdjustmentConfirmation({
      memberId,
      memberName,
      mode,
      delta: Math.abs(Math.round(delta)),
    });
  }

  function handleRequestResetMemberScore(memberId: string, memberName: string) {
    setScoreAdjustmentConfirmation({
      memberId,
      memberName,
      mode: "reset",
    });
  }

  async function handleConfirmScoreAdjustment() {
    if (!scoreAdjustmentConfirmation) {
      return;
    }

    const { memberId, mode, delta } = scoreAdjustmentConfirmation;
    setScoreAdjustmentConfirmation(null);

    if (mode === "reset") {
      await handleResetMemberScore(memberId);
      return;
    }

    const signedDelta = mode === "minus" ? -Math.abs(delta ?? 0) : Math.abs(delta ?? 0);
    await handleAdjustMemberScore(memberId, signedDelta);
  }

  function handleRequestDeleteAttempt(attemptId: string, title: string) {
    setAttemptDeleteConfirmation({ attemptId, title });
  }

  async function handleConfirmDeleteAttempt() {
    if (!attemptDeleteConfirmation) {
      return;
    }

    const { attemptId } = attemptDeleteConfirmation;

    try {
      setDeletingAttemptId(attemptId);
      setScoreAdjustmentMessage(null);
      setAttemptDeleteConfirmation(null);

      const response = await fetchWithAuth(`/api/admin/attempts/${attemptId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete this saved test result.");
      }

      setScoreAdjustmentMessage("Saved test result deleted.");
      await loadLiveState();
    } catch (error) {
      setScoreAdjustmentMessage(
        error instanceof Error ? error.message : "Could not delete this saved test result.",
      );
    } finally {
      setDeletingAttemptId(null);
    }
  }

  function handleRequestTwoFactorToggle(nextEnabled: boolean) {
    setTwoFactorConfirmation({ nextEnabled });
    setSettingsMessage(null);
  }

  async function handleConfirmTwoFactorToggle() {
    if (!twoFactorConfirmation) {
      return;
    }

    const nextEnabled = twoFactorConfirmation.nextEnabled;
    const fullName = settingsFullName.trim() || viewer?.fullName || "NoNameStudy user";

    setIsSavingTwoFactor(true);
    setTwoFactorConfirmation(null);
    setSettingsMessage(null);

    try {
      const response = await fetchWithAuth("/api/account/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fullName, hideLeaderboardName, twoFactorEnabled: nextEnabled }),
      });

      const payload = (await response.json()) as {
        error?: string;
        viewer?: ViewerSummary;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update two-factor settings.");
      }

      setTwoFactorEnabled(nextEnabled);
      if (payload.viewer) {
        const nextViewer = payload.viewer;
        setLiveState((current) =>
          current
            ? {
                ...current,
                viewer: nextViewer,
              }
            : current,
        );
      }
      setSettingsMessage(
        nextEnabled
          ? "Email 2FA is on. We will send a verification code when you sign in."
          : "Email 2FA is off.",
      );
    } catch (error) {
      setSettingsMessage(
        error instanceof Error ? error.message : "Could not update two-factor settings.",
      );
    } finally {
      setIsSavingTwoFactor(false);
    }
  }

  function handleRequestSavePolicy() {
    const title = policyDraftTitle.trim();
    const text = policyDraftText.trim();

    if (!title) {
      setPolicyMessage("Enter the agreement topic first.");
      return;
    }

    if (!text) {
      setPolicyMessage("The agreement text cannot be empty.");
      return;
    }

    setPolicyMessage(null);
    setPolicyUpdateConfirmation({ title, text });
  }

  async function handleConfirmSavePolicy() {
    if (!policyUpdateConfirmation) {
      return;
    }

    setIsSavingPolicy(true);
    setPolicyMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/site-policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policyUpdateConfirmation),
      });
      const payload = (await response.json()) as {
        policy?: SitePolicy;
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save the agreement.");
      }

      setPolicyUpdateConfirmation(null);
      setPolicyMessage(payload.message ?? "License and agreement updated.");
      await loadSitePolicy();
    } catch (error) {
      setPolicyMessage(error instanceof Error ? error.message : "Could not save the agreement.");
    } finally {
      setIsSavingPolicy(false);
    }
  }

  async function handleAgreeToPolicy() {
    if (!sitePolicy) {
      return;
    }

    setIsAcceptingPolicy(true);
    setPolicyMessage(null);

    try {
      const response = await fetchWithAuth("/api/account/site-policy/agree", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: sitePolicy.version }),
      });
      const payload = (await response.json()) as {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save your agreement.");
      }

      setSitePolicy((current) => (current ? { ...current, viewerAccepted: true } : current));
    } catch (error) {
      setPolicyMessage(
        error instanceof Error ? error.message : "Could not save your agreement.",
      );
    } finally {
      setIsAcceptingPolicy(false);
    }
  }

  async function handleSendAnnouncement() {
    const topic = announcementDraftTitle.trim();
    const text = announcementDraftText.trim();

    if (!topic) {
      setAnnouncementMessage("Enter the notification topic first.");
      return;
    }

    if (!text) {
      setAnnouncementMessage("The notification text cannot be empty.");
      return;
    }

    try {
      setIsSendingAnnouncement(true);
      setAnnouncementMessage(null);

      const response = await fetchWithAuth("/api/admin/announcements", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ topic, text }),
      });
      const payload = (await response.json()) as { error?: string; message?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not send the announcement.");
      }

      setAnnouncementDraftTitle("");
      setAnnouncementDraftText("");
      setAnnouncementMessage(payload.message ?? "Announcement sent to students.");
      await loadLiveState();
    } catch (error) {
      setAnnouncementMessage(error instanceof Error ? error.message : "Could not send the announcement.");
    } finally {
      setIsSendingAnnouncement(false);
    }
  }

  async function handleBanMember(memberId: string, reason: string) {
    if (!reason.trim()) {
      setBanMessage("Enter a ban reason first.");
      return;
    }

    setBanningMemberId(memberId);
    setBanMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/bans/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not ban this member.");
      }

      setBanMessage("Member banned.");
      await loadLiveState();
    } catch (error) {
      setBanMessage(error instanceof Error ? error.message : "Could not ban this member.");
    } finally {
      setBanningMemberId(null);
    }
  }

  async function handleRevokeBan(memberId: string) {
    setBanningMemberId(memberId);
    setBanMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/bans/${memberId}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not revoke this ban.");
      }

      setBanMessage("Ban revoked.");
      await loadLiveState();
    } catch (error) {
      setBanMessage(error instanceof Error ? error.message : "Could not revoke this ban.");
    } finally {
      setBanningMemberId(null);
    }
  }

  async function handleChangePassword() {
    if (!browserSupabase) {
      setSettingsMessage("Supabase is not configured yet.");
      return;
    }

    if (newPassword.length < 8) {
      setSettingsMessage("Choose a new password with at least 8 characters.");
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setSettingsMessage("Your password confirmation does not match.");
      return;
    }

    setIsSavingPassword(true);
    setSettingsMessage(null);

    try {
      const { error } = await browserSupabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        throw error;
      }

      setNewPassword("");
      setConfirmNewPassword("");
      setSettingsMessage("Your password has been updated.");
    } catch (error) {
      setSettingsMessage(
        error instanceof Error ? error.message : "Could not update your password.",
      );
    } finally {
      setIsSavingPassword(false);
    }
  }

  function handleUpdateMemberRole(memberId: string, role: "admin" | "student") {
    const member = memberDirectory.find((entry) => entry.id === memberId);

    setRoleChangeVerification({
      memberId,
      memberName: member?.name ?? "this member",
      nextRole: role,
    });
    setRoleChangeMessage(null);
  }

  async function handleConfirmRoleChange() {
    if (!roleChangeVerification) {
      return;
    }

    setIsConfirmingRoleChange(true);
    setRoleChangeMessage(null);
    setActingMemberId(roleChangeVerification.memberId);
    setMemberActionMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/members/${roleChangeVerification.memberId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role: roleChangeVerification.nextRole }),
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update this member.");
      }

      setMemberActionMessage(
        roleChangeVerification.nextRole === "admin"
          ? "That student is now an admin."
          : "That member is now a student again.",
      );
      setRoleChangeVerification(null);
      setRoleChangeMessage(null);
      await loadLiveState();
    } catch (error) {
      setRoleChangeMessage(
        error instanceof Error ? error.message : "Could not update this member.",
      );
    } finally {
      setActingMemberId(null);
      setIsConfirmingRoleChange(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    setActingMemberId(memberId);
    setMemberActionMessage(null);

    try {
      const response = await fetchWithAuth(`/api/admin/members/${memberId}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not remove this member from the group.");
      }

      setMemberActionMessage("That member has been removed from this group.");
      await loadLiveState();
    } catch (error) {
      setMemberActionMessage(
        error instanceof Error ? error.message : "Could not remove this member from the group.",
      );
    } finally {
      setActingMemberId(null);
    }
  }

  async function handleSubmitStartedTest() {
    if (!activeStudentTest) {
      return;
    }

    if (activeStudentQuestions.length === 0) {
      setStudentTestMessage("This live test does not have any active questions yet.");
      return;
    }

    setIsSubmittingTest(true);
    setStudentTestMessage(null);

    try {
      const response = await fetchWithAuth("/api/evaluate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          practiceSetId: activeStudentTest.id,
          answers: Object.values(answerState).filter((answer) =>
            activeStudentQuestions.some((question) => question.id === answer.questionId),
          ),
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        message?: string;
        evaluation?: AttemptEvaluation;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not submit this test.");
      }

      setEvaluation(payload.evaluation ?? null);
      setStudentTestMessage(
        payload.evaluation ? "Test submitted and graded." : payload.message ?? "Test submitted.",
      );
      setAnswerState({});
      setActiveStudentTestId(null);
      await loadLiveState();
    } catch (error) {
      setStudentTestMessage(error instanceof Error ? error.message : "Could not submit this test.");
    } finally {
      setIsSubmittingTest(false);
    }
  }

  function handleParticipateInTest(practiceSetId: string, practiceSetTitle: string) {
    setStudentParticipateConfirmation({
      practiceSetId,
      practiceSetTitle,
    });
    setStudentTestMessage(null);
  }

  function handleConfirmParticipateInTest() {
    if (!studentParticipateConfirmation) {
      return;
    }

    const { practiceSetId } = studentParticipateConfirmation;
    setStudentParticipateConfirmation(null);
    setActiveStudentTestId(practiceSetId);
    setAnswerState({});
    setStudentTestMessage(null);
  }

  function handleRequestSubmitStartedTest() {
    if (!activeStudentTest) {
      return;
    }

    if (activeStudentQuestions.length === 0) {
      setStudentTestMessage("This live test does not have any active questions yet.");
      return;
    }

    if (hasSubmittedStudentTest) {
      setStudentTestMessage("You have already submitted this test.");
      return;
    }

    setStudentSubmitConfirmation({
      practiceSetId: activeStudentTest.id,
      practiceSetTitle: activeStudentTest.title,
    });
    setStudentTestMessage(null);
  }

  async function handleConfirmSubmitStartedTest() {
    if (!studentSubmitConfirmation || !activeStudentTest) {
      return;
    }

    const { practiceSetId } = studentSubmitConfirmation;
    setStudentSubmitConfirmation(null);

    if (activeStudentTest.id !== practiceSetId) {
      setStudentTestMessage("That test is no longer active on this screen.");
      return;
    }

    await handleSubmitStartedTest();
  }

  async function handleJoinGroup() {
    try {
      const response = await fetchWithAuth("/api/join-group", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ inviteCode: joinCode }),
      });

      const payload = (await response.json()) as { message: string };
      setJoinResult(payload.message);

      if (response.ok) {
        await loadLiveState();
      }
    } catch (error) {
      setJoinResult(error instanceof Error ? error.message : "Could not join the group.");
    }
  }

  function openMaterialUploadChoice() {
    if (!selectedMaterialTopicId) {
      setMaterialUploadMessage("Choose a category before uploading study materials.");
      return;
    }

    setMaterialUploadMessage(null);
    setIsMaterialUploadChoiceOpen(true);
  }

  function openTextMaterialModal() {
    if (!selectedMaterialTopicId) {
      setMaterialUploadMessage("Choose a category before adding text material.");
      setIsMaterialUploadChoiceOpen(false);
      return;
    }

    setIsMaterialUploadChoiceOpen(false);
    setIsTextMaterialModalOpen(true);
    setMaterialUploadMessage(null);
  }

  function closeTextMaterialModal() {
    if (isUploadingMaterials) {
      return;
    }

    setIsTextMaterialModalOpen(false);
    setTextMaterialTitle("");
    setTextMaterialBody("");
  }

  async function handleSaveTextMaterial() {
    const title = textMaterialTitle.trim() || "Text study material";
    const text = textMaterialBody.trim();

    if (!selectedMaterialTopicId) {
      setMaterialUploadMessage("Choose a category before adding text material.");
      return;
    }

    if (!text) {
      setMaterialUploadMessage("Write the study material text before saving.");
      return;
    }

    setIsUploadingMaterials(true);
    setMaterialUploadMessage("Saving text material...");

    try {
      const formData = new FormData();
      formData.append("mode", "text");
      formData.append("topicId", selectedMaterialTopicId);
      formData.append("title", title);
      formData.append("text", text);

      const response = await fetchWithAuth("/api/materials", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error ?? "Text material upload failed.");
      }

      setIsTextMaterialModalOpen(false);
      setTextMaterialTitle("");
      setTextMaterialBody("");
      await loadLiveState();
      setMaterialUploadMessage(
        `Saved ${title} to ${getCategoryLabel(selectedMaterialTopicId)}. Tap Turn in when it is ready.`,
      );
    } catch (error) {
      setMaterialUploadMessage(
        error instanceof Error ? error.message : "Text material upload failed.",
      );
    } finally {
      setIsUploadingMaterials(false);
    }
  }

  async function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) {
      return;
    }

    setIsMaterialUploadChoiceOpen(false);

    if (!selectedMaterialTopicId) {
      setMaterialUploadMessage("Choose a category before uploading study materials.");
      event.target.value = "";
      return;
    }

    setIsUploadingMaterials(true);
    setMaterialUploadMessage(`Uploading ${files.length} image${files.length === 1 ? "" : "s"}...`);

    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("mode", "file");
        formData.append("file", file);
        formData.append("topicId", selectedMaterialTopicId);

        const response = await fetchWithAuth("/api/materials", {
          method: "POST",
          body: formData,
        });

        const payload = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(payload.error ?? `Upload failed for ${file.name}`);
        }
      }

      await loadLiveState();
      setMaterialUploadMessage(
        `Uploaded ${files.length} image${files.length === 1 ? "" : "s"} to ${getCategoryLabel(selectedMaterialTopicId)}. Tap Turn in when ready.`,
      );
    } catch (error) {
      setMaterialUploadMessage(
        error instanceof Error ? error.message : "Image upload failed.",
      );
    } finally {
      setIsUploadingMaterials(false);
      event.target.value = "";
    }
  }

  async function handleTurnInMaterial(materialId: string, title: string) {
    setTurningInMaterialId(materialId);
    setMaterialUploadMessage(`Turning in ${title}...`);

    try {
      const response = await fetchWithAuth("/api/materials/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ materialId }),
      });
      const payload = (await response.json()) as {
        processed?: number;
        results?: MaterialIngestionResult[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Material ingestion failed.");
      }

      await loadLiveState();

      const result = payload.results?.[0];
      const summary =
        result?.status === "ready"
          ? `${result.title}: turned in (${result.chunks} chunks).`
          : result
            ? `${result.title}: failed (${result.error ?? "unknown error"}).`
            : "No material was ready to turn in.";

      setMaterialUploadMessage(summary);
    } catch (error) {
      setMaterialUploadMessage(
        error instanceof Error ? error.message : "Material turn in failed.",
      );
    } finally {
      setTurningInMaterialId(null);
    }
  }

  async function handleCreateStudent() {
    setIsCreatingStudent(true);
    setStudentCreateMessage(null);

    try {
      const response = await fetchWithAuth("/api/admin/students", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fullName: newStudentName,
          email: newStudentEmail,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        message?: string;
        temporaryPassword?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not create the student.");
      }

      setStudentCreateMessage(
        `${payload.message ?? "Student created."} Temporary password: ${payload.temporaryPassword ?? "generated on server"}`,
      );
      setNewStudentName("");
      setNewStudentEmail("");
      await loadLiveState();
    } catch (error) {
      setStudentCreateMessage(error instanceof Error ? error.message : "Student creation failed.");
    } finally {
      setIsCreatingStudent(false);
    }
  }

  async function handleOpenMaterial(materialId: string) {
    const material = materials.find((entry) => entry.id === materialId);
    const title = material?.title ?? "Study material";

    setMaterialPreviewZoom(1);
    setMaterialPreview({
      title,
      kind: "loading",
      contentType: "",
      objectUrl: null,
      text: null,
      error: null,
    });

    try {
      const response = await fetchWithAuth(`/api/materials/${materialId}`);

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? "Could not open this material.");
      }

      const fileBlob = await response.blob();
      const contentType =
        response.headers.get("Content-Type")?.toLowerCase() || fileBlob.type.toLowerCase();
      const lowerTitle = title.toLowerCase();

      if (contentType.startsWith("text/") || lowerTitle.endsWith(".txt")) {
        setMaterialPreview({
          title,
          kind: "text",
          contentType,
          objectUrl: null,
          text: await fileBlob.text(),
          error: null,
        });
        return;
      }

      if (contentType.startsWith("image/")) {
        setMaterialPreview({
          title,
          kind: "image",
          contentType,
          objectUrl: URL.createObjectURL(fileBlob),
          text: null,
          error: null,
        });
        return;
      }

      if (contentType.includes("pdf") || lowerTitle.endsWith(".pdf")) {
        setMaterialPreview({
          title,
          kind: "pdf",
          contentType,
          objectUrl: URL.createObjectURL(fileBlob),
          text: null,
          error: null,
        });
        return;
      }

      setMaterialPreview({
        title,
        kind: "unsupported",
        contentType: contentType || "unknown file type",
        objectUrl: null,
        text: null,
        error: null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not open this material.";
      setMaterialPreview({
        title,
        kind: "error",
        contentType: "",
        objectUrl: null,
        text: null,
        error: message,
      });
    }
  }

  function adjustMaterialPreviewZoom(delta: number) {
    setMaterialPreviewZoom((current) => Math.min(2.5, Math.max(0.5, Number((current + delta).toFixed(2)))));
  }

  async function handleDeleteMaterial(materialId: string, title: string) {
    setDeleteConfirmation({
      materialId,
      title,
      step: 1,
    });
  }

  function handleAdvanceDeleteConfirmation() {
    setDeleteConfirmation((current) => {
      if (!current) {
        return null;
      }

      if (current.step === 1) {
        return {
          ...current,
          step: 2,
        };
      }

      return current;
    });
  }

  async function handleConfirmDeleteMaterial() {
    if (!deleteConfirmation) {
      return;
    }

    const { materialId, title } = deleteConfirmation;
    setDeleteConfirmation(null);

    setDeletingMaterialId(materialId);
    try {
      const response = await fetchWithAuth(`/api/materials/${materialId}`, {
        method: "DELETE",
      });

      const payload = (await response.json()) as {
        error?: string;
        material?: { title: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not remove this material.");
      }

      setMaterialUploadMessage(`Removed ${payload.material?.title ?? title}.`);
      await loadLiveState();
    } catch (error) {
      setMaterialUploadMessage(
        error instanceof Error ? error.message : "Could not remove this material.",
      );
    } finally {
      setDeletingMaterialId(null);
    }
  }

  async function handleSaveMaterialCategory(materialId: string, title: string) {
    const topicId = materialTopicDrafts[materialId]?.trim();
    if (!topicId) {
      setMaterialUploadMessage("Choose a category before saving.");
      return;
    }

    setSavingMaterialId(materialId);
    try {
      const response = await fetchWithAuth(`/api/materials/${materialId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ topicId }),
      });

      const payload = (await response.json()) as {
        error?: string;
        material?: { topicTitle?: string };
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update this category.");
      }

      setMaterialUploadMessage(
        `Updated ${title} to ${payload.material?.topicTitle ?? getCategoryLabel(topicId)}.`,
      );
      await loadLiveState();
    } catch (error) {
      setMaterialUploadMessage(
        error instanceof Error ? error.message : "Could not update this category.",
      );
    } finally {
      setSavingMaterialId(null);
    }
  }

  async function handleToggleMaterialPin(material: Material) {
    if (material.status !== "ready") {
      setMaterialUploadMessage("Turn in this material before pinning it.");
      return;
    }

    setPinningMaterialId(material.id);
    setMaterialUploadMessage(null);

    try {
      const response = await fetchWithAuth(`/api/materials/${material.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isPinned: !material.isPinned }),
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? "Could not update material pin.");
      }

      setMaterialUploadMessage(!material.isPinned ? "Material pinned." : "Material unpinned.");
      await loadLiveState();
    } catch (error) {
      setMaterialUploadMessage(error instanceof Error ? error.message : "Could not update material pin.");
    } finally {
      setPinningMaterialId(null);
    }
  }

  const selectedStudentProgress =
    currentStudent?.topicBreakdown ??
    categoryOptions.map((topic) => ({
      topicId: topic.id,
      label: topic.title,
      answered: 0,
      errors: 0,
      accuracy: 0,
    }));

  return (
    <main
      className={`min-h-screen bg-[#f7f5ef] text-[#1a1b1f] transition-[padding] duration-200 ${
        session && liveState && isSidebarOpen ? "lg:pl-[288px]" : ""
      }`}
    >
      {materialPreview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="flex max-h-[86vh] w-full max-w-3xl flex-col rounded-lg border border-black/10 bg-white shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="flex items-start justify-between gap-4 border-b border-black/10 px-5 py-4">
              <div>
                <div className="text-sm text-black/50">Study material</div>
                <h2 className="mt-1 text-xl font-semibold text-black">{materialPreview.title}</h2>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustMaterialPreviewZoom(-0.1)}
                  disabled={materialPreview.kind === "loading" || materialPreviewZoom <= 0.5}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-lg font-medium text-black/65 transition hover:bg-black/[0.03] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
                  aria-label="Zoom out"
                  title="Zoom out"
                >
                  -
                </button>
                <div className="min-w-14 text-center text-sm font-medium text-black/60">
                  {Math.round(materialPreviewZoom * 100)}%
                </div>
                <button
                  type="button"
                  onClick={() => adjustMaterialPreviewZoom(0.1)}
                  disabled={materialPreview.kind === "loading" || materialPreviewZoom >= 2.5}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-lg font-medium text-black/65 transition hover:bg-black/[0.03] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
                  aria-label="Zoom in"
                  title="Zoom in"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setMaterialPreviewZoom(1)}
                  disabled={materialPreview.kind === "loading" || materialPreviewZoom === 1}
                  className="inline-flex h-9 items-center justify-center rounded-full border border-black/10 bg-white px-3 text-sm font-medium text-black/65 transition hover:bg-black/[0.03] hover:text-black disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setMaterialPreview(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.03] hover:text-black"
                  aria-label="Close material preview"
                  title="Close"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              {materialPreview.kind === "loading" ? (
                <div className="rounded-lg border border-dashed border-black/10 px-4 py-8 text-center text-sm text-black/60">
                  Loading material...
                </div>
              ) : null}

              {materialPreview.kind === "image" && materialPreview.objectUrl ? (
                <div className="overflow-auto rounded-lg border border-black/10 bg-[#fbfaf7]">
                  <Image
                    src={materialPreview.objectUrl}
                    alt={materialPreview.title}
                    width={1600}
                    height={1600}
                    unoptimized
                    className="mx-auto block max-w-none object-contain transition-transform"
                    style={{ width: `${materialPreviewZoom * 100}%` }}
                  />
                </div>
              ) : null}

              {materialPreview.kind === "text" ? (
                <div className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                  <div
                    className="whitespace-pre-wrap break-words font-sans leading-6 text-black/75"
                    style={{ fontSize: `${0.875 * materialPreviewZoom}rem` }}
                  >
                    {materialPreview.text
                      ? renderTextWithFormulas(materialPreview.text)
                      : "This text material is empty."}
                  </div>
                </div>
              ) : null}

              {materialPreview.kind === "pdf" && materialPreview.objectUrl ? (
                <div className="overflow-auto rounded-lg border border-black/10 bg-[#fbfaf7]">
                  <iframe
                    title={materialPreview.title}
                    src={`${materialPreview.objectUrl}#zoom=${Math.round(materialPreviewZoom * 100)}`}
                    className="h-[64vh] border-0 bg-[#fbfaf7]"
                    style={{ width: `${materialPreviewZoom * 100}%`, minWidth: "100%" }}
                  />
                </div>
              ) : null}

              {materialPreview.kind === "unsupported" ? (
                <div className="rounded-lg border border-dashed border-black/10 px-4 py-8 text-center text-sm leading-6 text-black/60">
                  This material type cannot be previewed inside the app yet. Use image or text materials for an in-app preview.
                </div>
              ) : null}

              {materialPreview.kind === "error" ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-4 text-sm leading-6 text-rose-700">
                  {materialPreview.error ?? "Could not open this material."}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {deleteConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Remove material</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">
              {deleteConfirmation.step === 1 ? "Check before removing" : "Final confirmation"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              {deleteConfirmation.step === 1
                ? `You're about to remove "${deleteConfirmation.title}" from this study group. Students will no longer see it in their study materials list.`
                : `"${deleteConfirmation.title}" will be deleted from NoNameStudy. Existing saved attempts will stay, but this material will no longer be available in the library. Please confirm one more time before we remove it.`}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No, keep it
              </button>
              {deleteConfirmation.step === 1 ? (
                <button
                  type="button"
                  onClick={handleAdvanceDeleteConfirmation}
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
                >
                  Yes, continue
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleConfirmDeleteMaterial()}
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700"
                >
                  Yes, remove it
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {isMaterialUploadChoiceOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Upload study material</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Choose material type</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              Add typed notes or upload an image for this category.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={openTextMaterialModal}
                className="inline-flex min-h-24 flex-col justify-center rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4 text-left transition hover:border-[#5b7cfa] hover:bg-[#edf1ff]"
              >
                <span className="text-base font-semibold text-black">Text</span>
                <span className="mt-1 text-sm leading-5 text-black/60">Type or paste study material.</span>
              </button>
              <label className="inline-flex min-h-24 cursor-pointer flex-col justify-center rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4 text-left transition hover:border-[#5b7cfa] hover:bg-[#edf1ff]">
                <span className="text-base font-semibold text-black">Image</span>
                <span className="mt-1 text-sm leading-5 text-black/60">Upload a photo or screenshot.</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,.heic,.heif"
                  className="hidden"
                  onChange={handleFilesSelected}
                  disabled={isUploadingMaterials}
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setIsMaterialUploadChoiceOpen(false)}
                disabled={isUploadingMaterials}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-wait disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isTextMaterialModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-xl rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Text material</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Add study material text</h2>
            <div className="mt-5 grid gap-3">
              <input
                value={textMaterialTitle}
                onChange={(event) => setTextMaterialTitle(event.target.value)}
                placeholder="Material name"
                className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm text-black/65">
                <div className="min-w-0">
                  Use <span className="font-mono">$...$</span> for inline formulas and{" "}
                  <span className="font-mono">$$...$$</span> for blocks. Example:{" "}
                  <span className="font-mono">$$ax^2 + bx + c = 0$$</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTextMaterialPreviewOpen((current) => !current)}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                >
                  {isTextMaterialPreviewOpen ? "Hide preview" : "Show preview"}
                </button>
              </div>
              <textarea
                value={textMaterialBody}
                onChange={(event) => setTextMaterialBody(event.target.value)}
                placeholder="Paste or type the study material here"
                className="min-h-56 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
              />
              {isTextMaterialPreviewOpen ? (
                <div className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-black/45">
                    Preview
                  </div>
                  <div className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-black/75">
                    {textMaterialBody.trim()
                      ? renderTextWithFormulas(textMaterialBody)
                      : "Start typing to preview formulas."}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={closeTextMaterialModal}
                disabled={isUploadingMaterials}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-wait disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveTextMaterial()}
                disabled={isUploadingMaterials}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
              >
                {isUploadingMaterials ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {roleChangeVerification ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-lg rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Confirm role change</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">
              {roleChangeVerification.nextRole === "admin"
                ? "Confirm admin promotion"
                : "Confirm admin demotion"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              {roleChangeVerification.nextRole === "admin"
                ? `You're about to give "${roleChangeVerification.memberName}" admin access in this group. That means they can manage members, materials, and study data.`
                : `You're about to remove admin access from "${roleChangeVerification.memberName}" and move them back to student access.`}
            </p>
            <p className="mt-3 text-sm leading-6 text-black/65">
              Please confirm one more time before we change this person's permissions.
            </p>

            {roleChangeMessage ? (
              <div className="mt-4 rounded-lg border border-[#f0d1c6] bg-[#fff4ef] px-4 py-3 text-sm text-[#9a4c2a]">
                {roleChangeMessage}
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRoleChangeVerification(null);
                  setRoleChangeMessage(null);
                }}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRoleChange()}
                disabled={isConfirmingRoleChange}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isConfirmingRoleChange ? "Saving..." : "Yes"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {groupDeleteConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Delete group</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Remove this study group?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              You're about to delete <span className="font-semibold text-black">"{groupDeleteConfirmation.groupName}"</span>.
              This removes the group, its invite code, memberships, materials, and practice records tied to that group.
            </p>
            <p className="mt-3 text-sm leading-6 text-black/65">
              Please confirm one more time before we remove it.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupDeleteConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteGroup()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {practiceSetDeleteConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Delete test</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Remove this practice test?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              You're about to delete <span className="font-semibold text-black">"{practiceSetDeleteConfirmation.practiceSetTitle}"</span>.
              Students will no longer be able to start it, and attempts tied to this test will be removed with it.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPracticeSetDeleteConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeletePracticeSet()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {attemptDeleteConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Delete saved test result</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Remove this test result?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              You're about to delete <span className="font-semibold text-black">"{attemptDeleteConfirmation.title}"</span>.
              This removes the saved test result, answers, and AI feedback tied to it.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setAttemptDeleteConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteAttempt()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {scoreAdjustmentConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Manual score controls</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">
              {scoreAdjustmentConfirmation.mode === "reset"
                ? "Reset manual score?"
                : scoreAdjustmentConfirmation.mode === "add"
                  ? "Add score?"
                  : "Minus score?"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              {scoreAdjustmentConfirmation.mode === "reset"
                ? `You're about to reset all manual score changes for "${scoreAdjustmentConfirmation.memberName}".`
                : `You're about to ${
                    scoreAdjustmentConfirmation.mode === "add" ? "add" : "subtract"
                  } ${scoreAdjustmentConfirmation.delta} point${
                    scoreAdjustmentConfirmation.delta === 1 ? "" : "s"
                  } for "${scoreAdjustmentConfirmation.memberName}".`}
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setScoreAdjustmentConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmScoreAdjustment()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {practiceSetStartConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Start test</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Make this test live?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              Once you start <span className="font-semibold text-black">"{practiceSetStartConfirmation.practiceSetTitle}"</span>, students will be able to see it and tap Participate.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setPracticeSetStartConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmStartPracticeSet()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {studentParticipateConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Participate</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Start this test now?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              You are about to enter <span className="font-semibold text-black">"{studentParticipateConfirmation.practiceSetTitle}"</span>.
              Once you submit, you will not be able to participate in this test a second time.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setStudentParticipateConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => handleConfirmParticipateInTest()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {studentSubmitConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Submit test</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Submit your answers?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              You are about to submit <span className="font-semibold text-black">"{studentSubmitConfirmation.practiceSetTitle}"</span>.
              After this, this test will count as your one participation and you will not be able to retake it.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setStudentSubmitConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSubmitStartedTest()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {groupStatusConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Group status</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">
              Change {groupStatusConfirmation.groupName}?
            </h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              Set this group to {getGroupStatusLabel(groupStatusConfirmation.nextStatus)}?
              Invite codes only work for students when a group is live.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupStatusConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmGroupStatusChange()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {questionDeleteConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Delete question</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Remove this question?</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              You're about to remove this question from the selected test. Students will stop seeing it as soon as you confirm.
            </p>
            <div className="mt-3 rounded-lg bg-[#fbfaf7] px-4 py-3 text-sm text-black/70">
              {questionDeleteConfirmation.prompt}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuestionDeleteConfirmation(null)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteQuestion()}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {homeworkUploadChoiceOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/50">Add homework</div>
            <h2 className="mt-2 text-2xl font-semibold text-black">Choose homework type</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">
              Attach typed text or an image for students to open and mark as read.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => openHomeworkCreator("text")}
                className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4 text-left transition hover:bg-black/[0.03]"
              >
                <div className="font-medium text-[#1a1b1f]">Text</div>
                <div className="mt-2 text-sm leading-6 text-black/60">Write the homework instructions.</div>
              </button>
              <button
                type="button"
                onClick={() => openHomeworkCreator("image")}
                className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4 text-left transition hover:bg-black/[0.03]"
              >
                <div className="font-medium text-[#1a1b1f]">Image</div>
                <div className="mt-2 text-sm leading-6 text-black/60">Attach a photo or screenshot.</div>
              </button>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setHomeworkUploadChoiceOpen(false)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isHomeworkCreateOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-6 py-6 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm text-black/55">Homework</div>
                <h2 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">
                  Add {homeworkUploadMode === "text" ? "text" : "image"} homework
                </h2>
                <p className="mt-2 text-sm leading-6 text-black/60">
                  Save a homework item in {getCategoryLabel(selectedHomeworkTopicId)}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsHomeworkCreateOpen(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.04] hover:text-black"
                aria-label="Close homework dialog"
                title="Close"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="mt-5 space-y-3">
              <input
                value={newHomeworkTitle}
                onChange={(event) => setNewHomeworkTitle(event.target.value)}
                placeholder="Homework title"
                className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
              />
              <input
                type="date"
                value={newHomeworkDueDate}
                onChange={(event) => setNewHomeworkDueDate(event.target.value)}
                className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
              />
              {homeworkUploadMode === "text" ? (
                <textarea
                  value={newHomeworkText}
                  onChange={(event) => setNewHomeworkText(event.target.value)}
                  placeholder="Homework text"
                  className="min-h-36 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                />
              ) : (
                <div className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => void handleHomeworkImageChange(event)}
                    className="w-full text-sm text-black/65"
                  />
                  {newHomeworkImage ? (
                    <div className="mt-3 overflow-hidden rounded-lg border border-black/10 bg-white">
                      <Image
                        src={newHomeworkImage.dataUrl}
                        alt={newHomeworkImage.name}
                        width={1200}
                        height={1200}
                        unoptimized
                        className="max-h-52 w-full object-contain"
                      />
                    </div>
                  ) : null}
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsHomeworkCreateOpen(false)}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddHomework}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de]"
              >
                Save homework
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {homeworkPreview ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-5">
          <div className="flex max-h-[86vh] w-full max-w-2xl flex-col rounded-lg border border-black/10 bg-white shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="flex items-start justify-between gap-4 border-b border-black/10 px-5 py-4">
              <div>
                <div className="text-sm text-black/50">Homework</div>
                <h2 className="mt-1 text-xl font-semibold text-black">{homeworkPreview.title}</h2>
                <div className="mt-1 text-sm text-black/55">
                  To do date: {formatHomeworkDueDate(homeworkPreview.dueDate)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHomeworkPreview(null)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.03] hover:text-black"
                aria-label="Close homework preview"
                title="Close"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              {homeworkPreview.attachmentType === "text" ? (
                <div className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                  <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-6 text-black/75">
                    {homeworkPreview.attachmentText || "No text was attached."}
                  </pre>
                </div>
              ) : homeworkPreview.attachmentDataUrl ? (
                <div className="overflow-auto rounded-lg border border-black/10 bg-[#fbfaf7]">
                  <Image
                    src={homeworkPreview.attachmentDataUrl}
                    alt={homeworkPreview.attachmentName ?? homeworkPreview.title}
                    width={1600}
                    height={1600}
                    unoptimized
                    className="mx-auto block max-h-[58vh] object-contain"
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-black/10 px-4 py-8 text-center text-sm text-black/60">
                  No image was attached.
                </div>
              )}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-black/10 px-5 py-4">
              {viewer?.role === "admin" ? (
                <button
                  type="button"
                  onClick={() => {
                    handleTurnInHomework(homeworkPreview.id);
                    setHomeworkPreview(null);
                  }}
                  disabled={homeworkPreview.isTurnedIn}
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {homeworkPreview.isTurnedIn ? "Turned in" : "Turn in"}
                </button>
              ) : null}
              {viewer?.role === "student" ? (
                <button
                  type="button"
                  onClick={() => {
                    handleMarkHomeworkRead(homeworkPreview.id);
                    setHomeworkPreview(null);
                  }}
                  disabled={homeworkPreview.readStudentIds.includes(viewer.id)}
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {homeworkPreview.readStudentIds.includes(viewer.id) ? "Read" : "Mark as read"}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {categoryCreateTarget ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-5 py-5 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-sm text-black/55">Add category</div>
                <h2 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">New reusable category</h2>
              </div>
              <button
                type="button"
                onClick={closeCategoryCreator}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.04] hover:text-black"
                aria-label="Close category dialog"
                title="Close"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <input
              value={newCategoryTitle}
              onChange={(event) => setNewCategoryTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void handleCreateCategory();
                }
              }}
              placeholder="Category name"
              className="mt-5 h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
              autoFocus
            />
            <textarea
              value={newCategoryDescription}
              onChange={(event) => setNewCategoryDescription(event.target.value)}
              placeholder="Add description"
              className="mt-3 min-h-24 w-full resize-none rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm outline-none transition focus:border-[#5b7cfa]"
            />
            {categoryCreateMessage ? (
              <div className="mt-3 rounded-lg border border-[#d8e0ff] bg-[#f3f6ff] px-4 py-3 text-sm text-[#2943a5]">
                {categoryCreateMessage}
              </div>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeCategoryCreator}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreateCategory()}
                disabled={isSavingCategory}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
              >
                {isSavingCategory ? "Saving..." : "Save category"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {practiceSetCreateConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-5">
          <div className="w-full max-w-md rounded-lg border border-black/10 bg-white px-5 py-5 shadow-[0_20px_80px_rgba(0,0,0,0.18)]">
            <div className="text-sm text-black/55">Create test</div>
            <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">
              {practiceSetCreateConfirmation.title}
            </h2>
            <div className="mt-4 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
              <div className="text-sm font-medium text-[#1a1b1f]">Add questions</div>
              <p className="mt-2 text-sm leading-6 text-black/60">
                After creating this test, it will open in the question editor so you can save Test or Free answer questions.
              </p>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPracticeSetCreateConfirmation(null)}
                disabled={isCreatingPracticeSet}
                className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-wait disabled:opacity-60"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCreatePracticeSet()}
                disabled={isCreatingPracticeSet}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
              >
                {isCreatingPracticeSet ? "Creating..." : "Yes"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {session && liveState ? (
        <>
          {!isSidebarOpen ? (
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="fixed left-4 top-4 z-[55] inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white text-black/70 shadow-[0_10px_24px_rgba(26,27,31,0.12)] transition hover:bg-black/[0.04] hover:text-black"
              aria-label="Open menu"
              title="Open menu"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          ) : null}

          {isSidebarOpen ? (
            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="fixed inset-0 z-[55] bg-black/30"
              aria-label="Close menu overlay"
            />
          ) : null}

          <aside
            className={`fixed inset-y-0 left-0 z-[60] flex w-[288px] flex-col border-r border-black/10 bg-white shadow-[0_10px_28px_rgba(26,27,31,0.12)] transition-transform duration-200 ${
              isSidebarOpen ? "translate-x-0" : "-translate-x-full"
            }`}
          >
          <div className="relative border-b border-black/10 bg-[#fbfaf7] px-4 py-4">
            <div>
              <div className="pr-24">
                <div className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">
                  Menu
                </div>
                <div className="mt-1 text-base font-semibold text-[#1a1b1f]">
                  {secondScreenGreeting}
                </div>
                <div className="mt-0.5 text-xs text-black/50">{secondScreenDateTime}</div>
              </div>
              <div className="absolute right-3 top-3">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.04] hover:text-black"
                  aria-label="Close menu"
                  title="Close menu"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            </div>

            {groupActionMessage ? (
              <div className="mt-2 rounded-md border border-[#d8e0ff] bg-[#f3f6ff] px-2.5 py-2 text-xs text-[#2943a5]">
                {groupActionMessage}
              </div>
            ) : null}
            {ongoingEventGroups.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {ongoingEventGroups.map((group) => (
                  <button
                    type="button"
                    key={`ongoing-${group.id}`}
                    onClick={() => {
                      handleSelectGroup(group.id);
                      setSurface("events");
                      setIsSidebarOpen(false);
                    }}
                    className="w-full rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-left text-xs font-medium text-amber-800"
                  >
                    Event ongoing {group.name}
                    <div className="mt-0.5 truncate font-normal text-amber-700">{group.ongoingEventTitle}</div>
                  </button>
                ))}
              </div>
            ) : ongoingEvent ? (
              <button
                type="button"
                onClick={() => {
                  setSurface("events");
                  setIsSidebarOpen(false);
                }}
                className="mt-2 w-full rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-left text-xs font-medium text-amber-800"
              >
                Event ongoing
                <div className="mt-0.5 truncate font-normal text-amber-700">{ongoingEvent.title}</div>
              </button>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">Groups</div>
              <div className="text-xs text-black/40">{viewerGroups.length}</div>
            </div>
            <div className="space-y-1.5">
              {viewerGroups.length > 0 ? (
                viewerGroups.map((group) => (
                  <button
                    type="button"
                    key={group.id}
                    onClick={() => handleSelectGroup(group.id)}
                    className={`grid w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md border px-2.5 py-2 text-left transition ${
                      activeSidebarGroupId === group.id
                        ? "border-[#5b7cfa] bg-[#edf1ff]"
                        : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-semibold text-[#3d58c8]">
                      {group.name.trim()[0]?.toUpperCase() ?? "G"}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[#1a1b1f]">{group.name}</div>
                      <div className="mt-0.5 truncate text-xs text-black/50">
                        {group.role === "admin" ? "Admin access" : "Student access"}
                      </div>
                    </div>
                    {activeSidebarGroupId === group.id ? (
                      <div className="h-2 w-2 rounded-full bg-[#5b7cfa]" aria-label="Active group" />
                    ) : null}
                  </button>
                ))
              ) : (
                <div className="rounded-md border border-black/10 bg-[#fbfaf7] px-3 py-3 text-sm leading-6 text-black/55">
                  No subjects or groups yet.
                </div>
              )}
            </div>
          </div>

          {isOwner ? (
          <div className="border-t border-black/10 bg-white px-3 py-3">
            {isSecondScreenCreateOpen ? (
              <div className="mb-3 space-y-2 rounded-lg border border-black/10 bg-[#fbfaf7] px-2.5 py-2.5">
                <input
                  value={newGroupName}
                  onChange={(event) => setNewGroupName(event.target.value)}
                  placeholder="Subject or group name"
                  className="h-9 w-full rounded-md border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-[#5b7cfa]"
                />
                <input
                  value={newGroupInviteCode}
                  onChange={(event) => setNewGroupInviteCode(event.target.value.toUpperCase())}
                  placeholder="Invite code"
                  className="h-9 w-full rounded-md border border-black/10 bg-white px-3 text-sm uppercase outline-none transition focus:border-[#5b7cfa]"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateGroup()}
                  disabled={isCreatingGroup}
                  className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[#1a1b1f] px-3 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                >
                  {isCreatingGroup ? "Creating..." : "Create group"}
                </button>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setIsSecondScreenCreateOpen((current) => !current);
                setGroupActionMessage(null);
              }}
              className="ml-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#5b7cfa] text-white shadow-[0_12px_24px_rgba(91,124,250,0.3)] transition hover:bg-[#4a69de]"
              aria-label="Add subject or group"
              title="Add subject or group"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className={`h-5 w-5 transition-transform ${isSecondScreenCreateOpen ? "rotate-45" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
          ) : null}

          {viewer ? (
            <div className="border-t border-black/10 bg-[#fbfaf7] px-3 py-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1a1b1f] text-xs font-semibold text-white">
                  {getProfileInitials(viewer.fullName)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-[#1a1b1f]">{viewer.fullName}</div>
                  <div className="truncate text-xs text-black/50">{viewer.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSurface("settings")}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.04] hover:text-black"
                  aria-label="Open settings"
                  title="Open settings"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="3.2" />
                    <path d="M19.4 15a1.1 1.1 0 0 0 .22 1.21l.04.04a1.8 1.8 0 0 1 0 2.55 1.8 1.8 0 0 1-2.55 0l-.04-.04a1.1 1.1 0 0 0-1.21-.22 1.1 1.1 0 0 0-.67 1v.12A1.8 1.8 0 0 1 13.43 21h-2.86a1.8 1.8 0 0 1-1.8-1.8v-.06a1.1 1.1 0 0 0-.71-1.01 1.1 1.1 0 0 0-1.21.22l-.04.04a1.8 1.8 0 0 1-2.55 0 1.8 1.8 0 0 1 0-2.55l.04-.04a1.1 1.1 0 0 0 .22-1.21 1.1 1.1 0 0 0-1-.67H3.8A1.8 1.8 0 0 1 2 12.57v-1.14a1.8 1.8 0 0 1 1.8-1.8h.06a1.1 1.1 0 0 0 1.01-.71 1.1 1.1 0 0 0-.22-1.21l-.04-.04a1.8 1.8 0 0 1 0-2.55 1.8 1.8 0 0 1 2.55 0l.04.04a1.1 1.1 0 0 0 1.21.22h.01a1.1 1.1 0 0 0 .66-1v-.12A1.8 1.8 0 0 1 10.57 3h2.86a1.8 1.8 0 0 1 1.8 1.8v.06a1.1 1.1 0 0 0 .71 1.01 1.1 1.1 0 0 0 1.21-.22l.04-.04a1.8 1.8 0 0 1 2.55 0 1.8 1.8 0 0 1 0 2.55l-.04.04a1.1 1.1 0 0 0-.22 1.21v.01a1.1 1.1 0 0 0 1 .66h.12A1.8 1.8 0 0 1 22 11.43v1.14a1.8 1.8 0 0 1-1.8 1.8h-.06a1.1 1.1 0 0 0-1.01.63Z" />
                  </svg>
                </button>
              </div>
            </div>
          ) : null}
          </aside>
        </>
      ) : null}

      <section className="border-b border-black/10 bg-[#f1ede3]">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10">
          <header
            className="flex flex-col gap-4 rounded-lg border border-black/10 bg-white/80 px-4 py-4 shadow-[0_10px_26px_rgba(26,27,31,0.06)] sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1a1b1f] text-sm font-semibold text-white ring-4 ring-[#f1ede3]">
                NS
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-black/55">NoNameStudy</div>
                <div className="truncate text-2xl font-semibold leading-tight text-[#1a1b1f]">
                  Hello, {homeGreetingName}
                </div>
              </div>
              {liveState ? (
                <div className="w-fit max-w-full rounded-full border border-black/10 bg-[#fbfaf7] px-3 py-1.5 text-xs font-medium text-black/70 sm:ml-auto sm:max-w-[14rem] sm:px-4 sm:py-2 sm:text-sm">
                  <span className="text-black/45">Group</span>{" "}
                  <span className="text-[#1a1b1f]">{liveState.group.name}</span>
                </div>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsNotificationsOpen(true)}
                className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/10 bg-white text-black/70 transition hover:bg-black/[0.04]"
                aria-label="Open notifications"
                title="Notifications"
              >
                {unreadNotificationCount > 0 ? (
                  <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-rose-500" />
                ) : null}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              </button>
              <ThemeSwitch
                themeMode={themeMode}
                onToggle={() => setThemeMode((current) => (current === "light" ? "dark" : "light"))}
              />
            </div>
          </header>

          {false && session && liveState ? (
            <div className={`grid w-full grid-cols-1 gap-3 ${isAdmin ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => setSurface("members")}
                  className="rounded-lg border border-black/10 bg-white px-4 py-4 text-left transition hover:bg-black/[0.02]"
                >
                  <div className="text-sm text-black/55">Members</div>
                  <div className="mt-2 text-2xl font-semibold">{liveState?.group.memberCount ?? 0}</div>
                  <div className="mt-1 text-sm text-black/55">Open member controls for this group</div>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setSurface("students")}
                className="rounded-lg border border-black/10 bg-white px-4 py-4 text-left transition hover:bg-black/[0.02]"
              >
                <div className="text-sm text-black/55">Students</div>
                <div className="mt-2 text-2xl font-semibold">{liveState?.group.studentCount ?? 0}</div>
                <div className="mt-1 text-sm text-black/55">Only students from this group</div>
              </button>
              <div className="rounded-lg border border-black/10 bg-white px-4 py-4">
                <div className="text-sm text-black/55">Live groups</div>
                <div className="mt-2 text-2xl font-semibold">{liveGroupStatusCount}</div>
                <div className="mt-1 text-sm text-black/55">
                  {comingSoonCount} coming soon · {draftGroupStatusCount} draft
                </div>
              </div>
            </div>
          ) : null}

          {session && liveState ? (
            <nav className="overflow-x-auto rounded-lg border border-black/10 bg-white/80 px-2 py-2 shadow-[0_8px_20px_rgba(26,27,31,0.04)]">
              <div className="flex min-w-max items-center gap-2">
                {[
                  ...(isStudent
                    ? [
                        { key: "welcome" as const, label: "Welcome" },
                        { key: "student" as const, label: "Practice" },
                        { key: "materials" as const, label: "Study materials" },
                        { key: "homeworks" as const, label: "Home work" },
                        { key: "students" as const, label: "Students" },
                        { key: "events" as const, label: "Event" },
                        { key: "leaderboard" as const, label: "Leaderboard" },
                        { key: "coming-soon" as const, label: "Coming soon", filter: "coming_soon" as const },
                      ]
                    : [
                        { key: "coming-soon" as const, label: "Groups", filter: "all" as const },
                        { key: "coming-soon" as const, label: "Coming soon", filter: "coming_soon" as const },
                        { key: "events" as const, label: "Events" },
                        { key: "students" as const, label: "Students" },
                        { key: "leaderboard" as const, label: "Leaderboard" },
                      ]),
                  ...(isAdmin
                    ? [
                        { key: "admin" as const, label: "Admin Dashboard" },
                        { key: "bans" as const, label: "Ban page" },
                        { key: "members" as const, label: "Members" },
                        { key: "ops" as const, label: "Backend Ops" },
                      ]
                    : []),
                ].map((item) => {
                  const isActive =
                    surface === item.key &&
                    (item.key !== "coming-soon" ||
                      !("filter" in item) ||
                      groupStatusFilter === item.filter);

                  return (
                    <button
                      key={`${item.label}-${"filter" in item ? item.filter : item.key}`}
                      type="button"
                      onClick={() => {
                        if (item.key === "coming-soon" && "filter" in item) {
                          setGroupStatusFilter(item.filter);
                        }
                        setSurface(item.key);
                      }}
                      className={`rounded-md px-4 py-2 text-sm font-medium transition ${
                        isActive ? "bg-[#1a1b1f] text-white" : "text-black/70 hover:bg-black/5"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </nav>
          ) : null}
        </div>
      </section>

      <section className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10">
        {!supabaseConfigured ? (
          <div className="rounded-lg border border-[#ef8a62]/30 bg-white px-5 py-5 text-sm text-black/70">
            Supabase env values are still missing, so the real sign-in flow cannot start yet.
          </div>
        ) : null}

        {supabaseConfigured && !authReady ? (
          <div className="rounded-lg border border-black/10 bg-white px-5 py-5 text-sm text-black/60">
            Loading your NoNameStudy session...
          </div>
        ) : null}

        {bannedState ? (
          <div className="mx-auto w-full max-w-2xl rounded-lg border border-rose-200 bg-white px-6 py-6 shadow-[0_20px_60px_rgba(0,0,0,0.08)]">
            <div className="text-sm text-rose-600">Banned</div>
            <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">This account cannot use NoNameStudy</h2>
            <p className="mt-3 text-sm leading-6 text-black/65">{bannedState.message}</p>
          </div>
        ) : supabaseConfigured && authReady && !session ? (
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signIn");
                    setAuthMessage(null);
                    setAuthVerification(null);
                    setAuthVerificationCode("");
                  }}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                    authMode === "signIn"
                      ? "bg-[#1a1b1f] text-white"
                      : "bg-[#f7f5ef] text-black/65 hover:bg-black/[0.03]"
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("signUp");
                    setAuthMessage(null);
                    setAuthVerification(null);
                    setAuthVerificationCode("");
                  }}
                  className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                    authMode === "signUp"
                      ? "bg-[#1a1b1f] text-white"
                      : "bg-[#f7f5ef] text-black/65 hover:bg-black/[0.03]"
                  }`}
                >
                  Sign up
                </button>
              </div>
              <div className="mt-5 text-sm text-black/55">
                {authVerification
                  ? authVerification.mode === "signup"
                    ? "Verify sign up"
                    : "Verify sign in"
                  : authMode === "signIn"
                    ? "Sign in"
                    : "Sign up"}
              </div>
              <h2 className="mt-2 text-2xl font-semibold">
                {authVerification
                  ? "Enter your verification code"
                  : authMode === "signIn"
                    ? "Use your real NoNameStudy account"
                    : "Create a NoNameStudy account"}
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-black/65">
                {authVerification
                  ? `We sent a code to ${authVerification.email}.`
                  : authMode === "signIn"
                    ? "Admins sign in with the account they created in Supabase. Students sign in with the email and temporary password the admin created for them."
                    : "Create your account with your real name, then add a private-group invite code if an admin already shared one with you."}
              </p>
              <div className="mt-5 space-y-3">
                {authVerification ? (
                  <>
                    <input
                      value={authVerificationCode}
                      onChange={(event) => setAuthVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 8))}
                      placeholder="Verification code"
                      inputMode="numeric"
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 tracking-[0.3em] outline-none transition focus:border-[#5b7cfa]"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyAuthCode}
                      disabled={isVerifyingAuthCode}
                      className="h-11 rounded-lg bg-[#1a1b1f] px-5 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                    >
                      {isVerifyingAuthCode ? "Checking code..." : "Verify code"}
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleResendAuthCode}
                        disabled={isResendingAuthCode}
                        className="rounded-lg border border-black/10 px-4 py-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-wait disabled:opacity-60"
                      >
                        {isResendingAuthCode ? "Sending..." : "Resend code"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthVerification(null);
                          setAuthVerificationCode("");
                          setAuthMessage(null);
                        }}
                        className="rounded-lg border border-black/10 px-4 py-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                      >
                        Back
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {authMode === "signUp" ? (
                      <input
                        value={authFullName}
                        onChange={(event) => setAuthFullName(event.target.value)}
                        placeholder="Full name"
                        className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                      />
                    ) : null}
                    <input
                      value={authEmail}
                      onChange={(event) => setAuthEmail(event.target.value)}
                      placeholder="you@email.com"
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                    />
                    <input
                      type="password"
                      value={authPassword}
                      onChange={(event) => setAuthPassword(event.target.value)}
                      placeholder="Password"
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                    />
                    {authMode === "signUp" ? (
                      <>
                        <input
                          type="password"
                          value={authConfirmPassword}
                          onChange={(event) => setAuthConfirmPassword(event.target.value)}
                          placeholder="Confirm password"
                          className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                        />
                        <input
                          value={authInviteCode}
                          onChange={(event) => setAuthInviteCode(event.target.value)}
                          placeholder="Invite code (optional)"
                          className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                        />
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={authMode === "signIn" ? handleSignIn : handleSignUp}
                      disabled={isSigningIn}
                      className="h-11 rounded-lg bg-[#1a1b1f] px-5 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                    >
                      {isSigningIn
                        ? authMode === "signIn"
                          ? "Signing in..."
                          : "Creating account..."
                        : authMode === "signIn"
                          ? "Sign in"
                          : "Create account"}
                    </button>
                  </>
                )}
              </div>
              <div className="mt-3">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isSigningIn || Boolean(authVerification)}
                  className="inline-flex h-12 w-full items-center justify-center gap-3 rounded-lg bg-[#5b7cfa] px-5 text-sm font-medium text-white shadow-[0_10px_30px_rgba(91,124,250,0.22)] transition hover:bg-[#4d6ef0] hover:shadow-[0_14px_36px_rgba(91,124,250,0.28)] disabled:cursor-wait disabled:opacity-70"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/96 shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.4c-.2 1.2-.9 2.2-1.9 2.9l3.1 2.4c1.8-1.7 2.9-4.1 2.9-6.9 0-.7-.1-1.5-.2-2.2H12z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 21c2.6 0 4.8-.9 6.4-2.5l-3.1-2.4c-.9.6-2 .9-3.3.9-2.5 0-4.6-1.7-5.4-4H3.4v2.5C5 18.8 8.2 21 12 21z"
                      />
                      <path
                        fill="#4A90E2"
                        d="M6.6 13c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V6.5H3.4C2.5 8.2 2 10 2 12s.5 3.8 1.4 5.5L6.6 13z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M12 5.1c1.4 0 2.7.5 3.7 1.5l2.8-2.8C16.8 2.2 14.6 1.2 12 1.2c-3.8 0-7 2.2-8.6 5.3L6.6 9c.8-2.3 2.9-3.9 5.4-3.9z"
                      />
                    </svg>
                  </span>
                  <span>{isSigningIn ? "Connecting to Google..." : "Continue with Google"}</span>
                </button>
              </div>
              {authMessage ? <div className="mt-4 text-sm text-[#b45309]">{authMessage}</div> : null}
            </div>

            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="text-sm text-black/55">
                {authMode === "signIn" ? "What becomes real after sign-in" : "What sign-up unlocks"}
              </div>
              <div className="mt-4 space-y-3 text-sm leading-6 text-black/70">
                <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                  Student attempts save automatically under the signed-in student.
                </div>
                <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                  Admin tools unlock only for admin accounts.
                </div>
                <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                  Student analytics stay private to that student, while admins can inspect the whole group.
                </div>
                {authMode === "signUp" ? (
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    If you already have an invite code, we can try joining your private study group right after the account is created.
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}

        {session && needsGroupJoin && !liveState ? (
          <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="text-sm text-black/55">Join a private group</div>
              <h2 className="mt-2 text-2xl font-semibold">You are signed in, but not in a study group yet.</h2>
              <p className="mt-3 text-sm leading-6 text-black/65">
                Enter the invite code your admin shared with you. Once you join, your student practice view will light up automatically.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <input
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value)}
                  placeholder="Enter invite code"
                  className="h-11 flex-1 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                />
                <button
                  type="button"
                  onClick={handleJoinGroup}
                  className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white"
                >
                  Join group
                </button>
              </div>
              {joinResult ? <div className="mt-4 text-sm text-black/65">{joinResult}</div> : null}
            </div>

            <div className="rounded-lg border border-black/10 bg-white px-5 py-5 text-sm leading-6 text-black/65">
              {liveLoadError ?? "Waiting for a study-group membership."}
            </div>
          </div>
        ) : null}

        {session && !needsGroupJoin && liveLoadError && !liveState ? (
          <div className="rounded-lg border border-[#ef8a62]/30 bg-white px-5 py-5 text-sm text-[#9a3412]">
            {liveLoadError}
          </div>
        ) : null}

        {session && liveState ? (
          <div className="min-w-0">
            <aside hidden className="hidden">
              <div className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-lg border border-black/10 bg-white shadow-[0_10px_28px_rgba(26,27,31,0.05)]">
                <div className="border-b border-black/10 px-3 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">
                        Menu
                      </div>
                      <div className="mt-1 text-base font-semibold text-[#1a1b1f]">
                        {secondScreenGreeting}
                      </div>
                      <div className="mt-0.5 text-xs text-black/50">{secondScreenDateTime}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsSecondScreenCreateOpen((current) => !current);
                        setGroupActionMessage(null);
                      }}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#5b7cfa] text-white shadow-[0_8px_18px_rgba(91,124,250,0.24)] transition hover:bg-[#4a69de]"
                      aria-label="Add subject or group"
                      title="Add subject or group"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </button>
                  </div>

                  {isSecondScreenCreateOpen ? (
                    <div className="mt-3 space-y-2 rounded-lg border border-black/10 bg-[#fbfaf7] px-2.5 py-2.5">
                      <input
                        value={newGroupName}
                        onChange={(event) => setNewGroupName(event.target.value)}
                        placeholder="Subject or group name"
                        className="h-9 w-full rounded-md border border-black/10 bg-white px-3 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                      <input
                        value={newGroupInviteCode}
                        onChange={(event) => setNewGroupInviteCode(event.target.value.toUpperCase())}
                        placeholder="Invite code"
                        className="h-9 w-full rounded-md border border-black/10 bg-white px-3 text-sm uppercase outline-none transition focus:border-[#5b7cfa]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreateGroup()}
                        disabled={isCreatingGroup}
                        className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[#1a1b1f] px-3 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                      >
                        {isCreatingGroup ? "Creating..." : "Create group"}
                      </button>
                    </div>
                  ) : null}

                  {groupActionMessage ? (
                    <div className="mt-2 rounded-md border border-[#d8e0ff] bg-[#f3f6ff] px-2.5 py-2 text-xs text-[#2943a5]">
                      {groupActionMessage}
                    </div>
                  ) : null}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">Groups</div>
                    <div className="text-xs text-black/40">{viewerGroups.length}</div>
                  </div>
                  <div className="space-y-1.5">
                    {viewerGroups.length > 0 ? (
                      viewerGroups.map((group) => (
                        <button
                          type="button"
                          key={group.id}
                          onClick={() => handleSelectGroup(group.id)}
                          className={`grid w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md border px-2.5 py-2 text-left transition ${
                            activeSidebarGroupId === group.id
                              ? "border-[#5b7cfa] bg-[#edf1ff]"
                              : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                          }`}
                        >
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-semibold text-[#3d58c8]">
                            {group.name.trim()[0]?.toUpperCase() ?? "G"}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[#1a1b1f]">{group.name}</div>
                            <div className="mt-0.5 truncate text-xs text-black/50">
                              {group.role === "admin" ? "Admin access" : "Student access"}
                            </div>
                          </div>
                          {activeSidebarGroupId === group.id ? (
                            <div className="h-2 w-2 rounded-full bg-[#5b7cfa]" aria-label="Active group" />
                          ) : null}
                        </button>
                      ))
                    ) : (
                      <div className="rounded-md border border-black/10 bg-[#fbfaf7] px-3 py-3 text-sm leading-6 text-black/55">
                        No subjects or groups yet.
                      </div>
                    )}
                  </div>
                </div>

                {viewer ? (
                  <div className="border-t border-black/10 bg-[#fbfaf7] px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1a1b1f] text-xs font-semibold text-white">
                        {getProfileInitials(viewer.fullName)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[#1a1b1f]">{viewer.fullName}</div>
                        <div className="truncate text-xs text-black/50">{viewer.email}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSurface("settings")}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-black/10 bg-white text-black/65 transition hover:bg-black/[0.04] hover:text-black"
                        aria-label="Open settings"
                        title="Open settings"
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="12" r="3.2" />
                          <path d="M19.4 15a1.1 1.1 0 0 0 .22 1.21l.04.04a1.8 1.8 0 0 1 0 2.55 1.8 1.8 0 0 1-2.55 0l-.04-.04a1.1 1.1 0 0 0-1.21-.22 1.1 1.1 0 0 0-.67 1v.12A1.8 1.8 0 0 1 13.43 21h-2.86a1.8 1.8 0 0 1-1.8-1.8v-.06a1.1 1.1 0 0 0-.71-1.01 1.1 1.1 0 0 0-1.21.22l-.04.04a1.8 1.8 0 0 1-2.55 0 1.8 1.8 0 0 1 0-2.55l.04-.04a1.1 1.1 0 0 0 .22-1.21 1.1 1.1 0 0 0-1-.67H3.8A1.8 1.8 0 0 1 2 12.57v-1.14a1.8 1.8 0 0 1 1.8-1.8h.06a1.1 1.1 0 0 0 1.01-.71 1.1 1.1 0 0 0-.22-1.21l-.04-.04a1.8 1.8 0 0 1 0-2.55 1.8 1.8 0 0 1 2.55 0l.04.04a1.1 1.1 0 0 0 1.21.22h.01a1.1 1.1 0 0 0 .66-1v-.12A1.8 1.8 0 0 1 10.57 3h2.86a1.8 1.8 0 0 1 1.8 1.8v.06a1.1 1.1 0 0 0 .71 1.01 1.1 1.1 0 0 0 1.21-.22l.04-.04a1.8 1.8 0 0 1 2.55 0 1.8 1.8 0 0 1 0 2.55l-.04.04a1.1 1.1 0 0 0-.22 1.21v.01a1.1 1.1 0 0 0 1 .66h.12A1.8 1.8 0 0 1 22 11.43v1.14a1.8 1.8 0 0 1-1.8 1.8h-.06a1.1 1.1 0 0 0-1.01.63Z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </aside>

            <div className="min-w-0 space-y-8">
              {surface === "coming-soon" && viewer && liveState ? (
                <div className="space-y-6">
                  <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="text-sm text-black/55">Groups</div>
                        <h2 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">Groups</h2>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-black/65">
                          New groups start as drafts. Admins can prepare them, open applications, then make them live when students should enter.
                        </p>
                      </div>
                      <div className="grid w-full max-w-sm grid-cols-3 gap-2">
                        <div className="rounded-lg bg-[#fbfaf7] px-4 py-3">
                          <div className="text-sm text-black/55">Draft</div>
                          <div className="mt-1 text-2xl font-semibold">{draftGroupStatusCount}</div>
                        </div>
                        <div className="rounded-lg bg-[#fbfaf7] px-4 py-3">
                          <div className="text-sm text-black/55">Coming soon</div>
                          <div className="mt-1 text-2xl font-semibold">{comingSoonCount}</div>
                        </div>
                        <div className="rounded-lg bg-[#fbfaf7] px-4 py-3">
                          <div className="text-sm text-black/55">Live</div>
                          <div className="mt-1 text-2xl font-semibold">{liveGroupStatusCount}</div>
                        </div>
                      </div>
                    </div>
                    {comingSoonMessage ? (
                      <div className="mt-4 rounded-lg border border-[#d8e0ff] bg-[#f3f6ff] px-4 py-3 text-sm text-[#2943a5]">
                        {comingSoonMessage}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-black/10 bg-white px-5 py-4">
                    <div className="text-sm font-medium text-[#1a1b1f]">
                      {isAdmin ? "Manage group list" : "Browse groups"}
                    </div>
                    <select
                      value={groupStatusFilter}
                      onChange={(event) =>
                        setGroupStatusFilter(event.target.value as "all" | GroupStatus)
                      }
                      className="h-10 rounded-lg border border-black/10 bg-[#fbfaf7] px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa]"
                    >
                      <option value="all">All</option>
                      <option value="draft">Draft</option>
                      <option value="coming_soon">Coming soon</option>
                      <option value="live">Live</option>
                    </select>
                  </div>

                  {isOwner ? (
                    <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="text-sm text-black/55">Add group</div>
                          <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Create another group</h3>
                        </div>
                        <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-sm font-medium text-black/60">
                          Default: Draft
                        </div>
                      </div>
                      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_0.8fr_auto]">
                        <input
                          value={newGroupName}
                          onChange={(event) => setNewGroupName(event.target.value)}
                          placeholder="New group name"
                          className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                        />
                        <input
                          value={newGroupInviteCode}
                          onChange={(event) => setNewGroupInviteCode(event.target.value.toUpperCase())}
                          placeholder="Custom invite code"
                          className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 uppercase outline-none transition focus:border-[#5b7cfa]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCreateGroup()}
                          disabled={isCreatingGroup}
                          className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
                        >
                          {isCreatingGroup ? "Creating..." : "Add group"}
                        </button>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-black/55">
                        Admins can switch into draft or coming soon groups to prepare homeworks and study materials. Students can only use invite codes after the group is live.
                      </p>
                    </div>
                  ) : null}

                  <div className="grid gap-5 xl:grid-cols-2">
                    {visibleComingSoonGroups.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-black/10 bg-white px-5 py-6 text-sm text-black/55">
                        No groups are listed yet.
                      </div>
                    ) : (
                      visibleComingSoonGroups.map((group) => {
                        const isGroupAdmin = group.viewerRole === "admin";
                        const isAlreadyMember = Boolean(group.viewerRole);
                        const pendingApplications = group.applications.filter(
                          (application) => application.status === "pending",
                        );

                        return (
                          <div key={group.id} className="rounded-lg border border-black/10 bg-white px-5 py-5">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-xl font-semibold text-[#1a1b1f]">{group.name}</h3>
                                  <div
                                    className={`rounded-full px-3 py-1 text-xs font-medium ${getGroupStatusPillTone(group.status)}`}
                                  >
                                    {getGroupStatusLabel(group.status)}
                                  </div>
                                  {isAlreadyMember ? (
                                    <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-xs font-medium text-black/60">
                                      {group.viewerRole === "admin" ? (isOwner ? "Owner" : "Admin") : "Accepted"}
                                    </div>
                                  ) : null}
                                </div>
                                <div className="mt-3 grid gap-2 text-sm text-black/60 sm:grid-cols-3">
                                  <div>{group.memberCount} members</div>
                                  <div>{group.studentCount} students</div>
                                  <div>{pendingApplications.length} pending</div>
                                </div>
                              </div>

                              {isGroupAdmin ? (
                                <select
                                  value={group.status}
                                  onChange={(event) =>
                                    handleRequestGroupStatusChange(
                                      group.id,
                                      group.name,
                                      event.target.value as GroupStatus,
                                    )
                                  }
                                  disabled={actingComingSoonGroupId === group.id}
                                  className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa] disabled:cursor-wait disabled:opacity-70"
                                >
                                  <option value="draft">Draft</option>
                                  <option value="coming_soon">Coming soon</option>
                                  <option value="live">Live</option>
                                </select>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleApplyToGroup(group.id)}
                                  disabled={
                                    isAlreadyMember ||
                                    group.applicationStatus === "pending" ||
                                    group.applicationStatus === "accepted" ||
                                    group.applicationStatus === "refused" ||
                                    actingComingSoonGroupId === group.id
                                  }
                                  className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {isAlreadyMember
                                    ? group.status !== "live"
                                      ? `ðŸ”’ ${getGroupStatusLabel(group.status)}`
                                      : "Accepted"
                                    : group.applicationStatus === "pending"
                                      ? "Applied"
                                      : group.applicationStatus === "refused"
                                        ? "You got refused from this club"
                                        : group.applicationStatus === "accepted"
                                          ? "Accepted"
                                        : actingComingSoonGroupId === group.id
                                          ? "Applying..."
                                          : "Apply"}
                                </button>
                              )}
                            </div>

                            {isGroupAdmin ? (
                              <div className="mt-5 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="font-medium text-[#1a1b1f]">Applications</div>
                                  <select
                                    value={applicationStatusFilter}
                                    onChange={(event) =>
                                      setApplicationStatusFilter(
                                        event.target.value as "all" | "pending" | "accepted" | "refused",
                                      )
                                    }
                                    className="h-9 rounded-lg border border-black/10 bg-white px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa]"
                                  >
                                    <option value="all">All</option>
                                    <option value="pending">Applied</option>
                                    <option value="accepted">Accepted</option>
                                    <option value="refused">Refused</option>
                                  </select>
                                </div>
                                <div className="mt-3 space-y-2">
                                  {group.applications.filter(
                                    (application) =>
                                      applicationStatusFilter === "all" ||
                                      application.status === applicationStatusFilter,
                                  ).length === 0 ? (
                                    <div className="text-sm text-black/55">No applications yet.</div>
                                  ) : (
                                    group.applications
                                      .filter(
                                        (application) =>
                                          applicationStatusFilter === "all" ||
                                          application.status === applicationStatusFilter,
                                      )
                                      .map((application) => (
                                      <div
                                        key={application.id}
                                        className="grid gap-3 rounded-lg border border-black/10 bg-white px-3 py-3 sm:grid-cols-[1fr_auto]"
                                      >
                                        <div>
                                          <div className="font-medium text-[#1a1b1f]">{application.studentName}</div>
                                          <div className="mt-1 text-sm text-black/55">{application.studentEmail}</div>
                                          <div className="mt-1 text-xs text-black/45">
                                            {application.status} · {formatDate(application.createdAt)}
                                          </div>
                                        </div>
                                        {application.status === "pending" ? (
                                          <div className="flex flex-wrap gap-2">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleReviewGroupApplication(application.id, "accepted")
                                              }
                                              disabled={actingGroupApplicationId === application.id}
                                              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#1a1b1f] px-3 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-60"
                                            >
                                              Accept
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleReviewGroupApplication(application.id, "refused")
                                              }
                                              disabled={actingGroupApplicationId === application.id}
                                              className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-white px-3 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-wait disabled:opacity-60"
                                            >
                                              Refuse
                                            </button>
                                          </div>
                                        ) : null}
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                            ) : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}

              {surface === "welcome" && isStudent && liveState ? (
                <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
                  <div className="space-y-6">
                    <div className="overflow-hidden rounded-lg border border-black/10 bg-white">
                      <div className="bg-[#edf1ff] px-5 py-6">
                        <div className="text-sm font-medium text-[#3d58c8]">Welcome</div>
                        <h2 className="mt-2 text-3xl font-semibold text-[#1a1b1f]">
                          How was your day?
                        </h2>
                        <p className="mt-3 max-w-2xl text-sm leading-6 text-black/65">
                          Build your day with simple study blocks and keep the current one in sight.
                        </p>
                        <div className="mt-5 rounded-xl border border-[#cfd8ff] bg-white/75 px-4 py-4 shadow-[0_8px_24px_rgba(61,88,200,0.08)]">
                          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#3d58c8]">
                            Ongoing plan
                          </div>
                          {ongoingDailyPlan ? (
                            <div className="mt-2">
                              <div className="text-lg font-semibold text-[#1a1b1f]">
                                {formatDailyPlanWindow(ongoingDailyPlan)} {ongoingDailyPlan.title}
                              </div>
                              <div className="mt-1 text-sm text-[#3d58c8]">Ongoing</div>
                            </div>
                          ) : (
                            <div className="mt-2 text-sm text-black/60">
                              No plan is ongoing right now.
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="space-y-3 px-5 py-5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-sm text-black/55">Plans</div>
                            <div className="mt-1 text-xl font-semibold text-[#1a1b1f]">
                              {sortedDailyPlans.length} today
                            </div>
                          </div>
                          <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-sm font-medium text-black/60">
                            {ongoingDailyPlan ? "In progress" : "Ready"}
                          </div>
                        </div>
                        {sortedDailyPlans.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm leading-6 text-black/55">
                            Add your first study block below.
                          </div>
                        ) : (
                          sortedDailyPlans.map((plan) => (
                            <div
                              key={plan.id}
                              className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-4 ${
                                ongoingDailyPlan?.id === plan.id
                                  ? "border-[#b8c8ff] bg-[#f5f8ff]"
                                  : "border-black/10 bg-[#fbfaf7]"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-sm text-black/50">{formatDailyPlanWindow(plan)}</div>
                                <div className="truncate font-medium text-[#1a1b1f]">{plan.title}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveDailyPlan(plan.id)}
                                className="inline-flex h-9 items-center justify-center rounded-lg border border-rose-200 bg-white px-3 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                              >
                                Remove
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm text-black/55">Plan editor</div>
                          <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Add a study block</h3>
                        </div>
                        <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-sm font-medium text-black/60">
                          Daily
                        </div>
                      </div>

                      <div className="mt-5 grid gap-3 sm:grid-cols-[1.3fr_0.7fr_0.7fr_auto]">
                        <input
                          value={planDraftTitle}
                          onChange={(event) => {
                            setPlanDraftTitle(event.target.value);
                            if (planMessage) {
                              setPlanMessage(null);
                            }
                          }}
                          placeholder="Do homework"
                          className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                        />
                        <input
                          type="time"
                          value={planDraftStartTime}
                          onChange={(event) => {
                            setPlanDraftStartTime(event.target.value);
                            if (planMessage) {
                              setPlanMessage(null);
                            }
                          }}
                          className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                        />
                        <input
                          type="time"
                          value={planDraftEndTime}
                          onChange={(event) => {
                            setPlanDraftEndTime(event.target.value);
                            if (planMessage) {
                              setPlanMessage(null);
                            }
                          }}
                          className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                        />
                        <button
                          type="button"
                          onClick={handleAddDailyPlan}
                          className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
                        >
                          Save
                        </button>
                      </div>
                      {planMessage ? (
                        <div className="mt-3 text-sm text-black/60">{planMessage}</div>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm text-black/55">To do homeworks</div>
                        <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Due dates</h3>
                      </div>
                      <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-sm font-medium text-black/60">
                        {welcomeHomeworkItems.length} total
                      </div>
                    </div>

                    <div className="mt-5 space-y-3">
                      {activeWelcomeHomework ? (
                        <div className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <div className="font-medium text-[#1a1b1f]">{activeWelcomeHomework.title}</div>
                                <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                                  {activeWelcomeHomework.groupName}
                                </div>
                                <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                                  {activeWelcomeHomework.attachmentType === "image" ? "Image" : "Text"}
                                </div>
                                {viewer && activeWelcomeHomework.readStudentIds.includes(viewer.id) ? (
                                  <div className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                                    Read
                                  </div>
                                ) : null}
                              </div>
                              <div className="mt-2 text-sm text-black/55">
                                {formatHomeworkTimeLeft(activeWelcomeHomework.dueDate)} ·{" "}
                                {formatHomeworkDueDate(activeWelcomeHomework.dueDate)}
                              </div>
                              <div className="mt-1 text-sm text-black/55">
                                Category: {getCategoryLabel(activeWelcomeHomework.topicId)}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setWelcomeHomeworkIndex(
                                    (current) => current - 1 + welcomeHomeworkItems.length,
                                  )
                                }
                                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white text-black/70 transition hover:bg-black/[0.03]"
                                aria-label="Previous homework"
                              >
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 24 24"
                                  className="h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="m15 18-6-6 6-6" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => setWelcomeHomeworkIndex((current) => current + 1)}
                                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white text-black/70 transition hover:bg-black/[0.03]"
                                aria-label="Next homework"
                              >
                                <svg
                                  aria-hidden="true"
                                  viewBox="0 0 24 24"
                                  className="h-4 w-4"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <path d="m9 18 6-6-6-6" />
                                </svg>
                              </button>
                            </div>
                          </div>

                          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
                            <div className="text-sm text-black/55">
                              {welcomeHomeworkItems.length > 1
                                ? `${activeWelcomeHomeworkPosition + 1} of ${welcomeHomeworkItems.length}`
                                : "1 homework"}
                            </div>
                            <button
                              type="button"
                              onClick={() => setHomeworkPreview(activeWelcomeHomework)}
                              className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkHomeworkRead(activeWelcomeHomework.id)}
                              disabled={viewer ? activeWelcomeHomework.readStudentIds.includes(viewer.id) : true}
                              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#5b7cfa] px-3 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {viewer && activeWelcomeHomework.readStudentIds.includes(viewer.id)
                                ? "Read"
                                : "Mark as read"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm leading-6 text-black/55">
                          No homework is ready yet.
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSurface("homeworks")}
                      className="mt-5 inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                    >
                      View all homeworks
                    </button>
                  </div>
                </div>
              ) : null}

              {surface === "student" && isStudent && liveState ? (
          <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">
                      {activeStudentTest ? "Taking test" : "Choose a started test"}
                    </div>
                    <h2 className="mt-1 text-2xl font-semibold">{activeStudentTest?.title ?? "Choose a started test"}</h2>
                    {activeStudentTest && activeStudentTest.description ? (
                      <p className="mt-2 max-w-2xl text-sm leading-6 text-black/65">
                        {activeStudentTest.description}
                      </p>
                    ) : null}
                    {activeStudentTest ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-black/60">
                        <div className="rounded-full bg-[#edf1ff] px-3 py-1 text-[#3d58c8]">
                          {getPracticeSetModeLabel(activeStudentTest.testMode)}
                        </div>
                        <div className="rounded-full bg-[#f7f5ef] px-3 py-1">
                          {activeStudentQuestions.length} question{activeStudentQuestions.length === 1 ? "" : "s"}
                        </div>
                        <div className="rounded-full bg-[#f7f5ef] px-3 py-1">
                          {activeStudentTest.viewerAttemptCount >= 1
                            ? "Already submitted"
                            : "One participation only"}
                        </div>
                      </div>
                    ) : null}
                  </div>
                  <div className="w-full max-w-xs rounded-lg bg-[#f7f5ef] px-4 py-3 text-sm text-black/65">
                    <div className="font-medium text-black">Signed in as</div>
                    <div className="mt-2 text-base font-medium text-black">{viewer?.fullName}</div>
                    <div className="mt-1 text-sm text-black/55">{currentStudent?.attemptsCount ?? 0} saved attempts</div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-black/55">Available tests</div>
                    <h3 className="mt-1 text-xl font-semibold">{practiceSets.length} total</h3>
                  </div>
                  <div className="text-sm text-black/45">Choose one</div>
                </div>
                <div className="mt-5 space-y-3">
                  {practiceSets.map((practiceSet) => {
                    const alreadySubmitted = practiceSet.viewerAttemptCount >= 1;

                    return (
                      <div
                        key={practiceSet.id}
                        className={`grid gap-3 rounded-lg border px-4 py-4 sm:grid-cols-[1.25fr_0.75fr_0.75fr_auto] ${
                          activeStudentTest?.id === practiceSet.id
                            ? "border-[#5b7cfa] bg-[#edf1ff]"
                            : "border-black/10 bg-[#fbfaf7]"
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-medium text-[#1a1b1f]">{practiceSet.title}</div>
                            <div className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-black/55">
                              {getPracticeSetModeLabel(practiceSet.testMode)}
                            </div>
                          </div>
                          <div className="mt-1 text-sm text-black/60">{practiceSet.description}</div>
                          <div className="mt-2 text-xs text-black/50">
                            {alreadySubmitted
                              ? "You have already submitted this test."
                              : "One participation only for each student."}
                          </div>
                        </div>
                        <div className="text-sm text-black/60">
                          <div className="text-black/45">Questions</div>
                          <div className="mt-1 text-lg font-semibold text-[#1a1b1f]">
                            {getVisibleQuestionsForPracticeSet(practiceSet).length}
                          </div>
                        </div>
                        <div className="text-sm text-black/60">
                          <div className="text-black/45">Attempt rule</div>
                          <div className="mt-1 text-sm font-semibold text-[#1a1b1f]">One time only</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleParticipateInTest(practiceSet.id, practiceSet.title)}
                          disabled={alreadySubmitted}
                          className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {alreadySubmitted
                            ? "Submitted"
                            : activeStudentTest?.id === practiceSet.id
                              ? "Participating"
                              : "Participate"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {activeStudentTest ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStudentTestId(null);
                        setAnswerState({});
                        setStudentTestMessage(null);
                      }}
                      className="inline-flex h-11 items-center justify-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                    >
                      Back to test list
                    </button>
                    {studentTestMessage ? <div className="text-sm text-black/60">{studentTestMessage}</div> : null}
                  </div>

                  <div className="space-y-4">
                    {activeStudentQuestions.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-black/10 bg-white px-5 py-6 text-sm leading-6 text-black/60">
                        This live test does not have any active questions yet.
                      </div>
                    ) : (
                      activeStudentQuestions.map((question, index) => (
                        <div key={question.id} className="rounded-lg border border-black/10 bg-white px-5 py-5">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm text-black/55">
                              Question {index + 1} · {getCategoryLabel(question.topicId)}
                            </div>
                            <div className="rounded-full bg-[#f1ede3] px-3 py-1 text-xs font-medium uppercase tracking-[0.08em] text-black/60">
                              {question.difficulty}
                            </div>
                          </div>
                          <h3 className="mt-3 text-lg font-medium leading-7">{question.prompt}</h3>

                          {question.type === "multiple_choice" ? (
                            <div className="mt-4 grid gap-3">
                              {question.options.map((option) => {
                                const isSelected =
                                  answerState[question.id]?.selectedOptionId === option.id;

                                return (
                                  <button
                                    key={option.id}
                                    type="button"
                                    onClick={() => updateSelectedOption(question.id, option.id)}
                                    className={`flex min-h-12 items-center rounded-lg border px-4 py-3 text-left transition ${
                                      isSelected
                                        ? "border-[#5b7cfa] bg-[#edf1ff]"
                                        : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                                    }`}
                                  >
                                    <span className="mr-3 font-semibold">{option.label}</span>
                                    <span className="text-sm leading-6 text-black/75">{option.value}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <textarea
                              value={answerState[question.id]?.textAnswer ?? ""}
                              onChange={(event) => updateTextAnswer(question.id, event.target.value)}
                              className="mt-4 min-h-32 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                              placeholder="Write your answer here..."
                            />
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleRequestSubmitStartedTest()}
                      disabled={isSubmittingTest || !activeStudentTest || hasSubmittedStudentTest || activeStudentQuestions.length === 0}
                      className="rounded-lg bg-[#1a1b1f] px-5 py-3 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                    >
                      {isSubmittingTest ? "Submitting..." : "Submit"}
                    </button>
                    <div className="text-sm text-black/55">
                      {hasSubmittedStudentTest
                        ? "You have already submitted this test."
                        : "Submit once, and this test will count as your only participation."}
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="space-y-6">
              {false ? <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Join another private group</div>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                  <input
                    value={joinCode}
                    onChange={(event) => setJoinCode(event.target.value)}
                    placeholder="Enter invite code"
                    className="h-11 flex-1 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                  />
                  <button
                    type="button"
                    onClick={handleJoinGroup}
                    className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white"
                  >
                    Join group
                  </button>
                </div>
                {joinResult ? <div className="mt-3 text-sm text-black/65">{joinResult}</div> : null}
              </div> : null}

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-black/55">Progress snapshot</div>
                    <div className="mt-1 text-2xl font-semibold">{currentStudent?.averageScore ?? 0}%</div>
                  </div>
                  <div className="rounded-full bg-[#dff6ee] px-3 py-1 text-sm font-medium text-[#0c7a58]">
                    Private to you
                  </div>
                </div>
                <div className="mt-5 space-y-3">
                  {selectedStudentProgress.map((topicProgress) => {
                    const topic = categoryOptions.find((entry) => entry.id === topicProgress.topicId);
                    return (
                      <div key={topicProgress.topicId}>
                        <div className="flex items-center justify-between text-sm">
                          <span>{topicProgress.label}</span>
                          <span>{topicProgress.accuracy}%</span>
                        </div>
                        <div className="mt-2 h-2 rounded-full bg-black/8">
                          <div
                            className="h-2 rounded-full"
                            style={{ width: `${topicProgress.accuracy}%`, backgroundColor: topic?.color ?? "#5b7cfa" }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Latest review</div>
                {evaluation ? (
                  <div className="mt-4 space-y-4">
                    <div className="rounded-lg bg-[#f7f5ef] px-4 py-4">
                      <div className="text-sm text-black/55">Latest score</div>
                      <div className="mt-1 text-3xl font-semibold">{scorePercent}%</div>
                      <div className="mt-2 text-sm text-black/65">
                        Strengths: {evaluation.strengths.length > 0 ? evaluation.strengths.join(", ") : "Building up"}
                      </div>
                    </div>
                    {evaluation.answerFeedback.map((feedback) => (
                      <div key={feedback.questionId} className="rounded-lg border border-black/10 px-4 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="font-medium">
                            {feedback.score}/{feedback.maxScore}
                          </div>
                          <div className="text-xs uppercase tracking-[0.08em] text-black/45">
                            {feedback.isCorrect ? "On track" : "Needs work"}
                          </div>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-black/75">{feedback.summary}</p>
                        <p className="mt-2 text-sm leading-6 text-black/65">{feedback.explanation}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 text-sm leading-6 text-black/60">
                    Submit the practice set to save a real attempt and review the result.
                  </div>
                )}
              </div>

            </div>
          </div>
              ) : null}

              {surface === "homeworks" && isStudent && liveState ? (
                <div className="grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
                  <div className="order-2 space-y-6">
                    <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                      <div>
                        <div className="text-sm text-black/55">Homeworks</div>
                        <h2 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">All homeworks</h2>
                        <div className="mt-2 text-sm text-black/55">
                          One full homework page across your groups.
                        </div>
                      </div>

                      <div className="mt-5 space-y-3">
                        {studentHomeworkItems.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                            No live homework is available yet.
                          </div>
                        ) : (
                          studentHomeworkItems.map((homework) => (
                            <div
                              key={homework.id}
                              className={`grid gap-3 rounded-lg border px-4 py-4 sm:grid-cols-[1fr_auto_auto] ${
                                homework.isPinned
                                  ? "border-amber-300 bg-amber-50 shadow-[0_0_0_1px_rgba(245,158,11,0.18)]"
                                  : "border-black/10 bg-[#fbfaf7]"
                              }`}
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <div className="font-medium text-[#1a1b1f]">{homework.title}</div>
                                  {homework.isPinned ? (
                                    <div className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                      IMPORTANT
                                    </div>
                                  ) : null}
                                  <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                                    {homework.groupName}
                                  </div>
                                  <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                                    {homework.attachmentType === "image" ? "Image" : "Text"}
                                  </div>
                                  {viewer && homework.readStudentIds.includes(viewer.id) ? (
                                    <div className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
                                      Read
                                    </div>
                                  ) : null}
                                </div>
                                <div className="mt-2 text-sm text-black/55">
                                  {formatHomeworkTimeLeft(homework.dueDate)} · {formatHomeworkDueDate(homework.dueDate)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setHomeworkPreview(homework)}
                                className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMarkHomeworkRead(homework.id)}
                                disabled={viewer ? homework.readStudentIds.includes(viewer.id) : true}
                                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#5b7cfa] px-3 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {viewer && homework.readStudentIds.includes(viewer.id) ? "Read" : "Mark as read"}
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="order-1 space-y-6">
                    <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                      <div className="text-sm text-black/55">Almost due</div>
                      <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Next 2 days</h3>
                      <div className="mt-4 space-y-3">
                        {upcomingHomeworkItems.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                            Nothing is due soon.
                          </div>
                        ) : (
                          upcomingHomeworkItems.map((homework) => (
                            <button
                              key={homework.id}
                              type="button"
                              onClick={() => setHomeworkPreview(homework)}
                              className="w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4 text-left transition hover:bg-black/[0.03]"
                            >
                              <div className="font-medium text-[#1a1b1f]">{homework.title}</div>
                              <div className="mt-1 text-xs font-medium text-black/50">{homework.groupName}</div>
                              <div className="mt-1 text-sm text-black/55">
                                {formatHomeworkTimeLeft(homework.dueDate)}
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

        {surface === "materials" && isStudent && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-6">
              {false ? (
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">Study materials</div>
                    <h2 className="mt-1 text-2xl font-semibold">Ready references for this group</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-black/65">
                      Open the materials your admin uploaded for this group.
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#f7f5ef] px-4 py-3 text-sm text-black/65">
                    <div className="font-medium text-black">Available now</div>
                    <div className="mt-2 text-2xl font-semibold text-black">{materials.length}</div>
                    <div className="mt-1 text-sm text-black/55">Ready material{materials.length === 1 ? "" : "s"}</div>
                  </div>
                </div>
              </div>
              ) : null}

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-black/55">
                      {selectedMaterialLibraryCategory ? "Category page" : "Material library"}
                    </div>
                    <div className="mt-1 text-xl font-semibold">
                      {selectedMaterialLibraryCategory
                        ? selectedMaterialLibraryCategory.title
                        : "Choose a category"}
                    </div>
                  </div>
                  {selectedMaterialLibraryCategory ? (
                    <button
                      type="button"
                      onClick={() => setSelectedMaterialLibraryCategoryId(null)}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                    >
                      Back
                    </button>
                  ) : (
                    <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-sm text-black/60">
                      {materialLibraryCategories.length} categories
                    </div>
                  )}
                </div>
                <div className="mt-4 max-h-[36rem] space-y-3 overflow-y-auto pr-1">
                  {selectedMaterialLibraryCategory ? (
                    selectedMaterialLibraryCategory.materials.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                        This category does not have ready study materials yet.
                      </div>
                    ) : (
                      selectedMaterialLibraryCategory.materials.map((material) => (
                        <div
                          key={material.id}
                          className={`grid gap-3 rounded-lg border px-4 py-4 sm:grid-cols-[1.2fr_auto_auto] ${
                            material.isPinned
                              ? "border-amber-300 bg-amber-50 shadow-[0_0_0_1px_rgba(245,158,11,0.18)]"
                              : "border-black/10"
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <div className="font-medium">{material.title}</div>
                              {material.isPinned ? (
                                <div className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                  IMPORTANT
                                </div>
                              ) : null}
                            </div>
                            <div className="mt-1 text-sm text-black/60">
                              {getMaterialFormatLabel(material)} - {material.pages} page{material.pages === 1 ? "" : "s"}
                            </div>
                          </div>
                          <div
                            className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${getStatusTone(material.status)}`}
                          >
                            {material.status}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleOpenMaterial(material.id)}
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                          >
                            Open
                          </button>
                        </div>
                      ))
                    )
                  ) : (
                    <>
                      {materialLibraryCategories.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => setSelectedMaterialLibraryCategoryId(category.id)}
                          className="grid w-full gap-3 rounded-lg border border-black/10 px-4 py-4 text-left transition hover:border-[#5b7cfa] hover:bg-[#edf1ff] sm:grid-cols-[1fr_auto_auto]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{ backgroundColor: category.color }}
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-[#1a1b1f]">{category.title}</div>
                              <div className="mt-1 line-clamp-2 text-sm text-black/60">
                                {category.description || "Study materials saved in this category."}
                              </div>
                            </div>
                          </div>
                          <div className="self-center rounded-full bg-[#f7f5ef] px-3 py-1 text-sm text-black/65">
                            {category.materials.length} material{category.materials.length === 1 ? "" : "s"}
                          </div>
                          <div className="self-center text-sm font-medium text-[#3d58c8]">Open</div>
                        </button>
                      ))}
                      {materials.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                          Your admin has not published any ready study materials yet.
                        </div>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {false ? <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">How this helps</div>
                <div className="mt-4 space-y-3 text-sm leading-6 text-black/70">
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    Open the files your group uses before taking a live test or practice set.
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    Ready materials are the files your group can open before studying or taking tests.
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    If something is missing, your admin can upload more materials and organize them by category.
                  </div>
                </div>
              </div> : null}

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-black/55">Current group</div>
                    <div className="mt-1 text-xl font-semibold">{liveState.group.name}</div>
                  </div>
                  <div className="rounded-full bg-[#dff6ee] px-3 py-1 text-sm font-medium text-[#0c7a58]">
                    Student view
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Materials</div>
                    <div className="mt-2 text-2xl font-semibold">{materials.length}</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Students</div>
                    <div className="mt-2 text-2xl font-semibold">{liveState.group.studentCount}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {surface === "events" && viewer && liveState ? (
          <div className={`grid gap-8 ${isAdmin ? "xl:grid-cols-[1fr_0.95fr]" : ""}`}>
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Events</div>
                <h2 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">Leaderboard rewards</h2>
                <div className="mt-5 space-y-3">
                  {allStudyEvents.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No events are posted yet.
                    </div>
                  ) : (
                    allStudyEvents.map((event) => (
                      <div
                        key={event.id}
                        className={`rounded-lg border px-4 py-4 ${
                          event.status === "ongoing"
                            ? "border-amber-300 bg-amber-50"
                            : "border-black/10 bg-[#fbfaf7]"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-semibold text-[#1a1b1f]">{event.title}</h3>
                              <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/60">
                                {event.status === "ongoing"
                                  ? "Ongoing"
                                  : event.status === "ended"
                                    ? "Ended"
                                    : "Draft"}
                              </span>
                            </div>
                            <p className="mt-2 text-sm leading-6 text-black/65">{event.description}</p>
                            <div className="mt-3 grid gap-2 text-sm text-black/65 sm:grid-cols-3">
                              <div>Top 1: {event.firstPrize}</div>
                              <div>Top 2: {event.secondPrize}</div>
                              <div>Top 3: {event.thirdPrize}</div>
                            </div>
                            <div className="mt-2 text-xs text-black/45">
                              {event.startsAt || "No start date"} - {event.endsAt || "No end date"}
                            </div>
                          </div>
                          {isAdmin ? (
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setEventDraft(event)}
                                className="inline-flex h-10 items-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRequestEventAction(
                                    event.status === "ongoing" ? "end" : "start",
                                    event.id,
                                  )
                                }
                                className={`inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium text-white ${
                                  event.status === "ongoing"
                                    ? "bg-rose-600 hover:bg-rose-700"
                                    : "bg-[#5b7cfa] hover:bg-[#4a69de]"
                                }`}
                              >
                                {event.status === "ongoing" ? "End event" : "Start"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestEventAction("delete", event.id)}
                                className="inline-flex h-10 items-center rounded-lg border border-rose-200 bg-white px-3 text-sm font-medium text-rose-600"
                              >
                                Delete
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {isAdmin ? (
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Current standings</div>
                <div className="mt-4 space-y-2">
                  {leaderboardRows.slice(0, 3).map((entry) => (
                    <div key={`event-${entry.id}`} className="flex items-center justify-between rounded-lg bg-[#fbfaf7] px-4 py-3 text-sm">
                      <span>#{entry.rank} {entry.displayName}</span>
                      <span className="font-medium">
                        {entry.rank === 1
                          ? allStudyEvents[0]?.firstPrize ?? "5000 MNT"
                          : entry.rank === 2
                            ? allStudyEvents[0]?.secondPrize ?? "3000 MNT"
                            : allStudyEvents[0]?.thirdPrize ?? "1000 MNT"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

                <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                  <div className="text-sm text-black/55">Admin event tools</div>
                  <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Customize event</h3>
                  <div className="mt-4 grid gap-3">
                    <input
                      value={eventDraft.title}
                      onChange={(event) => setEventDraft((current) => ({ ...current, title: event.target.value }))}
                      placeholder="Event name"
                      className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                    />
                    <textarea
                      value={eventDraft.description}
                      onChange={(event) =>
                        setEventDraft((current) => ({ ...current, description: event.target.value }))
                      }
                      placeholder="Event details"
                      className="min-h-24 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm outline-none transition focus:border-[#5b7cfa]"
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="datetime-local"
                        value={eventDraft.startsAt}
                        onChange={(event) => setEventDraft((current) => ({ ...current, startsAt: event.target.value }))}
                        className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                      <input
                        type="datetime-local"
                        value={eventDraft.endsAt}
                        onChange={(event) => setEventDraft((current) => ({ ...current, endsAt: event.target.value }))}
                        className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input
                        value={eventDraft.firstPrize}
                        onChange={(event) => setEventDraft((current) => ({ ...current, firstPrize: event.target.value }))}
                        placeholder="Top 1 amount"
                        className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                      <input
                        value={eventDraft.secondPrize}
                        onChange={(event) => setEventDraft((current) => ({ ...current, secondPrize: event.target.value }))}
                        placeholder="Top 2 amount"
                        className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                      <input
                        value={eventDraft.thirdPrize}
                        onChange={(event) => setEventDraft((current) => ({ ...current, thirdPrize: event.target.value }))}
                        placeholder="Top 3 amount"
                        className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRequestEventAction("save")}
                      className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white"
                    >
                      {eventDraft.id ? "Save event" : "Draft event"}
                    </button>
                  </div>
                </div>
            </div>
            ) : null}
          </div>
        ) : null}

        {surface === "leaderboard" && viewer && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[0.95fr_1.05fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">Leaderboard</div>
                    <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">TOP 10 Students</h2>
                  </div>
                  <div className="rounded-lg bg-[#f7f5ef] px-4 py-4 text-sm text-black/70">
                    <div className="text-black/55">Your position</div>
                    <div className="mt-1 text-2xl font-semibold text-[#1a1b1f]">
                      {leaderboard.viewerRank ? `#${leaderboard.viewerRank}` : isAdmin ? "Admin view" : "--"}
                    </div>
                    <div className="mt-1 text-xs text-black/55">
                      {leaderboard.totalStudents > 0
                        ? `Out of ${leaderboard.totalStudents} students`
                        : "No ranked students yet"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm text-black/55">Top 10 board</div>
                  <div className="text-xs text-black/45">
                    Updating In 0:{String(leaderboardRefreshSeconds).padStart(2, "0")}...
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  {leaderboardRows.map((entry) => {
                    const isPlaceholder = entry.id.startsWith("placeholder-");
                    const isSelected = selectedLeaderboardEntry?.id === entry.id;
                    const rankTone =
                      entry.rank === 1
                        ? "border-amber-300 bg-amber-50"
                        : entry.rank === 2
                          ? "border-slate-300 bg-slate-50"
                          : entry.rank === 3
                            ? "border-orange-300 bg-orange-50"
                            : "";

                    return (
                      <button
                        key={entry.id}
                        type="button"
                        disabled={isPlaceholder}
                        onClick={() => {
                          setSelectedLeaderboardStudentId(entry.id);
                          setLeaderboardProfileModalId(entry.id);
                        }}
                        className={`grid w-full gap-3 rounded-lg border px-4 py-4 text-left transition sm:grid-cols-[auto_1fr] ${
                          isPlaceholder
                            ? "cursor-default border-dashed border-black/10 bg-[#fbfaf7] text-black/40"
                            : isSelected
                              ? "border-[#5b7cfa] bg-[#edf1ff]"
                              : rankTone || "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-semibold text-[#1a1b1f] ring-1 ring-black/8">
                            #{entry.rank}
                          </div>
                        </div>
                        <div>
                          <div className="font-medium text-[#1a1b1f]">{entry.displayName}</div>
                          <div className="mt-1 text-sm text-black/55">
                            {isPlaceholder
                              ? "Waiting for more students"
                              : `${entry.totalScore} score from tests`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Student card</div>
                {selectedLeaderboardEntry ? (
                  <div className="mt-4 space-y-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="text-2xl font-semibold text-[#1a1b1f]">
                          {selectedLeaderboardEntry.realName ?? selectedLeaderboardEntry.displayName}
                        </div>
                        <div className="mt-1 text-sm text-black/60">
                          {selectedLeaderboardEntry.email ?? "This student keeps their identity hidden on the leaderboard."}
                        </div>
                        <div className="mt-2 text-sm text-black/55">
                          Joined: {formatJoinedDate(selectedLeaderboardEntry.joinedAt)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#f7f5ef] px-4 py-3 text-sm text-black/70">
                        Rank #{selectedLeaderboardEntry.rank}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Total score</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedLeaderboardEntry.totalScore}</div>
                      </div>
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Latest score</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedLeaderboardEntry.latestScore ?? 0}%</div>
                      </div>
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Tests</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedLeaderboardEntry.attemptsCount}</div>
                      </div>
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Possible score</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedLeaderboardEntry.totalPossibleScore}</div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/10 px-4 py-4">
                      <div className="font-medium text-[#1a1b1f]">Weak topics</div>
                      <div className="mt-3 text-sm text-black/60">
                        {selectedLeaderboardEntry.weakTopicLabels.length > 0
                          ? selectedLeaderboardEntry.weakTopicLabels.join(", ")
                          : "No repeated weak topics saved yet."}
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/10 px-4 py-4">
                      <div className="font-medium text-[#1a1b1f]">Recent activity</div>
                      <div className="mt-3 text-sm text-black/60">
                        Last submission: {formatDate(selectedLeaderboardEntry.lastSubmittedAt)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-sm text-black/55">
                    As students start practicing, the leaderboard will fill in here.
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {surface === "students" && viewer && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[0.92fr_1.08fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Students in this group</div>
                <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">{liveState.group.name}</h2>
                <p className="mt-3 text-sm leading-6 text-black/65">
                  This list only shows students from the current group. When a student hides their identity, other students still see them here, but the name shows as Hidden Student.
                </p>
                <div className="mt-5 space-y-3">
                  {students.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No students are in this group yet.
                    </div>
                  ) : (
                    students.map((student) => {
                      const visibility = getStudentVisibilityLabel(student, viewer);

                      return (
                        <button
                          key={student.id}
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(student.id);
                            setStudentProfileModalId(student.id);
                          }}
                          className={`grid w-full gap-3 rounded-lg border px-4 py-4 text-left transition sm:grid-cols-[1.2fr_0.75fr_0.75fr_auto] ${
                            selectedStudent?.id === student.id
                              ? "border-[#5b7cfa] bg-[#edf1ff]"
                              : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                          }`}
                        >
                          <div>
                            <div className="font-medium text-[#1a1b1f]">{visibility.displayName}</div>
                            <div className="mt-1 text-sm text-black/55">
                              Joined {formatJoinedDate(student.joinedAt)}
                            </div>
                          </div>
                          <div>
                            <div className="text-sm text-black/55">Average</div>
                            <div className="mt-1 text-lg font-semibold text-[#1a1b1f]">{student.averageScore}%</div>
                          </div>
                          <div>
                            <div className="text-sm text-black/55">Errors</div>
                            <div className="mt-1 text-lg font-semibold text-[#1a1b1f]">{student.totalErrors}</div>
                          </div>
                          <div className="flex items-start justify-end">
                            {student.hideLeaderboardName ? (
                              <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-xs font-medium text-black/60">
                                Hidden
                              </div>
                            ) : null}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="text-sm text-black/55">Student profile</div>
              {selectedStudent ? (
                <div className="mt-4 space-y-5">
                  {(() => {
                    const visibility = getStudentVisibilityLabel(selectedStudent, viewer);
                    const canRevealIdentity = !visibility.isHiddenForViewer;

                    return (
                      <>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <div className="text-2xl font-semibold text-[#1a1b1f]">{visibility.displayName}</div>
                            <div className="mt-1 text-sm text-black/60">
                              {canRevealIdentity ? selectedStudent.email : "Other students can still see this entry, but it appears as Hidden Student."}
                            </div>
                            <div className="mt-2 text-sm text-black/55">
                              Joined: {formatJoinedDate(selectedStudent.joinedAt)}
                            </div>
                          </div>
                          {selectedStudent.hideLeaderboardName ? (
                            <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-xs font-medium text-black/60">
                              Hidden
                            </div>
                          ) : null}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-4">
                          <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                            <div className="text-sm text-black/55">Attempts</div>
                            <div className="mt-1 text-2xl font-semibold">{selectedStudent.attemptsCount}</div>
                          </div>
                          <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                            <div className="text-sm text-black/55">Average score</div>
                            <div className="mt-1 text-2xl font-semibold">{selectedStudent.averageScore}%</div>
                          </div>
                          <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                            <div className="text-sm text-black/55">Latest score</div>
                            <div className="mt-1 text-2xl font-semibold">{selectedStudent.latestScore ?? 0}%</div>
                          </div>
                          <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                            <div className="text-sm text-black/55">Total errors</div>
                            <div className="mt-1 text-2xl font-semibold">{selectedStudent.totalErrors}</div>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="mt-4 text-sm text-black/55">Pick a student from the list to inspect their profile.</div>
              )}
            </div>
          </div>
        ) : null}

        {surface === "members" && isAdmin && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[0.92fr_1.08fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Group members</div>
                <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">Member controls</h2>
                <p className="mt-3 text-sm leading-6 text-black/65">
                  Manage everyone in this group from one place. You can promote students to admins, move admins back to student access, and remove members from the current group.
                </p>
                {memberActionMessage ? (
                  <div className="mt-4 rounded-lg border border-[#d8e0ff] bg-[#f3f6ff] px-4 py-3 text-sm text-[#2943a5]">
                    {memberActionMessage}
                  </div>
                ) : null}
                <div className="mt-5 space-y-3">
                  {memberDirectory.map((member) => (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setSelectedMemberId(member.id)}
                      className={`grid w-full gap-3 rounded-lg border px-4 py-4 text-left transition sm:grid-cols-[1.1fr_0.7fr_0.9fr_auto] ${
                        selectedMember?.id === member.id
                          ? "border-[#5b7cfa] bg-[#edf1ff]"
                          : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                      }`}
                    >
                      <div>
                        <div className="font-medium text-[#1a1b1f]">{member.name}</div>
                        <div className="mt-1 text-sm text-black/55">{member.email}</div>
                      </div>
                      <div>
                        <div className="text-sm text-black/55">Role</div>
                        <div className="mt-1 text-lg font-semibold text-[#1a1b1f]">
                          {isOwnerEmail(member.email) ? "owner" : member.role}
                        </div>
                      </div>
                      <div>
                        <div className="text-sm text-black/55">Groups</div>
                        <div className="mt-1 text-lg font-semibold text-[#1a1b1f]">{member.groups.length}</div>
                      </div>
                      <div className="flex items-start justify-end">
                        {member.hideIdentity ? (
                          <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-xs font-medium text-black/60">
                            Hidden
                          </div>
                        ) : null}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="text-sm text-black/55">Member detail</div>
              {selectedMember ? (
                <div className="mt-4 space-y-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="text-2xl font-semibold text-[#1a1b1f]">{selectedMember.name}</div>
                      <div className="mt-1 text-sm text-black/60">{selectedMember.email}</div>
                      <div className="mt-2 text-sm text-black/55">
                        Joined: {formatJoinedDate(selectedMember.joinedAt)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="rounded-full bg-[#edf1ff] px-3 py-1 text-xs font-medium uppercase tracking-[0.08em] text-[#3d58c8]">
                        {isOwnerEmail(selectedMember.email) ? "owner" : selectedMember.role}
                      </div>
                      {selectedMember.hideIdentity ? (
                        <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-xs font-medium text-black/60">
                          Hidden
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Groups</div>
                    <div className="mt-3 space-y-2">
                      {selectedMember.groups.map((group) => (
                        <div key={`${selectedMember.id}-${group.groupId}`} className="flex items-center justify-between rounded-lg bg-[#fbfaf7] px-3 py-3 text-sm">
                          <span>{group.groupName}</span>
                          <span className="text-black/55">{group.role}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Manual score controls</div>
                    <div className="mt-2 text-sm text-black/60">
                      Manual change saved for this member: {selectedMember.manualScoreAdjustment}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <input
                        value={scoreAdjustmentAmount}
                        onChange={(event) => setScoreAdjustmentAmount(event.target.value.replace(/[^0-9-]/g, ""))}
                        inputMode="numeric"
                        placeholder="Score"
                        className="h-11 w-28 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                      />
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAdjustMemberScore(
                              selectedMember.id,
                              selectedMember.name,
                              "add",
                              Number(scoreAdjustmentAmount || 0),
                            )
                          }
                          disabled={scoreAdjustingMemberId === selectedMember.id}
                          className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                        >
                          Add score
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAdjustMemberScore(
                              selectedMember.id,
                              selectedMember.name,
                              "minus",
                              Number(scoreAdjustmentAmount || 0),
                            )
                          }
                          disabled={scoreAdjustingMemberId === selectedMember.id}
                          className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 disabled:cursor-wait disabled:opacity-70"
                        >
                          Minus score
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestResetMemberScore(selectedMember.id, selectedMember.name)}
                          disabled={scoreAdjustingMemberId === selectedMember.id}
                          className="h-11 rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 disabled:cursor-wait disabled:opacity-70"
                        >
                          Reset
                        </button>
                    </div>
                    {scoreAdjustmentMessage ? (
                      <div className="mt-3 text-sm text-black/60">{scoreAdjustmentMessage}</div>
                    ) : null}
                  </div>

                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Controls</div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      {selectedMember.role === "student" ? (
                        <button
                          type="button"
                          onClick={() => void handleUpdateMemberRole(selectedMember.id, "admin")}
                          disabled={actingMemberId === selectedMember.id}
                          className="rounded-lg bg-[#1a1b1f] px-4 py-3 text-sm font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actingMemberId === selectedMember.id ? "Saving..." : "Upgrade to admin"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleUpdateMemberRole(selectedMember.id, "student")}
                          disabled={actingMemberId === selectedMember.id || isOwnerEmail(selectedMember.email)}
                          className="rounded-lg border border-black/10 px-4 py-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {actingMemberId === selectedMember.id ? "Saving..." : "Make student"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRemoveMember(selectedMember.id)}
                        disabled={actingMemberId === selectedMember.id || isOwnerEmail(selectedMember.email)}
                        className="rounded-lg bg-rose-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actingMemberId === selectedMember.id ? "Removing..." : "Remove from this group"}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Test results and answers</div>
                    <div className="mt-4 space-y-4">
                      {selectedMember.attemptHistory.length === 0 ? (
                        <div className="text-sm text-black/55">No saved test results yet.</div>
                        ) : (
                          selectedMember.attemptHistory.map((attempt) => (
                            <div key={attempt.id} className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="font-medium text-[#1a1b1f]">{attempt.practiceSetTitle}</div>
                                  <div className="mt-1 text-sm text-black/55">
                                    {attempt.totalScore}/{attempt.maxScore} · {attempt.scorePercent}%
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="text-sm text-black/45">{formatDate(attempt.submittedAt)}</div>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDeleteAttempt(attempt.id, attempt.practiceSetTitle)}
                                    disabled={deletingAttemptId === attempt.id}
                                    className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 disabled:cursor-wait disabled:opacity-70"
                                  >
                                    {deletingAttemptId === attempt.id ? "Deleting..." : "Delete"}
                                  </button>
                                </div>
                              </div>
                            <div className="mt-4 space-y-3">
                              {attempt.questions.map((question, index) => (
                                <div key={`${attempt.id}-${question.questionId}`} className="rounded-lg border border-black/10 bg-white px-4 py-4">
                                  <div className="text-sm font-medium text-[#1a1b1f]">
                                    Question {index + 1} · {question.score}/{question.maxScore}
                                  </div>
                                  <div className="mt-2 text-sm text-black/75">{question.prompt}</div>
                                  <div className="mt-3 text-sm text-black/55">Student answer</div>
                                  <div className="mt-1 text-sm text-black/75">{question.studentAnswer}</div>
                                  <div className="mt-3 text-sm text-black/55">Correct answer</div>
                                  <div className="mt-1 text-sm text-black/75">{question.correctAnswer}</div>
                                  {question.summary ? (
                                    <>
                                      <div className="mt-3 text-sm text-black/55">Result</div>
                                      <div className="mt-1 text-sm text-black/75">{question.summary}</div>
                                    </>
                                  ) : null}
                                  {question.explanation ? (
                                    <div className="mt-1 text-sm text-black/60">{question.explanation}</div>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 text-sm text-black/55">Pick a member from the list to manage their group access.</div>
              )}
            </div>
          </div>
        ) : null}

        {surface === "bans" && isAdmin && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[0.92fr_1.08fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">Ban page</div>
                    <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">IP bans</h2>
                    <p className="mt-3 text-sm leading-6 text-black/65">
                      Ban uses the member's saved last-seen IP address. If they are banned, their button changes to revoke.
                    </p>
                  </div>
                  <select
                    value={banFilter}
                    onChange={(event) => setBanFilter(event.target.value as "all" | "banned")}
                    className="h-11 rounded-lg border border-black/10 bg-white px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa]"
                  >
                    <option value="all">All</option>
                    <option value="banned">Banned</option>
                  </select>
                </div>
                {banMessage ? (
                  <div className="mt-4 rounded-lg border border-[#d8e0ff] bg-[#f3f6ff] px-4 py-3 text-sm text-[#2943a5]">
                    {banMessage}
                  </div>
                ) : null}
                <div className="mt-5 space-y-3">
                  {visibleBannedMembers.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No members match this filter.
                    </div>
                  ) : (
                    visibleBannedMembers.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setSelectedMemberId(member.id)}
                        className={`grid w-full gap-3 rounded-lg border px-4 py-4 text-left transition sm:grid-cols-[1.2fr_0.8fr_auto] ${
                          selectedMember?.id === member.id
                            ? "border-[#5b7cfa] bg-[#edf1ff]"
                            : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                        }`}
                      >
                        <div>
                          <div className="font-medium text-[#1a1b1f]">{member.name}</div>
                          <div className="mt-1 text-sm text-black/55">{member.email}</div>
                        </div>
                        <div>
                          <div className="text-sm text-black/55">Saved IP</div>
                          <div className="mt-1 text-sm font-medium text-[#1a1b1f]">
                            {member.lastSeenIp || member.bannedIp || "No IP saved yet"}
                          </div>
                        </div>
                        <div className="flex items-start justify-end">
                          <div className={`rounded-full px-3 py-1 text-xs font-medium ${member.isBanned ? "bg-rose-100 text-rose-700" : "bg-white text-black/60"}`}>
                            {member.isBanned ? "Banned" : "Active"}
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="text-sm text-black/55">Ban detail</div>
              {selectedMember ? (
                <div className="mt-4 space-y-5">
                  <div>
                    <div className="text-2xl font-semibold text-[#1a1b1f]">{selectedMember.name}</div>
                    <div className="mt-1 text-sm text-black/60">{selectedMember.email}</div>
                    <div className="mt-2 text-sm text-black/55">
                      Current saved IP: {selectedMember.lastSeenIp || "No IP saved yet"}
                    </div>
                    {selectedMember.isBanned ? (
                      <div className="mt-2 text-sm text-rose-600">
                        Banned IP: {selectedMember.bannedIp || "No IP saved"}
                      </div>
                    ) : null}
                  </div>

                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Reason</div>
                    <textarea
                      value={banReasonDraft}
                      onChange={(event) => setBanReasonDraft(event.target.value)}
                      placeholder="Reason for the ban"
                      rows={6}
                      className="mt-3 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm outline-none transition focus:border-[#5b7cfa]"
                    />
                  </div>

                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Controls</div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      {selectedMember.isBanned ? (
                        <button
                          type="button"
                          onClick={() => void handleRevokeBan(selectedMember.id)}
                          disabled={banningMemberId === selectedMember.id}
                          className="rounded-lg border border-black/10 px-4 py-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {banningMemberId === selectedMember.id ? "Saving..." : "Revoke"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleBanMember(selectedMember.id, banReasonDraft)}
                          disabled={banningMemberId === selectedMember.id || isOwnerEmail(selectedMember.email)}
                          className="rounded-lg bg-rose-600 px-4 py-3 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {banningMemberId === selectedMember.id ? "Saving..." : "Ban"}
                        </button>
                      )}
                    </div>
                    {selectedMember.isBanned && selectedMember.banReason ? (
                      <div className="mt-3 text-sm text-black/60">Current reason: {selectedMember.banReason}</div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="mt-4 text-sm text-black/55">Pick a member to manage their ban state.</div>
              )}
            </div>
          </div>
        ) : null}

        {surface === "admin" && isAdmin && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">Study group</div>
                    <h2 className="mt-1 text-2xl font-semibold">{liveState.group.name}</h2>
                  </div>
                  <div className="rounded-lg bg-[#f7f5ef] px-4 py-3 text-sm text-black/70">
                    Invite code: <span className="font-semibold text-black">{liveState.group.inviteCode ?? "..."}</span>
                  </div>
                </div>
                {groupActionMessage ? (
                  <div className="mt-4 rounded-lg border border-[#d8e0ff] bg-[#f3f6ff] px-4 py-3 text-sm text-[#2943a5]">
                    {groupActionMessage}
                  </div>
                ) : null}
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Members</div>
                    <div className="mt-1 text-2xl font-semibold">{liveState.group.memberCount}</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Students</div>
                    <div className="mt-1 text-2xl font-semibold">{liveState.group.studentCount}</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Attempts</div>
                    <div className="mt-1 text-2xl font-semibold">{currentPracticeSet?.attemptCount ?? 0}</div>
                  </div>
                </div>
                <div className="mt-5 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Current group settings</div>
                    <div className="mt-4 space-y-3">
                      <input
                        value={groupNameDraft}
                        onChange={(event) => setGroupNameDraft(event.target.value)}
                        placeholder="Group name"
                        className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                      />
                      <input
                        value={groupInviteCodeDraft}
                        onChange={(event) => setGroupInviteCodeDraft(event.target.value.toUpperCase())}
                        placeholder="Custom invite code"
                        className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 uppercase outline-none transition focus:border-[#5b7cfa]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveGroupSettings()}
                        disabled={isSavingGroupSettings}
                        className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                      >
                        {isSavingGroupSettings ? "Saving..." : "Save group settings"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(liveState.group.id, liveState.group.name)}
                        disabled={deletingGroupId === liveState.group.id}
                        className="mt-2 ml-2 inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-5 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-70"
                      >
                        {deletingGroupId === liveState.group.id ? "Deleting..." : "Delete group"}
                      </button>
                    </div>
                  </div>

                  {isOwner ? (
                  <div className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="font-medium text-[#1a1b1f]">Create another group</div>
                    <div className="mt-4 space-y-3">
                      <input
                        value={newGroupName}
                        onChange={(event) => setNewGroupName(event.target.value)}
                        placeholder="New group name"
                        className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                      />
                      <input
                        value={newGroupInviteCode}
                        onChange={(event) => setNewGroupInviteCode(event.target.value.toUpperCase())}
                        placeholder="Custom invite code"
                        className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 uppercase outline-none transition focus:border-[#5b7cfa]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreateGroup()}
                        disabled={isCreatingGroup}
                        className="inline-flex h-11 items-center justify-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
                      >
                        {isCreatingGroup ? "Creating..." : "Create group"}
                      </button>
                    </div>
                  </div>
                  ) : (
                    <div className="rounded-lg border border-black/10 px-4 py-4 text-sm leading-6 text-black/60">
                      Group creation is owner-only. Group admins can still edit this group and change live status from Groups.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Footer contact</div>
                <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Add contact info</h3>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <input
                    value={contactDraft.email}
                    onChange={(event) => setContactDraft((current) => ({ ...current, email: event.target.value }))}
                    placeholder="Email"
                    className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                  <input
                    value={contactDraft.phone}
                    onChange={(event) => setContactDraft((current) => ({ ...current, phone: event.target.value }))}
                    placeholder="Phone number"
                    className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                  <input
                    value={contactDraft.facebook}
                    onChange={(event) => setContactDraft((current) => ({ ...current, facebook: event.target.value }))}
                    placeholder="Facebook"
                    className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSaveContactInfo}
                    className="inline-flex h-10 items-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white"
                  >
                    Save contact
                  </button>
                  <button
                    type="button"
                    onClick={handleClearContactInfo}
                    className="inline-flex h-10 items-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600"
                  >
                    Delete contact
                  </button>
                </div>
                {contactMessage ? <div className="mt-3 text-sm text-black/60">{contactMessage}</div> : null}
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">License and agreement</div>
                <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Make license and agreement</h3>
                <div className="mt-4 space-y-3">
                  <input
                    value={policyDraftTitle}
                    onChange={(event) => setPolicyDraftTitle(event.target.value)}
                    placeholder="Agreement topic"
                    className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                  <textarea
                    value={policyDraftText}
                    onChange={(event) => setPolicyDraftText(event.target.value)}
                    placeholder="Agreement text"
                    rows={8}
                    className="w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleRequestSavePolicy}
                      disabled={isSavingPolicy}
                      className="inline-flex h-10 items-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white"
                    >
                      {isSavingPolicy ? "Saving..." : "Update policy"}
                    </button>
                    {sitePolicy ? (
                      <div className="text-sm text-black/55">Live now: {sitePolicy.title}</div>
                    ) : null}
                  </div>
                </div>
                {policyMessage ? <div className="mt-3 text-sm text-black/60">{policyMessage}</div> : null}
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Global notifications</div>
                <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Say something to students</h3>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-black/65">
                  Send one announcement and students in every group will see it in their notifications.
                </p>
                <div className="mt-4 space-y-3">
                  <input
                    value={announcementDraftTitle}
                    onChange={(event) => setAnnouncementDraftTitle(event.target.value)}
                    placeholder="Notification topic"
                    className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                  <textarea
                    value={announcementDraftText}
                    onChange={(event) => setAnnouncementDraftText(event.target.value)}
                    placeholder="Write the message for students"
                    rows={6}
                    className="w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-sm outline-none transition focus:border-[#5b7cfa]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSendAnnouncement()}
                    disabled={isSendingAnnouncement}
                    className="inline-flex h-10 items-center rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
                  >
                    {isSendingAnnouncement ? "Sending..." : "Send to students"}
                  </button>
                </div>
                {announcementMessage ? (
                  <div className="mt-3 text-sm text-black/60">{announcementMessage}</div>
                ) : null}
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">Homework</div>
                    <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Add homework</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={selectedHomeworkTopicId}
                      onChange={(event) => setSelectedHomeworkTopicId(event.target.value)}
                      className="h-11 rounded-lg border border-black/10 bg-white px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa]"
                    >
                      <option value="">Choose category</option>
                      {categoryOptions.map((topic) => (
                        <option key={topic.id} value={topic.id}>
                          {topic.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => openCategoryCreator({ kind: "homework" })}
                      className="inline-flex h-11 items-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/75 transition hover:bg-black/[0.03]"
                    >
                      Add category
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestRemoveCategory(selectedHomeworkTopicId, "homework")}
                      disabled={
                        !canRemoveCategory(selectedHomeworkTopicId) ||
                        deletingCategoryId === selectedHomeworkTopicId
                      }
                      className="inline-flex h-11 items-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {deletingCategoryId === selectedHomeworkTopicId ? "Removing..." : "Remove category"}
                    </button>
                    <button
                      type="button"
                      onClick={openHomeworkUploadChoice}
                      className="inline-flex h-11 items-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black"
                    >
                      Add homework
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteAllHomeworkConfirmation(true)}
                      disabled={isDeletingAllHomework || !combinedHomeworkItems.some((homework) => homework.isTurnedIn)}
                      className="inline-flex h-11 items-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {isDeletingAllHomework ? "Deleting..." : "Delete all live"}
                    </button>
                  </div>
                </div>
                {homeworkMessage ? (
                  <div className="mt-3 text-sm text-black/60">{homeworkMessage}</div>
                ) : null}
                <div className="mt-5 space-y-3">
                  {sortedHomeworkItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No homework has been added yet.
                    </div>
                  ) : (
                    sortedHomeworkItems.map((homework) => (
                      <div
                        key={homework.id}
                        className={`grid gap-3 rounded-lg border px-4 py-4 sm:grid-cols-[1fr_auto_auto_auto_auto] ${
                          homework.isPinned
                            ? "border-amber-300 bg-amber-50 shadow-[0_0_0_1px_rgba(245,158,11,0.18)]"
                            : "border-black/10 bg-[#fbfaf7]"
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-medium text-[#1a1b1f]">{homework.title}</div>
                            {homework.isPinned ? (
                              <div className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                IMPORTANT
                              </div>
                            ) : null}
                            <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                              {homework.attachmentType === "image" ? "Image" : "Text"}
                            </div>
                            <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                              {homework.isTurnedIn ? "Turned in" : "Draft"}
                            </div>
                            <div className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-black/55">
                              {homework.readStudentIds.length} read
                            </div>
                          </div>
                          <div className="mt-1 text-sm text-black/55">
                            To do date: {formatHomeworkDueDate(homework.dueDate)}
                          </div>
                          <div className="mt-1 text-sm text-black/55">
                            Category: {getCategoryLabel(homework.topicId)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setHomeworkPreview(homework)}
                          className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTurnInHomework(homework.id)}
                          disabled={homework.isTurnedIn}
                          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#5b7cfa] px-3 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {homework.isTurnedIn ? "Turned in" : "Turn in"}
                        </button>
                        {homework.isTurnedIn ? (
                          <button
                            type="button"
                            onClick={() => void handleToggleHomeworkPin(homework)}
                            disabled={pinningHomeworkId === homework.id}
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-amber-200 bg-white px-3 text-sm font-medium text-amber-700 transition hover:bg-amber-50 disabled:cursor-wait disabled:opacity-70"
                          >
                            {pinningHomeworkId === homework.id
                              ? "Saving..."
                              : homework.isPinned
                                ? "Unpin"
                                : "Pin"}
                          </button>
                        ) : (
                          <div className="hidden sm:block" />
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRemoveHomework(homework.id)}
                          className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-white px-3 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-sm text-black/55">Materials</div>
                    <h3 className="mt-1 text-xl font-semibold">Upload study materials</h3>
                  </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedMaterialTopicId}
                        onChange={(event) => setSelectedMaterialTopicId(event.target.value)}
                        className="h-11 rounded-lg border border-black/10 bg-white px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa]"
                      >
                        <option value="">Choose category</option>
                        {categoryOptions.map((topic) => (
                          <option key={topic.id} value={topic.id}>
                            {topic.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => openCategoryCreator({ kind: "material-upload" })}
                        className="inline-flex h-11 items-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/75 transition hover:bg-black/[0.03]"
                      >
                        Add category
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRequestRemoveCategory(selectedMaterialTopicId, "materials")}
                        disabled={
                          !canRemoveCategory(selectedMaterialTopicId) ||
                          deletingCategoryId === selectedMaterialTopicId
                        }
                        className="inline-flex h-11 items-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {deletingCategoryId === selectedMaterialTopicId ? "Removing..." : "Remove category"}
                      </button>
                      <button
                        type="button"
                        onClick={openMaterialUploadChoice}
                        disabled={isUploadingMaterials}
                        className="inline-flex h-11 items-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                      >
                        {isUploadingMaterials ? "Uploading..." : "Upload"}
                      </button>
                    </div>
                </div>
                {materialUploadMessage ? (
                  <div className="mt-3 text-sm text-black/60">{materialUploadMessage}</div>
                ) : null}
                <div className="mt-5 max-h-[40rem] space-y-3 overflow-y-auto pr-1">
                  {materials.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No study materials are saved yet. Upload one and turn it in to open it here.
                    </div>
                  ) : (
                    sortPinnedFirst(materials).map((material) => (
                      <div
                        key={material.id}
                        className={`grid gap-3 rounded-lg border px-4 py-4 lg:grid-cols-[1.1fr_0.8fr_1fr_auto_auto] ${
                          material.isPinned
                            ? "border-amber-300 bg-amber-50 shadow-[0_0_0_1px_rgba(245,158,11,0.18)]"
                            : "border-black/10"
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-medium">{material.title}</div>
                            {material.isPinned ? (
                              <div className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                                IMPORTANT
                              </div>
                            ) : null}
                          </div>
                          <div className="mt-1 text-sm text-black/60">
                            {getCategoryLabel(material.topicId)} · {getMaterialFormatLabel(material)} · {material.pages} page{material.pages === 1 ? "" : "s"}
                          </div>
                        </div>
                        <div className="text-sm text-black/60">
                          Uploaded {formatDate(material.uploadedAt)}
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={materialTopicDrafts[material.id] ?? material.topicId}
                            onChange={(event) =>
                              setMaterialTopicDrafts((current) => ({
                                ...current,
                                [material.id]: event.target.value,
                              }))
                            }
                            className="h-10 min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-3 text-sm text-black/75 outline-none transition focus:border-[#5b7cfa]"
                          >
                            <option value="">Choose category</option>
                            {categoryOptions.map((topic) => (
                              <option key={topic.id} value={topic.id}>
                                {topic.title}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              openCategoryCreator({ kind: "material-edit", materialId: material.id })
                            }
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                          >
                            Add category
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRequestRemoveCategory(
                                materialTopicDrafts[material.id] ?? material.topicId,
                                "materials",
                              )
                            }
                            disabled={
                              !canRemoveCategory(materialTopicDrafts[material.id] ?? material.topicId) ||
                              deletingCategoryId === (materialTopicDrafts[material.id] ?? material.topicId)
                            }
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-white px-3 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {deletingCategoryId === (materialTopicDrafts[material.id] ?? material.topicId)
                              ? "Removing..."
                              : "Remove"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveMaterialCategory(material.id, material.title)}
                            disabled={
                              savingMaterialId === material.id ||
                              (materialTopicDrafts[material.id] ?? material.topicId) === material.topicId
                            }
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03] disabled:cursor-wait disabled:opacity-60"
                          >
                            {savingMaterialId === material.id ? "Saving..." : "Save"}
                          </button>
                        </div>
                        <div className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${getStatusTone(material.status)}`}>
                          {material.status}
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenMaterial(material.id)}
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-black/10 bg-white px-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                          >
                            Open
                          </button>
                          {material.status === "ready" ? null : (
                            <button
                              type="button"
                              onClick={() => void handleTurnInMaterial(material.id, material.title)}
                              disabled={turningInMaterialId === material.id}
                              className="inline-flex h-10 items-center justify-center rounded-lg bg-[#5b7cfa] px-3 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-wait disabled:opacity-70"
                            >
                              {turningInMaterialId === material.id ? "Turning in..." : "Turn in"}
                            </button>
                          )}
                          {material.status === "ready" ? (
                            <button
                              type="button"
                              onClick={() => void handleToggleMaterialPin(material)}
                              disabled={pinningMaterialId === material.id}
                              className="inline-flex h-10 items-center justify-center rounded-lg border border-amber-200 bg-white px-3 text-sm font-medium text-amber-700 transition hover:bg-amber-50 disabled:cursor-wait disabled:opacity-70"
                            >
                              {pinningMaterialId === material.id
                                ? "Saving..."
                                : material.isPinned
                                  ? "Unpin"
                                  : "Pin"}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void handleDeleteMaterial(material.id, material.title)}
                            disabled={deletingMaterialId === material.id}
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-3 text-sm font-medium text-rose-700 transition hover:bg-rose-100 disabled:cursor-wait disabled:opacity-70"
                          >
                            {deletingMaterialId === material.id ? "Removing..." : "Remove"}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-black/55">Students</div>
                    <h3 className="mt-1 text-xl font-semibold">Create and inspect student profiles</h3>
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                  <input
                    value={newStudentName}
                    onChange={(event) => setNewStudentName(event.target.value)}
                    placeholder="Student full name"
                    className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                  />
                  <input
                    value={newStudentEmail}
                    onChange={(event) => setNewStudentEmail(event.target.value)}
                    placeholder="student@email.com"
                    className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateStudent}
                    disabled={isCreatingStudent}
                    className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                  >
                    {isCreatingStudent ? "Creating..." : "Add student"}
                  </button>
                </div>
                {studentCreateMessage ? (
                  <div className="mt-3 text-sm text-black/60">{studentCreateMessage}</div>
                ) : null}
                <div className="mt-5 space-y-3">
                  {students.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No students have joined yet. Create one above to start tracking attempts and errors.
                    </div>
                  ) : (
                    students.map((student) => (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => setSelectedStudentId(student.id)}
                        className={`grid w-full gap-3 rounded-lg border px-4 py-4 text-left transition sm:grid-cols-[1.2fr_0.7fr_0.7fr_auto] ${
                          selectedStudent?.id === student.id
                            ? "border-[#5b7cfa] bg-[#edf1ff]"
                            : "border-black/10 bg-[#fbfaf7] hover:bg-black/[0.03]"
                        }`}
                      >
                        <div>
                          <div className="font-medium">{student.name}</div>
                          <div className="mt-1 text-sm text-black/60">{student.email}</div>
                        </div>
                        <div className="text-sm text-black/65">
                          <div className="text-black/45">Average</div>
                          <div className="mt-1 font-medium">{student.averageScore}%</div>
                        </div>
                        <div className="text-sm text-black/65">
                          <div className="text-black/45">Errors</div>
                          <div className="mt-1 font-medium">{student.totalErrors}</div>
                        </div>
                        <div className="text-sm text-black/65">
                          <div className="text-black/45">Attempts</div>
                          <div className="mt-1 font-medium">{student.attemptsCount}</div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Student detail</div>
                {selectedStudent ? (
                  <div className="mt-4 space-y-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="text-2xl font-semibold">{selectedStudent.name}</div>
                        <div className="mt-1 text-sm text-black/60">{selectedStudent.email}</div>
                        <div className="mt-2 text-sm text-black/55">
                          Last submission: {formatDate(selectedStudent.lastSubmittedAt)}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#f7f5ef] px-4 py-3 text-sm text-black/70">
                        Weak topics: {selectedStudent.weakTopicLabels.length > 0 ? selectedStudent.weakTopicLabels.join(", ") : "No repeated weak topics yet"}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Attempts</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedStudent.attemptsCount}</div>
                      </div>
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Average score</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedStudent.averageScore}%</div>
                      </div>
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Latest score</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedStudent.latestScore ?? 0}%</div>
                      </div>
                      <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="text-sm text-black/55">Total errors</div>
                        <div className="mt-1 text-2xl font-semibold">{selectedStudent.totalErrors}</div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/10 px-4 py-4">
                      <div className="font-medium">Manual score controls</div>
                      <div className="mt-2 text-sm text-black/60">
                        Test total: {selectedStudent.totalScore} / {selectedStudent.totalPossibleScore}
                        {" · "}
                        Manual change: {selectedStudent.manualScoreAdjustment}
                      </div>
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <input
                          value={scoreAdjustmentAmount}
                          onChange={(event) => setScoreAdjustmentAmount(event.target.value.replace(/[^0-9-]/g, ""))}
                          inputMode="numeric"
                          placeholder="Score"
                          className="h-11 w-28 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAdjustMemberScore(
                              selectedStudent.id,
                              selectedStudent.name,
                              "add",
                              Number(scoreAdjustmentAmount || 0),
                            )
                          }
                          disabled={scoreAdjustingMemberId === selectedStudent.id}
                          className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                        >
                          Add score
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestAdjustMemberScore(
                              selectedStudent.id,
                              selectedStudent.name,
                              "minus",
                              Number(scoreAdjustmentAmount || 0),
                            )
                          }
                          disabled={scoreAdjustingMemberId === selectedStudent.id}
                          className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 disabled:cursor-wait disabled:opacity-70"
                        >
                          Minus score
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestResetMemberScore(selectedStudent.id, selectedStudent.name)}
                          disabled={scoreAdjustingMemberId === selectedStudent.id}
                          className="h-11 rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 disabled:cursor-wait disabled:opacity-70"
                        >
                          Reset
                        </button>
                      </div>
                      {scoreAdjustmentMessage ? (
                        <div className="mt-3 text-sm text-black/60">{scoreAdjustmentMessage}</div>
                      ) : null}
                    </div>

                    <div className="rounded-lg border border-black/10 px-4 py-4">
                      <div className="font-medium">Topic breakdown</div>
                      <div className="mt-4 space-y-3">
                        {selectedStudent.topicBreakdown.map((topicBreakdown) => {
                          const topic = categoryOptions.find((entry) => entry.id === topicBreakdown.topicId);
                          return (
                            <div key={topicBreakdown.topicId}>
                              <div className="flex items-center justify-between text-sm">
                                <span>{topicBreakdown.label}</span>
                                <span>
                                  {topicBreakdown.accuracy}% · {topicBreakdown.errors} errors
                                </span>
                              </div>
                              <div className="mt-2 h-2 rounded-full bg-black/8">
                                <div
                                  className="h-2 rounded-full"
                                  style={{
                                    width: `${topicBreakdown.accuracy}%`,
                                    backgroundColor: topic?.color ?? "#5b7cfa",
                                  }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/10 px-4 py-4">
                      <div className="font-medium">Recent attempts</div>
                      <div className="mt-4 space-y-3">
                        {selectedStudent.recentAttempts.length === 0 ? (
                          <div className="text-sm text-black/55">No saved attempts yet.</div>
                        ) : (
                          selectedStudent.recentAttempts.map((attempt) => (
                            <div key={attempt.id} className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                              <div className="flex items-center justify-between gap-3">
                                <div className="font-medium">{attempt.scorePercent}%</div>
                                <div className="text-sm text-black/45">{formatDate(attempt.submittedAt)}</div>
                              </div>
                              <div className="mt-2 text-sm text-black/60">{attempt.errors} question errors in this attempt.</div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/10 px-4 py-4">
                      <div className="font-medium">Test results and answers</div>
                      <div className="mt-4 space-y-4">
                        {selectedStudent.attemptHistory.length === 0 ? (
                          <div className="text-sm text-black/55">No saved test results yet.</div>
                        ) : (
                          selectedStudent.attemptHistory.map((attempt) => (
                            <div key={attempt.id} className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="font-medium text-[#1a1b1f]">{attempt.practiceSetTitle}</div>
                                  <div className="mt-1 text-sm text-black/55">
                                    {attempt.totalScore}/{attempt.maxScore} · {attempt.scorePercent}%
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="text-sm text-black/45">{formatDate(attempt.submittedAt)}</div>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDeleteAttempt(attempt.id, attempt.practiceSetTitle)}
                                    disabled={deletingAttemptId === attempt.id}
                                    className="inline-flex h-9 items-center rounded-lg border border-rose-200 bg-white px-3 text-xs font-medium text-rose-600 disabled:cursor-wait disabled:opacity-70"
                                  >
                                    {deletingAttemptId === attempt.id ? "Deleting..." : "Delete"}
                                  </button>
                                </div>
                              </div>
                              <div className="mt-4 space-y-3">
                                {attempt.questions.map((question, index) => (
                                  <div key={`${attempt.id}-${question.questionId}`} className="rounded-lg border border-black/10 bg-white px-4 py-4">
                                    <div className="text-sm font-medium text-[#1a1b1f]">
                                      Question {index + 1} · {question.score}/{question.maxScore}
                                    </div>
                                    <div className="mt-2 text-sm text-black/75">{question.prompt}</div>
                                    <div className="mt-3 text-sm text-black/55">Student answer</div>
                                    <div className="mt-1 text-sm text-black/75">{question.studentAnswer}</div>
                                    <div className="mt-3 text-sm text-black/55">Correct answer</div>
                                    <div className="mt-1 text-sm text-black/75">{question.correctAnswer}</div>
                                    {question.summary ? (
                                      <>
                                        <div className="mt-3 text-sm text-black/55">Result</div>
                                        <div className="mt-1 text-sm text-black/75">{question.summary}</div>
                                      </>
                                    ) : null}
                                    {question.explanation ? (
                                      <div className="mt-1 text-sm text-black/60">{question.explanation}</div>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-sm text-black/60">
                    Pick a student from the list to see their attempts, errors, and topic-level breakdown.
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Practice set management</div>
                <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
                  <input
                    value={newPracticeSetTitle}
                    onChange={(event) => setNewPracticeSetTitle(event.target.value)}
                    placeholder="New full test name"
                    className="h-11 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                  />
                  <button
                    type="button"
                    onClick={handleCreatePracticeSet}
                    disabled={isCreatingPracticeSet}
                    className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                  >
                    {isCreatingPracticeSet ? "Creating..." : "Create test"}
                  </button>
                </div>
                {practiceSetMessage ? (
                  <div className="mt-3 text-sm text-black/60">{practiceSetMessage}</div>
                ) : null}
                <div className="mt-5 space-y-3">
                  {practiceSets.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                      No full tests are saved yet. Add one above to create the first row.
                    </div>
                  ) : (
                    practiceSets.map((practiceSet) => (
                      <div
                        key={practiceSet.id}
                        className={`rounded-lg border px-4 py-4 ${
                          currentPracticeSet?.id === practiceSet.id
                            ? "border-[#5b7cfa] bg-[#edf1ff]"
                            : "border-black/10 bg-[#fbfaf7]"
                        }`}
                      >
                        <div className="grid gap-4 lg:grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr_auto_auto_auto]">
                          <label className="space-y-2">
                            <span className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">
                              Test name
                            </span>
                            <input
                              value={practiceSetDrafts[practiceSet.id]?.title ?? practiceSet.title}
                              onChange={(event) =>
                                updatePracticeSetDraft(practiceSet.id, "title", event.target.value)
                              }
                              placeholder="Full test name"
                              className="h-11 w-full rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                            />
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">
                              Questions
                            </span>
                            <input
                              inputMode="numeric"
                              value={practiceSetDrafts[practiceSet.id]?.questionLimit ?? String(practiceSet.questionLimit)}
                              onChange={(event) =>
                                updatePracticeSetDraft(
                                  practiceSet.id,
                                  "questionLimit",
                                  event.target.value.replace(/[^0-9]/g, ""),
                                )
                              }
                              placeholder="0"
                              className="h-11 w-full rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                            />
                            <div className="text-xs text-black/45">
                              {practiceSet.questionLimit === 0
                                ? `${getVisibleQuestionsForPracticeSet(practiceSet).length} active now`
                                : `${getVisibleQuestionsForPracticeSet(practiceSet).length} active from limit`}
                            </div>
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">
                              Attempts
                            </span>
                            <input
                              inputMode="numeric"
                              value={practiceSetDrafts[practiceSet.id]?.attemptLimit ?? String(practiceSet.attemptLimit)}
                              onChange={(event) =>
                                updatePracticeSetDraft(
                                  practiceSet.id,
                                  "attemptLimit",
                                  event.target.value.replace(/[^0-9]/g, ""),
                                )
                              }
                              placeholder="0"
                              className="h-11 w-full rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                            />
                            <div className="text-xs text-black/45">0 = no limit</div>
                          </label>

                          <label className="space-y-2">
                            <span className="text-xs font-medium uppercase tracking-[0.08em] text-black/45">
                              Type
                            </span>
                            <select
                              value={practiceSetDrafts[practiceSet.id]?.testMode ?? practiceSet.testMode}
                              onChange={(event) =>
                                updatePracticeSetDraft(
                                  practiceSet.id,
                                  "testMode",
                                  event.target.value,
                                )
                              }
                              className="h-11 w-full rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                            >
                              <option value="test">Test</option>
                              <option value="free_answer">Free answer</option>
                              <option value="mock_test">Mock test</option>
                            </select>
                            <div className="text-xs text-black/45">
                              {getPracticeSetModeLabel(practiceSet.testMode)}
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => setSelectedPracticeSetId(practiceSet.id)}
                            className="inline-flex h-11 items-center justify-center self-end rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                          >
                            {currentPracticeSet?.id === practiceSet.id ? "Selected" : "Open"}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleSavePracticeSet(practiceSet.id)}
                            disabled={savingPracticeSetId === practiceSet.id}
                            className="inline-flex h-11 items-center justify-center self-end rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                          >
                            {savingPracticeSetId === practiceSet.id ? "Saving..." : "Save"}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStartPracticeSet(practiceSet.id, practiceSet.title)}
                            disabled={practiceSet.isStarted || startingPracticeSetId === practiceSet.id}
                            className={`inline-flex h-11 items-center justify-center self-end rounded-lg px-4 text-sm font-medium text-white transition disabled:cursor-not-allowed disabled:opacity-70 ${
                              practiceSet.isStarted
                                ? "bg-emerald-600"
                                : "bg-[#5b7cfa] hover:bg-[#4a69de]"
                            }`}
                          >
                            {practiceSet.isStarted
                              ? "Live"
                              : startingPracticeSetId === practiceSet.id
                                ? "Starting..."
                                : "Start test"}
                          </button>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-black/55">
                          <div>Total attempts saved: <span className="font-medium text-black">{practiceSet.attemptCount}</span></div>
                          <div>Students assigned: <span className="font-medium text-black">{practiceSet.assignedStudentCount}</span></div>
                          <div>Student rule: <span className="font-medium text-black">{practiceSet.attemptLimit === 0 ? "Unlimited tries" : `${practiceSet.attemptLimit} attempt${practiceSet.attemptLimit === 1 ? "" : "s"} max`}</span></div>
                          <div>Status: <span className="font-medium text-black">{practiceSet.isStarted ? "Visible to students" : "Saved only for admins"}</span></div>
                        </div>

                        <div className="mt-4 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleDeletePracticeSet(practiceSet.id, practiceSet.title)}
                            disabled={deletingPracticeSetId === practiceSet.id}
                            className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-70"
                          >
                            {deletingPracticeSetId === practiceSet.id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {currentPracticeSet ? (
                  <div className="mt-6 rounded-lg border border-black/10 bg-white px-4 py-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <div className="text-sm text-black/55">Question editor</div>
                        <h4 className="mt-1 text-lg font-semibold text-[#1a1b1f]">
                          {currentPracticeSet.title}
                        </h4>
                        <p className="mt-1 text-sm text-black/60">
                          Add the actual questions and answers for this test here.
                        </p>
                      </div>
                      <div className="rounded-full bg-[#f7f5ef] px-3 py-1 text-xs font-medium text-black/60">
                        {currentPracticeSet.questions.length} question{currentPracticeSet.questions.length === 1 ? "" : "s"}
                      </div>
                    </div>

                    {questionMessage ? (
                      <div className="mt-4 rounded-lg bg-[#fbfaf7] px-4 py-3 text-sm text-black/65">
                        {questionMessage}
                      </div>
                    ) : null}

                    <div className="mt-5 rounded-lg border border-dashed border-black/10 bg-[#fbfaf7] px-4 py-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="text-sm font-medium text-[#1a1b1f]">Add questions</div>
                          <div className="mt-1 text-sm text-black/55">
                            Choose Test or Free answer, write the actual question, then save it.
                          </div>
                        </div>
                        <div className="inline-flex rounded-lg border border-black/10 bg-white p-1">
                          <button
                            type="button"
                            onClick={() => updateQuestionDraft("new", "type", "multiple_choice")}
                            className={`h-9 rounded-md px-4 text-sm font-medium transition ${
                              newQuestionDraft.type === "multiple_choice"
                                ? "bg-[#5b7cfa] text-white"
                                : "text-black/65 hover:bg-black/[0.04]"
                            }`}
                          >
                            Test
                          </button>
                          <button
                            type="button"
                            onClick={() => updateQuestionDraft("new", "type", "free_text")}
                            className={`h-9 rounded-md px-4 text-sm font-medium transition ${
                              newQuestionDraft.type === "free_text"
                                ? "bg-[#5b7cfa] text-white"
                                : "text-black/65 hover:bg-black/[0.04]"
                            }`}
                          >
                            Free answer
                          </button>
                        </div>
                      </div>
                      <div className="mt-4 grid gap-3 lg:grid-cols-[1.1fr_auto_auto_auto]">
                        <select
                          value={newQuestionDraft.topicId}
                          onChange={(event) => updateQuestionDraft("new", "topicId", event.target.value)}
                          className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                        >
                          {categoryOptions.map((topic) => (
                            <option key={topic.id} value={topic.id}>
                              {topic.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => openCategoryCreator({ kind: "new-question" })}
                          className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                        >
                          Add category
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestRemoveCategory(newQuestionDraft.topicId, "questions")}
                          disabled={
                            !canRemoveCategory(newQuestionDraft.topicId) ||
                            deletingCategoryId === newQuestionDraft.topicId
                          }
                          className="h-11 rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          {deletingCategoryId === newQuestionDraft.topicId ? "Removing..." : "Remove category"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCreateQuestion()}
                          disabled={isCreatingQuestion}
                          className="h-11 rounded-lg bg-[#5b7cfa] px-4 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                        >
                          {isCreatingQuestion ? "Saving..." : "Save question"}
                        </button>
                      </div>

                      <textarea
                        value={newQuestionDraft.prompt}
                        onChange={(event) => updateQuestionDraft("new", "prompt", event.target.value)}
                        placeholder="Actual question"
                        className="mt-3 min-h-24 w-full rounded-lg border border-black/10 bg-white px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                      />

                      {newQuestionDraft.type === "multiple_choice" ? (
                        <div className="mt-3 grid gap-3 md:grid-cols-2">
                          {(["optionA", "optionB", "optionC", "optionD"] as const).map((field, index) => (
                            <input
                              key={field}
                              value={newQuestionDraft[field]}
                              onChange={(event) => updateQuestionDraft("new", field, event.target.value)}
                              placeholder={`Answer ${String.fromCharCode(65 + index)}`}
                              className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                            />
                          ))}
                          <select
                            value={newQuestionDraft.correctOptionIndex}
                            onChange={(event) => updateQuestionDraft("new", "correctOptionIndex", event.target.value)}
                            className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                          >
                            <option value="0">Correct answer: A</option>
                            <option value="1">Correct answer: B</option>
                            <option value="2">Correct answer: C</option>
                            <option value="3">Correct answer: D</option>
                          </select>
                        </div>
                      ) : (
                        <div className="mt-3 grid gap-3">
                          <textarea
                            value={newQuestionDraft.rubricText}
                            onChange={(event) => updateQuestionDraft("new", "rubricText", event.target.value)}
                            placeholder="Rubric points, one per line"
                            className="min-h-24 w-full rounded-lg border border-black/10 bg-white px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                          />
                          <textarea
                            value={newQuestionDraft.modelAnswer}
                            onChange={(event) => updateQuestionDraft("new", "modelAnswer", event.target.value)}
                            placeholder="Model answer"
                            className="min-h-24 w-full rounded-lg border border-black/10 bg-white px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="mt-5 space-y-4">
                      {currentPracticeSet.questions.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                          This test has no saved questions yet. Add the first one above.
                        </div>
                      ) : (
                        currentPracticeSet.questions.map((question, index) => {
                          const draft = questionDrafts[question.id] ?? buildQuestionDraft(question);

                          return (
                            <div key={question.id} className="rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="text-sm font-medium text-[#1a1b1f]">
                                  Question {index + 1}
                                </div>
                                <div className="rounded-full bg-white px-3 py-1 text-xs font-medium uppercase tracking-[0.08em] text-black/55">
                                  {question.type === "multiple_choice" ? "Test" : "Free answer"}
                                </div>
                              </div>

                              <div className="mt-4 grid gap-3 lg:grid-cols-5">
                                <select
                                  value={draft.topicId}
                                  onChange={(event) => updateQuestionDraft(question.id, "topicId", event.target.value)}
                                  className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                                >
                                  {categoryOptions.map((topic) => (
                                    <option key={topic.id} value={topic.id}>
                                      {topic.title}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCategoryCreator({ kind: "question-edit", questionId: question.id })
                                  }
                                  className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                                >
                                  Add category
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestRemoveCategory(draft.topicId, "questions")}
                                  disabled={
                                    !canRemoveCategory(draft.topicId) ||
                                    deletingCategoryId === draft.topicId
                                  }
                                  className="h-11 rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  {deletingCategoryId === draft.topicId ? "Removing..." : "Remove category"}
                                </button>
                                <select
                                  value={draft.difficulty}
                                  onChange={(event) => updateQuestionDraft(question.id, "difficulty", event.target.value)}
                                  className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                                >
                                  <option value="foundation">Foundation</option>
                                  <option value="core">Core</option>
                                  <option value="stretch">Stretch</option>
                                </select>
                                <select
                                  value={draft.type}
                                  onChange={(event) => updateQuestionDraft(question.id, "type", event.target.value)}
                                  className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                                >
                                  <option value="multiple_choice">Test</option>
                                  <option value="free_text">Free answer</option>
                                </select>
                              </div>

                              <textarea
                                value={draft.prompt}
                                onChange={(event) => updateQuestionDraft(question.id, "prompt", event.target.value)}
                                placeholder="Actual question"
                                className="mt-3 min-h-24 w-full rounded-lg border border-black/10 bg-white px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                              />

                              {draft.type === "multiple_choice" ? (
                                <div className="mt-3 grid gap-3 md:grid-cols-2">
                                  {(["optionA", "optionB", "optionC", "optionD"] as const).map((field, optionIndex) => (
                                    <input
                                      key={field}
                                      value={draft[field]}
                                      onChange={(event) => updateQuestionDraft(question.id, field, event.target.value)}
                                      placeholder={`Answer ${String.fromCharCode(65 + optionIndex)}`}
                                      className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                                    />
                                  ))}
                                  <select
                                    value={draft.correctOptionIndex}
                                    onChange={(event) => updateQuestionDraft(question.id, "correctOptionIndex", event.target.value)}
                                    className="h-11 rounded-lg border border-black/10 bg-white px-4 text-sm outline-none transition focus:border-[#5b7cfa]"
                                  >
                                    <option value="0">Correct answer: A</option>
                                    <option value="1">Correct answer: B</option>
                                    <option value="2">Correct answer: C</option>
                                    <option value="3">Correct answer: D</option>
                                  </select>
                                </div>
                              ) : (
                                <div className="mt-3 grid gap-3">
                                  <textarea
                                    value={draft.rubricText}
                                    onChange={(event) => updateQuestionDraft(question.id, "rubricText", event.target.value)}
                                    placeholder="Rubric points, one per line"
                                    className="min-h-24 w-full rounded-lg border border-black/10 bg-white px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                                  />
                                  <textarea
                                    value={draft.modelAnswer}
                                    onChange={(event) => updateQuestionDraft(question.id, "modelAnswer", event.target.value)}
                                    placeholder="Model answer"
                                    className="min-h-24 w-full rounded-lg border border-black/10 bg-white px-4 py-3 text-sm leading-6 outline-none transition focus:border-[#5b7cfa]"
                                  />
                                </div>
                              )}

                              <div className="mt-4 flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleSaveQuestion(question.id)}
                                  disabled={savingQuestionId === question.id}
                                  className="inline-flex h-11 items-center justify-center rounded-lg bg-[#1a1b1f] px-4 text-sm font-medium text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-70"
                                >
                                  {savingQuestionId === question.id ? "Saving..." : "Save question"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuestion(question.id, question.prompt)}
                                  disabled={deletingQuestionId === question.id}
                                  className="inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-70"
                                >
                                  {deletingQuestionId === question.id ? "Deleting..." : "Delete question"}
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Weak topics</div>
                <div className="mt-4 space-y-3">
                  {liveState.weakTopics.map((topic) => (
                    <div key={topic.topicId}>
                      <div className="flex items-center justify-between text-sm">
                        <span>{topic.label}</span>
                        <span>{topic.studentsAffected} students</span>
                      </div>
                      <div className="mt-2 h-2 rounded-full bg-black/8">
                        <div
                          className="h-2 rounded-full bg-[#ef8a62]"
                          style={{ width: `${topic.missRate}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Notification flow</div>
                <div className="mt-4 space-y-3">
                  {liveState.notifications.length === 0 ? (
                    <div className="text-sm text-black/55">No live notifications yet.</div>
                  ) : (
                    liveState.notifications.map((event) => (
                      <div key={event.id} className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="font-medium">{getNotificationDisplayTitle(event)}</div>
                          <div className="text-sm text-black/45">{formatDate(event.createdAt)}</div>
                        </div>
                        <p className="mt-2 text-sm leading-6 text-black/65">{getNotificationDisplayBody(event)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {surface === "settings" && viewer && liveState ? (
          <div className="grid gap-8 xl:grid-cols-[0.95fr_1.05fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm text-black/55">Profile settings</div>
                    <h2 className="mt-2 text-2xl font-semibold text-[#1a1b1f]">Your NoNameStudy account</h2>
                  </div>
                  <ThemeSwitch
                    themeMode={themeMode}
                    onToggle={() => setThemeMode((current) => (current === "light" ? "dark" : "light"))}
                  />
                </div>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-black/65">
                  Keep your profile details current so your study group sees the right name and your progress history stays tied to the right account.
                </p>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <label className="space-y-2">
                    <span className="text-sm font-medium text-black/70">Full name</span>
                    <input
                      value={settingsFullName}
                      onChange={(event) => setSettingsFullName(event.target.value)}
                      placeholder="Your full name"
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                    />
                  </label>

                  <label className="space-y-2">
                    <span className="text-sm font-medium text-black/70">Email</span>
                    <input
                      value={viewer.email}
                      readOnly
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#f5f2ea] px-4 text-black/55 outline-none"
                    />
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <div className="rounded-full bg-[#edf1ff] px-3 py-1 text-xs font-medium uppercase tracking-[0.08em] text-[#3d58c8]">
                    {viewer.role}
                  </div>
                  <div className="rounded-full bg-[#f5f2ea] px-3 py-1 text-xs font-medium text-black/60">
                    Group: {liveState.group.name}
                  </div>
                </div>

                <div className="mt-5 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="max-w-xl">
                      <div className="font-medium text-[#1a1b1f]">Hide my name on the leaderboard</div>
                      <p className="mt-1 text-sm leading-6 text-black/60">
                        Keep your rank visible while replacing your name with dashes for other students. Admins can still identify accounts when managing the group.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHideLeaderboardName((current) => !current)}
                      className={`relative inline-flex h-8 w-14 shrink-0 rounded-full transition ${
                        hideLeaderboardName ? "bg-[#1a1b1f]" : "bg-black/10"
                      }`}
                      aria-pressed={hideLeaderboardName}
                    >
                      <span
                        className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition ${
                          hideLeaderboardName ? "left-7" : "left-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {settingsMessage ? (
                  <div className="mt-4 rounded-lg border border-[#d8e0ff] bg-[#f3f6ff] px-4 py-3 text-sm text-[#2943a5]">
                    {settingsMessage}
                  </div>
                ) : null}

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveProfileSettings}
                    disabled={isSavingSettings}
                    className="rounded-lg bg-[#1a1b1f] px-4 py-3 text-sm font-medium text-white transition hover:bg-black disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSavingSettings ? "Saving profile..." : "Save profile"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="rounded-lg border border-black/10 px-4 py-3 text-sm font-medium text-black/70 transition hover:bg-black/[0.03]"
                  >
                    Sign out
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Security</div>
                <h3 className="mt-2 text-xl font-semibold text-[#1a1b1f]">Email 2FA</h3>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-black/65">
                  When signing in, we will send you a verification code to your email before access is finished.
                </p>

                <div className="mt-5 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="max-w-xl">
                      <div className="font-medium text-[#1a1b1f]">Enable 2FA</div>
                      <p className="mt-1 text-sm leading-6 text-black/60">
                        Google sign-in does not need this code step, but email sign-in will ask for it when this is on.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRequestTwoFactorToggle(!twoFactorEnabled)}
                      disabled={isSavingTwoFactor}
                      className={`relative inline-flex h-8 w-14 shrink-0 rounded-full transition disabled:cursor-wait disabled:opacity-60 ${
                        twoFactorEnabled ? "bg-[#1a1b1f]" : "bg-black/10"
                      }`}
                      aria-pressed={twoFactorEnabled}
                    >
                      <span
                        className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-sm transition ${
                          twoFactorEnabled ? "left-7" : "left-1"
                        }`}
                      />
                    </button>
                  </div>
                  <div className="mt-3 inline-flex rounded-full bg-white px-3 py-1 text-xs font-medium text-black/60">
                    {twoFactorEnabled ? "Enabled" : "Disabled"}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Security</div>
                <h3 className="mt-2 text-xl font-semibold text-[#1a1b1f]">Change your password</h3>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-black/65">
                  Use a password you will remember, but make it strong enough that nobody else in the group can get into your account by accident.
                </p>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <label className="space-y-2">
                    <span className="text-sm font-medium text-black/70">New password</span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="At least 8 characters"
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                    />
                  </label>

                  <label className="space-y-2">
                    <span className="text-sm font-medium text-black/70">Confirm new password</span>
                    <input
                      type="password"
                      value={confirmNewPassword}
                      onChange={(event) => setConfirmNewPassword(event.target.value)}
                      placeholder="Repeat your new password"
                      className="h-11 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-4 outline-none transition focus:border-[#5b7cfa]"
                    />
                  </label>
                </div>

                <div className="mt-5">
                  <button
                    type="button"
                    onClick={handleChangePassword}
                    disabled={isSavingPassword}
                    className="rounded-lg bg-[#5b7cfa] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#4a69de] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isSavingPassword ? "Updating password..." : "Update password"}
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Study group settings</div>
                <h3 className="mt-2 text-xl font-semibold text-[#1a1b1f]">{liveState.group.name}</h3>
                <p className="mt-3 text-sm leading-6 text-black/65">
                  This is the shared space your account belongs to right now. It holds your materials, practice work, and the private progress view for the group.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Members</div>
                    <div className="mt-2 text-2xl font-semibold">{liveState.group.memberCount}</div>
                    <div className="mt-1 text-sm text-black/55">Total people in this study group</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Students</div>
                    <div className="mt-2 text-2xl font-semibold">{liveState.group.studentCount}</div>
                    <div className="mt-1 text-sm text-black/55">Tracked on the practice dashboard</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Materials</div>
                    <div className="mt-2 text-2xl font-semibold">{materials.length}</div>
                    <div className="mt-1 text-sm text-black/55">Files currently attached to this group</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Ready materials</div>
                    <div className="mt-2 text-2xl font-semibold">
                      {materials.filter((material) => material.status === "ready").length}
                    </div>
                    <div className="mt-1 text-sm text-black/55">Available in this group</div>
                  </div>
                </div>

                <div className="mt-5 rounded-lg border border-black/10 bg-[#f7f5ef] px-4 py-4">
                  <div className="text-sm font-medium text-black/70">Invite code</div>
                  <div className="mt-2 text-lg font-semibold text-[#1a1b1f]">
                    {isAdmin ? liveState.group.inviteCode ?? "Not available yet" : "Private to admins"}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-black/60">
                    {isAdmin
                      ? "Share this code with new students when you want them to join the group without creating the account for them yourself."
                      : "An admin can share the invite code when they want you to join another private study group."}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Your activity snapshot</div>
                <div className="mt-4 space-y-3">
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Current role</div>
                    <div className="mt-2 text-lg font-semibold text-[#1a1b1f]">{viewer.role}</div>
                    <div className="mt-1 text-sm text-black/60">
                      {isAdmin
                        ? "You can manage materials, students, and the shared dashboard for this group."
                        : "You can open materials, work through practice sets, and see only your own progress."}
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Saved notifications</div>
                    <div className="mt-2 text-lg font-semibold text-[#1a1b1f]">{liveState.notifications.length}</div>
                    <div className="mt-1 text-sm text-black/60">
                      Recent group updates, result-ready messages, and reminder events connected to your account.
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <div className="text-sm text-black/55">Practice visibility</div>
                    <div className="mt-2 text-lg font-semibold text-[#1a1b1f]">
                      {isAdmin ? "Whole-group view" : "Private-to-you view"}
                    </div>
                    <div className="mt-1 text-sm text-black/60">
                      {isAdmin
                        ? "You can open student detail and follow scores, errors, weak topics, and recent attempts across the group."
                        : "Your work is visible to admins, while you only see your own scores, materials, and study progress."}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {surface === "ops" && isAdmin && liveState ? (
          <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
            <div className="space-y-6">
              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">API surface</div>
                <div className="mt-4 space-y-3 text-sm leading-6 text-black/70">
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <span className="font-medium text-black">GET /api/live-state</span>
                    <div>Returns the real signed-in viewer, study group, practice set, students, materials, and weak-topic data.</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <span className="font-medium text-black">POST /api/evaluate</span>
                    <div>Saves attempts, question scores, mastery snapshots, and result notifications for the signed-in student.</div>
                  </div>
                  <div className="rounded-lg bg-[#fbfaf7] px-4 py-4">
                    <span className="font-medium text-black">POST /api/admin/students</span>
                    <div>Creates a real Supabase auth user, profile, and student membership for the group.</div>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
                <div className="text-sm text-black/55">Supabase alignment</div>
                <div className="mt-4 space-y-3 text-sm leading-6 text-black/70">
                  <div className="rounded-lg bg-white px-4 py-4 ring-1 ring-black/8">
                    <div className="font-medium text-black">Live project config</div>
                    <div className="mt-2">
                      Status:{" "}
                      <span className={supabaseConfigured ? "text-[#0c7a58]" : "text-[#b45309]"}>
                        {supabaseConfigured ? "Connected to env values" : "Missing Supabase env values"}
                      </span>
                    </div>
                    <div>Project host: {projectHost}</div>
                    <div>Browser client: {browserSupabase ? "Initialized" : "Waiting for env"}</div>
                  </div>
                  <div className="rounded-lg bg-white px-4 py-4 ring-1 ring-black/8">
                    <div className="font-medium text-black">Database bootstrap</div>
                    <div className="mt-2">
                      Status:{" "}
                      <span className={liveBootstrap?.connected ? "text-[#0c7a58]" : "text-[#b45309]"}>
                        {liveBootstrap?.connected ? "Live Supabase query working" : "Waiting for live query"}
                      </span>
                    </div>
                    <div>First group: {liveBootstrap?.firstGroupName ?? "Not loaded yet"}</div>
                    <div>Invite code: {liveBootstrap?.firstInviteCode ?? "Not loaded yet"}</div>
                    <div>Membership rows: {liveBootstrap?.membershipCount ?? 0}</div>
                    {liveBootstrap?.error ? (
                      <div className="mt-2 text-[#b45309]">Error: {liveBootstrap.error}</div>
                    ) : null}
                  </div>
                  <div className="rounded-lg bg-[#edf1ff] px-4 py-4">
                    Auth: the app now uses real Supabase sign-in, role-aware loading, and sign-out.
                  </div>
                  <div className="rounded-lg bg-[#dff6ee] px-4 py-4">
                    Attempts: every student submission now saves attempts, feedback, and mastery snapshots to the database.
                  </div>
                  <div className="rounded-lg bg-[#ffe7c0] px-4 py-4">
                    Dashboard: student list, error counts, and recent attempts are role-aware and driven from the saved records.
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-black/10 bg-white px-5 py-5">
              <div className="text-sm text-black/55">Question bank preview</div>
              <div className="mt-4 space-y-4">
                {practiceQuestions.map((question) => (
                  <div key={question.id} className="rounded-lg border border-black/10 px-4 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="font-medium">{question.prompt}</div>
                      <div className="rounded-full bg-[#f1ede3] px-3 py-1 text-xs font-medium uppercase tracking-[0.08em] text-black/60">
                        {question.type === "multiple_choice" ? "MCQ" : "Free text"}
                      </div>
                    </div>
                    <div className="mt-2 text-sm text-black/60">
                      Topic: {getCategoryLabel(question.topicId)}
                    </div>
                    {question.type === "free_text" ? (
                      <div className="mt-3 space-y-2 text-sm text-black/65">
                        {question.rubric.map((point) => (
                          <div key={point} className="rounded-lg bg-[#fbfaf7] px-3 py-2">
                            {point}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {deleteAllHomeworkConfirmation ? (
          <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 px-5">
            <div className="w-full max-w-sm rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Delete live homeworks</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Are you sure?</h3>
              <p className="mt-3 text-sm leading-6 text-black/65">
                This removes all turned-in homeworks from the current group for students.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteAllHomeworkConfirmation(false)}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteAllLiveHomeworks()}
                  disabled={isDeletingAllHomework}
                  className="h-11 rounded-lg bg-rose-600 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                >
                  {isDeletingAllHomework ? "Deleting..." : "Yes"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {categoryDeleteConfirmation ? (
          <div className="fixed inset-0 z-[81] flex items-center justify-center bg-black/40 px-5">
            <div className="w-full max-w-sm rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Remove category</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Are you sure?</h3>
              <p className="mt-3 text-sm leading-6 text-black/65">
                Remove {categoryDeleteConfirmation.topicTitle}? Materials, homework, and questions in this category
                will move to the fallback category.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCategoryDeleteConfirmation(null)}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmRemoveCategory()}
                  disabled={deletingCategoryId === categoryDeleteConfirmation.topicId}
                  className="h-11 rounded-lg bg-rose-600 text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                >
                  {deletingCategoryId === categoryDeleteConfirmation.topicId ? "Removing..." : "Yes"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {eventActionConfirmation ? (
          <div className="fixed inset-0 z-[82] flex items-center justify-center bg-black/45 px-5">
            <div className="w-full max-w-sm rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Event action</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">
                {eventActionConfirmation.mode === "start"
                  ? "Start event?"
                  : eventActionConfirmation.mode === "end"
                    ? "End event?"
                    : eventActionConfirmation.mode === "delete"
                      ? "Delete event?"
                      : eventDraft.id
                        ? "Save event changes?"
                        : "Draft event?"}
              </h3>
              <p className="mt-3 text-sm leading-6 text-black/65">
                {eventActionConfirmation.title}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setEventActionConfirmation(null)}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmEventAction()}
                  className={`h-11 rounded-lg text-sm font-medium text-white ${
                    eventActionConfirmation.mode === "delete" || eventActionConfirmation.mode === "end"
                      ? "bg-rose-600"
                      : "bg-[#1a1b1f]"
                  }`}
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {notificationDeleteConfirmation ? (
          <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/45 px-5">
            <div className="w-full max-w-sm rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Delete notification</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">
                {notificationDeleteConfirmation.mode === "all" ? "Delete All?" : "Delete this notification?"}
              </h3>
              <p className="mt-3 text-sm leading-6 text-black/65">
                {notificationDeleteConfirmation.mode === "all"
                  ? "This hides every notification in the current list."
                  : notificationDeleteConfirmation.title}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setNotificationDeleteConfirmation(null)}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteNotification}
                  className="h-11 rounded-lg bg-rose-600 text-sm font-medium text-white"
                >
                  Yes
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {isNotificationsOpen && liveState ? (
          <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 px-4 py-4 sm:items-center">
            <div className="max-h-[86vh] w-full max-w-lg overflow-hidden rounded-lg bg-white shadow-[0_24px_70px_rgba(0,0,0,0.28)]">
              <div className="border-b border-black/10 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm text-black/55">Notifications</div>
                    <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Latest updates</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNotificationsOpen(false);
                      setSelectedNotificationId(null);
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-black/65"
                    aria-label="Close notifications"
                  >
                    X
                  </button>
                </div>
                <select
                  value={notificationFilter}
                  onChange={(event) =>
                    setNotificationFilter(
                      event.target.value as "all" | "unread" | "homework" | "groups" | "tests" | "announcements",
                    )
                  }
                  className="mt-4 h-10 w-full rounded-lg border border-black/10 bg-[#fbfaf7] px-3 text-sm text-black/75 outline-none"
                >
                  <option value="all">All</option>
                  <option value="unread">Unread</option>
                  <option value="announcements">Announcements</option>
                  <option value="homework">Homework</option>
                  <option value="groups">Groups</option>
                  <option value="tests">Tests</option>
                </select>
              </div>

              <div className="max-h-[52vh] overflow-y-auto px-5 py-4">
                {selectedNotification ? (
                  <div className="space-y-4">
                    <div>
                      <div className="text-sm text-black/55">Topic</div>
                      <h4 className="mt-1 text-xl font-semibold text-[#1a1b1f]">
                        {getNotificationDisplayTitle(selectedNotification)}
                      </h4>
                      <div className="mt-1 text-sm text-black/50">
                        {formatNotificationTime(selectedNotification.createdAt)}
                      </div>
                    </div>
                    <p className="text-sm leading-6 text-black/70">
                      {getNotificationDisplayBody(selectedNotification)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedNotificationId(null)}
                        className="inline-flex h-10 items-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleRequestDeleteNotification(selectedNotification.id, selectedNotification.title)
                        }
                        className="inline-flex h-10 items-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-medium text-rose-600"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : visibleNotifications.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-black/10 px-4 py-5 text-sm text-black/55">
                    No notifications here.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleNotifications.map((notification) => {
                      const unread = !readNotificationIds.includes(notification.id);
                      return (
                        <button
                          key={notification.id}
                          type="button"
                          onClick={() => handleOpenNotification(notification.id)}
                          className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-3 text-left"
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${unread ? "bg-[#5b7cfa]" : "bg-black/15"}`} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-[#1a1b1f]">
                              {getNotificationDisplayTitle(notification)}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-black/50">
                              {getNotificationDisplayBody(notification)}
                            </span>
                          </span>
                          <span className="text-xs text-black/45">{formatNotificationTime(notification.createdAt)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {!selectedNotification ? (
                <div className="flex flex-wrap justify-end gap-2 border-t border-black/10 px-5 py-4">
                  <button
                    type="button"
                    onClick={handleMarkAllNotificationsRead}
                    className="inline-flex h-10 items-center rounded-lg border border-black/10 bg-white px-4 text-sm font-medium text-black/70"
                  >
                    Mark all read
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAllNotifications}
                    className="inline-flex h-10 items-center rounded-lg bg-rose-600 px-4 text-sm font-medium text-white"
                  >
                    Delete All
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {studentProfileModalId && selectedStudent ? (
          <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/40 px-4 py-4 sm:items-center">
            <div className="w-full max-w-md rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Student profile</div>
              <h3 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">
                {getStudentVisibilityLabel(selectedStudent, viewer).displayName}
              </h3>
              <div className="mt-2 text-sm text-black/60">{selectedStudent.email}</div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-lg bg-[#fbfaf7] px-3 py-3">
                  <div className="font-semibold">{selectedStudent.attemptsCount}</div>
                  <div className="text-black/50">Attempts</div>
                </div>
                <div className="rounded-lg bg-[#fbfaf7] px-3 py-3">
                  <div className="font-semibold">{selectedStudent.averageScore}%</div>
                  <div className="text-black/50">Score</div>
                </div>
                <div className="rounded-lg bg-[#fbfaf7] px-3 py-3">
                  <div className="font-semibold">{selectedStudent.latestScore ?? 0}%</div>
                  <div className="text-black/50">Latest</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStudentProfileModalId(null)}
                className="mt-5 h-11 w-full rounded-lg bg-[#1a1b1f] text-sm font-medium text-white"
              >
                Back
              </button>
            </div>
          </div>
        ) : null}

        {leaderboardProfileModalId && selectedLeaderboardEntry ? (
          <div className="fixed inset-0 z-[65] flex items-end justify-center bg-black/40 px-4 py-4 sm:items-center">
            <div className="w-full max-w-md rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Leaderboard profile</div>
              <h3 className="mt-1 text-2xl font-semibold text-[#1a1b1f]">
                {selectedLeaderboardEntry.realName ?? selectedLeaderboardEntry.displayName}
              </h3>
              <div className="mt-2 text-sm text-black/60">
                {selectedLeaderboardEntry.email ?? "Identity hidden"}
              </div>
              <div className="mt-4 rounded-lg bg-[#fbfaf7] px-4 py-4 text-sm">
                Rank #{selectedLeaderboardEntry.rank} · Attempts {selectedLeaderboardEntry.attemptsCount}
              </div>
              <button
                type="button"
                onClick={() => setLeaderboardProfileModalId(null)}
                className="mt-5 h-11 w-full rounded-lg bg-[#1a1b1f] text-sm font-medium text-white"
              >
                Back
              </button>
            </div>
          </div>
        ) : null}

            </div>
          </div>
        ) : null}

        {policyUpdateConfirmation ? (
          <div className="fixed inset-0 z-[86] flex items-center justify-center bg-black/45 px-5">
            <div className="w-full max-w-sm rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Update policy</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">Are you sure?</h3>
              <p className="mt-3 text-sm leading-6 text-black/65">
                Updating the agreement will make users agree again the next time it appears.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPolicyUpdateConfirmation(null)}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmSavePolicy()}
                  disabled={isSavingPolicy}
                  className="h-11 rounded-lg bg-[#1a1b1f] text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                >
                  {isSavingPolicy ? "Saving..." : "Yes"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {twoFactorConfirmation ? (
          <div className="fixed inset-0 z-[87] flex items-center justify-center bg-black/45 px-5">
            <div className="w-full max-w-sm rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">Email 2FA</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">
                {twoFactorConfirmation.nextEnabled ? "Turn on 2FA?" : "Turn off 2FA?"}
              </h3>
              <p className="mt-3 text-sm leading-6 text-black/65">
                {twoFactorConfirmation.nextEnabled
                  ? "When signing in, we will send you a verification code to your email."
                  : "Email sign-in will stop asking for the verification code."}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTwoFactorConfirmation(null)}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmTwoFactorToggle()}
                  disabled={isSavingTwoFactor}
                  className="h-11 rounded-lg bg-[#1a1b1f] text-sm font-medium text-white disabled:cursor-wait disabled:opacity-70"
                >
                  {isSavingTwoFactor ? "Saving..." : "Yes"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {session && sitePolicy && !sitePolicy.viewerAccepted ? (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 px-5">
            <div className="w-full max-w-lg rounded-lg bg-white px-5 py-5 shadow-[0_24px_70px_rgba(0,0,0,0.24)]">
              <div className="text-sm text-black/55">License and agreement</div>
              <h3 className="mt-1 text-xl font-semibold text-[#1a1b1f]">{sitePolicy.title}</h3>
              <div className="mt-4 max-h-[55vh] overflow-y-auto rounded-lg border border-black/10 bg-[#fbfaf7] px-4 py-4 text-sm leading-6 text-black/70 whitespace-pre-wrap">
                {sitePolicy.text}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="h-11 rounded-lg border border-black/10 bg-white text-sm font-medium text-black/70"
                >
                  No
                </button>
                <button
                  type="button"
                  onClick={() => void handleAgreeToPolicy()}
                  disabled={policyCountdown > 0 || isAcceptingPolicy}
                  className="h-11 rounded-lg bg-[#1a1b1f] text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isAcceptingPolicy
                    ? "Saving..."
                    : policyCountdown > 0
                      ? `Agree in ${policyCountdown}s`
                      : "Agree and continue"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>
      <footer className="border-t border-black/10 bg-[#f1ede3] px-5 py-4 pb-16 text-center text-xs font-medium text-black/50">
        <div className="mx-auto inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full bg-white/70 px-4 py-2">
          <span>Developed By Sakura Team</span>
          {hasContactInfo ? (
            <>
              <span className="text-black/25">|</span>
              <span>contact:</span>
              {contactInfo.email ? <span>{contactInfo.email}</span> : null}
              {contactInfo.phone ? <span>{contactInfo.phone}</span> : null}
              {contactInfo.facebook ? <span>{contactInfo.facebook}</span> : null}
            </>
          ) : null}
        </div>
      </footer>
      {session ? (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0d0d0f] px-6 pb-2 pt-1.5 text-white shadow-[0_-10px_35px_rgba(0,0,0,0.28)]">
          <div className="mx-auto grid max-w-sm grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                if (surface === "welcome") {
                  window.location.reload();
                  return;
                }
                setSurface("welcome");
              }}
              className="flex flex-col items-center gap-0.5 text-xs"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="m3 10 9-7 9 7" />
                <path d="M5 10v10h14V10" />
              </svg>
              Home
            </button>
            <button
              type="button"
              onClick={() => setSurface("settings")}
              className="flex flex-col items-center gap-0.5 text-xs"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
              </svg>
              Account
            </button>
          </div>
        </nav>
      ) : null}
    </main>
  );
}

