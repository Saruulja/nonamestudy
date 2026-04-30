import type {
  AttemptSummary,
  Material,
  MaterialChunk,
  NotificationEvent,
  PracticeQuestion,
  PracticeSet,
  StudentProgress,
  StudyGroup,
  Topic,
  UserProfile,
} from "./types";

export const studyGroup: StudyGroup = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  name: "NoNameStudy Algebra Crew",
  inviteCode: "NNSTUDY-ALG",
  memberCount: 12,
  averageScore: 82,
  activeRate: 75,
};

export const users: UserProfile[] = [
  {
    id: "admin-sara",
    groupId: studyGroup.id,
    role: "admin",
    name: "Sara Chen",
    email: "sara@nonamestudy.app",
    streakDays: 19,
  },
  {
    id: "student-lina",
    groupId: studyGroup.id,
    role: "student",
    name: "Lina Park",
    email: "lina@nonamestudy.app",
    streakDays: 6,
  },
  {
    id: "student-omar",
    groupId: studyGroup.id,
    role: "student",
    name: "Omar Ali",
    email: "omar@nonamestudy.app",
    streakDays: 4,
  },
];

export const topics: Topic[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Quadratic Equations",
    description: "Factoring, discriminant reasoning, and interpreting roots.",
    color: "#5b7cfa",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    title: "Functions",
    description: "Domain, range, notation, and graph interpretation.",
    color: "#0f9d8f",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    title: "Polynomials",
    description: "Degree, expansion, and structural pattern spotting.",
    color: "#d97706",
  },
];

export const materials: Material[] = [
  {
    id: "mat-quad-guide",
    groupId: studyGroup.id,
    topicId: "11111111-1111-4111-8111-111111111111",
    title: "Quadratic Review Packet",
    format: "pdf",
    status: "ready",
    pages: 14,
    uploadedAt: "2026-04-21T08:30:00.000Z",
    uploadedBy: "admin-sara",
    isPinned: false,
  },
  {
    id: "mat-functions-notes",
    groupId: studyGroup.id,
    topicId: "22222222-2222-4222-8222-222222222222",
    title: "Functions Lesson Notes",
    format: "docx",
    status: "ready",
    pages: 8,
    uploadedAt: "2026-04-22T10:15:00.000Z",
    uploadedBy: "admin-sara",
    isPinned: false,
  },
  {
    id: "mat-polynomials-board",
    groupId: studyGroup.id,
    topicId: "33333333-3333-4333-8333-333333333333",
    title: "Polynomial Whiteboard Capture",
    format: "image",
    status: "processing",
    pages: 1,
    uploadedAt: "2026-04-25T12:00:00.000Z",
    uploadedBy: "admin-sara",
    isPinned: false,
  },
];

export const materialChunks: MaterialChunk[] = [
  {
    id: "chunk-quad-1",
    materialId: "mat-quad-guide",
    topicId: "11111111-1111-4111-8111-111111111111",
    page: 3,
    section: "Factoring workflow",
    excerpt:
      "Set the equation to zero, factor the trinomial, and use the zero product property to solve for each root.",
    keywords: ["factor", "zero product", "root", "solve", "trinomial"],
  },
  {
    id: "chunk-quad-2",
    materialId: "mat-quad-guide",
    topicId: "11111111-1111-4111-8111-111111111111",
    page: 6,
    section: "Discriminant meaning",
    excerpt:
      "The discriminant b^2 - 4ac tells how many real solutions the quadratic has: positive means two, zero means one repeated root, negative means no real roots.",
    keywords: ["discriminant", "real solutions", "repeated root", "positive", "negative"],
  },
  {
    id: "chunk-func-1",
    materialId: "mat-functions-notes",
    topicId: "22222222-2222-4222-8222-222222222222",
    page: 2,
    section: "Function rule",
    excerpt:
      "A relation is a function if each input is paired with exactly one output. Repeated inputs with different outputs violate the function rule.",
    keywords: ["function", "input", "output", "relation", "rule"],
  },
  {
    id: "chunk-func-2",
    materialId: "mat-functions-notes",
    topicId: "22222222-2222-4222-8222-222222222222",
    page: 5,
    section: "Domain and range",
    excerpt:
      "Domain is the set of possible input values. Range is the set of resulting output values.",
    keywords: ["domain", "range", "input values", "output values"],
  },
  {
    id: "chunk-poly-1",
    materialId: "mat-polynomials-board",
    topicId: "33333333-3333-4333-8333-333333333333",
    page: 1,
    section: "Expansion reminder",
    excerpt:
      "Distribute each term carefully and combine like terms only after the full expansion is complete.",
    keywords: ["distribute", "expand", "combine like terms"],
  },
];

export const questions: PracticeQuestion[] = [
  {
    id: "55555555-5555-4555-8555-555555555555",
    type: "multiple_choice",
    topicId: "11111111-1111-4111-8111-111111111111",
    difficulty: "foundation",
    prompt: "What does a discriminant of zero tell you about a quadratic equation?",
    options: [
      { id: "88888888-8888-4888-8888-888888888881", label: "A", value: "There are no real solutions." },
      { id: "88888888-8888-4888-8888-888888888882", label: "B", value: "There is one repeated real root." },
      { id: "88888888-8888-4888-8888-888888888883", label: "C", value: "There are two distinct real roots." },
      { id: "88888888-8888-4888-8888-888888888884", label: "D", value: "The equation cannot be factored." },
    ],
    correctOptionId: "88888888-8888-4888-8888-888888888882",
    explanation:
      "The study packet states that a zero discriminant means the quadratic has one repeated real root.",
  },
  {
    id: "66666666-6666-4666-8666-666666666666",
    type: "free_text",
    topicId: "22222222-2222-4222-8222-222222222222",
    difficulty: "core",
    prompt:
      "Explain how you would decide whether a relation is a function, and mention what would make it fail the rule.",
    rubric: [
      "States that each input must map to exactly one output.",
      "Mentions that repeated inputs with different outputs break the rule.",
      "Uses correct function vocabulary.",
    ],
    modelAnswer:
      "A relation is a function when every input is matched to exactly one output. It fails if the same input is paired with different outputs.",
  },
  {
    id: "77777777-7777-4777-8777-777777777777",
    type: "free_text",
    topicId: "11111111-1111-4111-8111-111111111111",
    difficulty: "stretch",
    prompt: "Describe the steps for solving a quadratic by factoring after moving everything to one side.",
    rubric: [
      "Says to set the equation equal to zero.",
      "Explains factoring the trinomial or expression.",
      "Applies the zero product property to get the roots.",
    ],
    modelAnswer:
      "First set the equation equal to zero. Then factor the expression. Finally, use the zero product property to solve each factor for a root.",
  },
];

export const practiceSets: PracticeSet[] = [
  {
    id: "44444444-4444-4444-8444-444444444444",
    groupId: studyGroup.id,
    title: "Midterm Boost Set",
    description: "Three mixed practice questions for the week before the algebra midterm.",
    topicIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
    questionIds: questions.map((question) => question.id),
    publishedAt: "2026-04-24T09:00:00.000Z",
    attemptCount: 18,
    assignedStudentCount: 11,
  },
];

export const attemptHistory: AttemptSummary[] = [
  {
    id: "attempt-1",
    userId: "student-lina",
    practiceSetId: "set-midterm-boost",
    submittedAt: "2026-04-24T14:00:00.000Z",
    scorePercent: 88,
    weakTopicIds: ["22222222-2222-4222-8222-222222222222"],
  },
  {
    id: "attempt-2",
    userId: "student-lina",
    practiceSetId: "set-midterm-boost",
    submittedAt: "2026-04-26T14:00:00.000Z",
    scorePercent: 92,
    weakTopicIds: [],
  },
  {
    id: "attempt-3",
    userId: "student-omar",
    practiceSetId: "set-midterm-boost",
    submittedAt: "2026-04-26T09:30:00.000Z",
    scorePercent: 71,
    weakTopicIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
  },
];

export const studentProgress: StudentProgress[] = [
  {
    userId: "student-lina",
    weeklyGoal: 5,
    weeklyProgress: 4,
    completedSets: 7,
    averageScore: 90,
    weakTopicIds: ["22222222-2222-4222-8222-222222222222"],
    lastActiveAt: "2026-04-26T14:00:00.000Z",
  },
  {
    userId: "student-omar",
    weeklyGoal: 5,
    weeklyProgress: 2,
    completedSets: 5,
    averageScore: 73,
    weakTopicIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
    lastActiveAt: "2026-04-26T09:30:00.000Z",
  },
];

export const notificationEvents: NotificationEvent[] = [
  {
    id: "notif-1",
    type: "practice_set",
    title: "New practice set published",
    body: "Midterm Boost Set is live for your group.",
    createdAt: "2026-04-24T09:05:00.000Z",
  },
  {
    id: "notif-2",
    type: "result_ready",
    title: "AI feedback is ready",
    body: "Lina received grounded feedback for Midterm Boost Set.",
    createdAt: "2026-04-24T14:02:00.000Z",
  },
  {
    id: "notif-3",
    type: "streak_nudge",
    title: "Keep your study streak alive",
    body: "Omar is one practice session away from a five-day streak.",
    createdAt: "2026-04-26T07:00:00.000Z",
  },
];

export function getQuestionById(questionId: string) {
  return questions.find((question) => question.id === questionId);
}

export function getTopicById(topicId: string) {
  return topics.find((topic) => topic.id === topicId);
}

export function getMaterialById(materialId: string) {
  return materials.find((material) => material.id === materialId);
}

export function getUserById(userId: string) {
  return users.find((user) => user.id === userId);
}
