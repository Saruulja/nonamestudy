import { describe, expect, it } from "vitest";

import { evaluateSubmission, retrieveRelevantChunks } from "./evaluation";
import { getQuestionById } from "./mock-data";

describe("evaluateSubmission", () => {
  it("grades multiple choice deterministically", () => {
    const result = evaluateSubmission([
      {
        questionId: "55555555-5555-4555-8555-555555555555",
        selectedOptionId: "88888888-8888-4888-8888-888888888882",
      },
      {
        questionId: "66666666-6666-4666-8666-666666666666",
        textAnswer: "Each input should have exactly one output.",
      },
      {
        questionId: "77777777-7777-4777-8777-777777777777",
        textAnswer: "Set it to zero and factor.",
      },
    ]);

    const mcqFeedback = result.answerFeedback.find(
      (entry) => entry.questionId === "55555555-5555-4555-8555-555555555555",
    );
    expect(mcqFeedback?.isCorrect).toBe(true);
    expect(result.maxScore).toBeGreaterThan(0);
  });

  it("returns material-grounded chunks for free-text evaluation", () => {
    const question = getQuestionById("66666666-6666-4666-8666-666666666666");
    if (!question || question.type !== "free_text") {
      throw new Error("Expected free-text question");
    }

    const chunks = retrieveRelevantChunks(question, {
      questionId: question.id,
      textAnswer: "A function needs one output for each input.",
    });

    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0].topicId).toBe(question.topicId);
  });
});
