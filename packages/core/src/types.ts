export type UserRole = "admin" | "student";
export type MaterialFormat = "pdf" | "docx" | "image" | "text";
export type MaterialStatus = "ready" | "processing" | "failed";
export type QuestionType = "multiple_choice" | "free_text";

export interface StudyGroup {
  id: string;
  name: string;
  inviteCode: string;
  memberCount: number;
  averageScore: number;
  activeRate: number;
}

export interface UserProfile {
  id: string;
  groupId: string;
  role: UserRole;
  name: string;
  email: string;
  streakDays: number;
}

export interface Topic {
  id: string;
  title: string;
  description: string;
  color: string;
}

export interface Material {
  id: string;
  groupId: string;
  topicId: string;
  title: string;
  format: MaterialFormat;
  status: MaterialStatus;
  pages: number;
  uploadedAt: string;
  uploadedBy: string;
  isPinned: boolean;
}

export interface MaterialChunk {
  id: string;
  materialId: string;
  topicId: string;
  page: number;
  section: string;
  excerpt: string;
  keywords: string[];
}

export interface QuestionOption {
  id: string;
  label: string;
  value: string;
}

interface BaseQuestion {
  id: string;
  topicId: string;
  prompt: string;
  difficulty: "foundation" | "core" | "stretch";
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  type: "multiple_choice";
  options: QuestionOption[];
  correctOptionId: string;
  explanation: string;
}

export interface FreeTextQuestion extends BaseQuestion {
  type: "free_text";
  rubric: string[];
  modelAnswer: string;
}

export type PracticeQuestion = MultipleChoiceQuestion | FreeTextQuestion;

export interface PracticeSet {
  id: string;
  groupId: string;
  title: string;
  description: string;
  topicIds: string[];
  questionIds: string[];
  publishedAt: string;
  attemptCount: number;
  assignedStudentCount: number;
}

export interface AttemptSummary {
  id: string;
  userId: string;
  practiceSetId: string;
  submittedAt: string;
  scorePercent: number;
  weakTopicIds: string[];
}

export interface StudentProgress {
  userId: string;
  weeklyGoal: number;
  weeklyProgress: number;
  completedSets: number;
  averageScore: number;
  weakTopicIds: string[];
  lastActiveAt: string;
}

export interface WeakTopicSummary {
  topicId: string;
  label: string;
  missRate: number;
  studentsAffected: number;
}

export interface DashboardMetric {
  label: string;
  value: string;
  detail: string;
}

export interface ScorePoint {
  label: string;
  score: number;
}

export interface TopicMastery {
  topicId: string;
  label: string;
  score: number;
}

export interface GroupAnalytics {
  metrics: DashboardMetric[];
  scoreSeries: ScorePoint[];
  weakTopics: WeakTopicSummary[];
  topicMastery: TopicMastery[];
}

export interface NotificationEvent {
  id: string;
  type: "invite" | "practice_set" | "result_ready" | "streak_nudge";
  title: string;
  body: string;
  createdAt: string;
}

export interface SubmissionAnswer {
  questionId: string;
  selectedOptionId?: string;
  textAnswer?: string;
}

export interface EvaluationCitation {
  materialId: string;
  materialTitle?: string;
  section: string;
  page: number;
  excerpt: string;
}

export interface AnswerFeedback {
  questionId: string;
  score: number;
  maxScore: number;
  isCorrect: boolean;
  summary: string;
  explanation: string;
  improvementSteps: string[];
  weakTopics: string[];
  citations: EvaluationCitation[];
  insufficientSource?: boolean;
}

export interface AttemptEvaluation {
  attemptId: string;
  overallScore: number;
  maxScore: number;
  strengths: string[];
  focusAreas: string[];
  answerFeedback: AnswerFeedback[];
}
