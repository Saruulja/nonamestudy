import { attemptHistory, studentProgress, studyGroup, topics, users } from "./mock-data";
import type { GroupAnalytics, StudentProgress, UserProfile } from "./types";

function average(values: number[]) {
  if (values.length === 0) {
    return 0;
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function getStudentProgress(userId: string): StudentProgress | undefined {
  return studentProgress.find((entry) => entry.userId === userId);
}

export function getStudents(): UserProfile[] {
  return users.filter((user) => user.role === "student");
}

export function getGroupAnalytics(): GroupAnalytics {
  const students = getStudents();
  const progressEntries = students
    .map((student) => getStudentProgress(student.id))
    .filter((entry): entry is StudentProgress => Boolean(entry));

  const activeStudents = progressEntries.filter((entry) => entry.weeklyProgress > 0).length;
  const averageScore = average(progressEntries.map((entry) => entry.averageScore));
  const completionRate = average(
    progressEntries.map((entry) => Math.round((entry.weeklyProgress / entry.weeklyGoal) * 100)),
  );

  const weakTopics = topics
    .map((topic) => {
      const studentsAffected = progressEntries.filter((entry) =>
        entry.weakTopicIds.includes(topic.id),
      ).length;
      const missRate = students.length === 0 ? 0 : Math.round((studentsAffected / students.length) * 100);

      return {
        topicId: topic.id,
        label: topic.title,
        missRate,
        studentsAffected,
      };
    })
    .sort((left, right) => right.missRate - left.missRate);

  const topicMastery = topics.map((topic) => {
    const scores = attemptHistory
      .filter((attempt) => !attempt.weakTopicIds.includes(topic.id))
      .map((attempt) => attempt.scorePercent);

    return {
      topicId: topic.id,
      label: topic.title,
      score: scores.length === 0 ? 58 : average(scores),
    };
  });

  return {
    metrics: [
      {
        label: "Group average",
        value: `${averageScore}%`,
        detail: `${studyGroup.memberCount} members in ${studyGroup.name}`,
      },
      {
        label: "Weekly completion",
        value: `${completionRate}%`,
        detail: `${activeStudents} active students this week`,
      },
      {
        label: "Invite code",
        value: studyGroup.inviteCode,
        detail: "Students join privately with this code",
      },
    ],
    scoreSeries: attemptHistory.map((attempt) => ({
      label: new Date(attempt.submittedAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      score: attempt.scorePercent,
    })),
    weakTopics,
    topicMastery,
  };
}
