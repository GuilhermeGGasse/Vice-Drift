import "dotenv/config";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { generateTextMock } = vi.hoisted(() => ({
  generateTextMock: vi.fn(),
}));

vi.mock(
  "../../orchestrate/generation/generation.service.js",
  () => ({
    generateText: generateTextMock,
  })
);

import {
  maybeSummarizeChatConversation,
} from "../../domains/chat/chat-summary.service.js";

import {
  createChatConversation,
  createChatMessage,
  findChatConversationById,
  findUnsummarizedChatMessages,
} from "../../domains/chat/chat.repository.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

let userId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const user = await createUser({
    email:
      `chat-summary-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Summary Test",
  });

  userId = user.id;
});

beforeEach(() => {
  generateTextMock.mockReset();

  generateTextMock.mockResolvedValue({
    text: "Generated conversation summary.",
    model: "test-model",
  });
});

afterAll(async () => {
  if (userId) {
    await deleteUser(userId);
  }
});

describe("chat-summary.service", () => {
  it("does not summarize when there are fewer than 24 unsummarized messages", async () => {
    const conversation =
      await createChatConversation(
        userId
      );

    for (
      let index = 1;
      index <= 23;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Message ${index}`
      );
    }

    const result =
      await maybeSummarizeChatConversation(
        conversation
      );

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();

    expect(result.summary).toBeNull();

    expect(
      result.summarizedThroughMessageId
    ).toBeNull();

    const persisted =
      await findChatConversationById(
        conversation.id,
        userId
      );

    expect(
      persisted?.summary
    ).toBeNull();

    expect(
      persisted
        ?.summarizedThroughMessageId
    ).toBeNull();
  });

  it("summarizes the oldest 12 messages when 24 messages are unsummarized", async () => {
    const conversation =
      await createChatConversation(
        userId
      );

    const createdMessages = [];

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      const message =
        await createChatMessage(
          conversation.id,
          index % 2 === 0
            ? "assistant"
            : "user",
          `Message ${index}`
        );

      createdMessages.push(message);
    }

    const result =
      await maybeSummarizeChatConversation(
        conversation
      );

    expect(
      generateTextMock
    ).toHaveBeenCalledTimes(1);

    const generationRequest =
      generateTextMock.mock.calls[0][0];

    expect(
      generationRequest.systemPrompt
    ).toContain(
      "You maintain a compact memory summary"
    );

    expect(
      generationRequest.userPrompt
    ).toContain(
      "No previous summary exists."
    );

    for (
      let index = 1;
      index <= 12;
      index++
    ) {
      expect(
        generationRequest.userPrompt
      ).toContain(
        `Message ${index}`
      );
    }

    expect(
      generationRequest.userPrompt
    ).not.toContain(
      "Message 13"
    );

    expect(result.summary).toBe(
      "Generated conversation summary."
    );

    expect(
      result.summarizedThroughMessageId
    ).toBe(
      createdMessages[11].id
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userId
      );

    expect(
      persisted?.summary
    ).toBe(
      "Generated conversation summary."
    );

    expect(
      persisted
        ?.summarizedThroughMessageId
    ).toBe(
      createdMessages[11].id
    );
  });

  it("keeps the 12 most recent messages unsummarized", async () => {
    const conversation =
      await createChatConversation(
        userId
      );

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Recent-window message ${index}`
      );
    }

    const updatedConversation =
      await maybeSummarizeChatConversation(
        conversation
      );

    const remainingMessages =
      await findUnsummarizedChatMessages(
        conversation.id,
        updatedConversation
          .summarizedThroughMessageId
      );

    expect(
      remainingMessages
    ).toHaveLength(12);

    expect(
      remainingMessages.map(
        (message) => message.content
      )
    ).toEqual([
      "Recent-window message 13",
      "Recent-window message 14",
      "Recent-window message 15",
      "Recent-window message 16",
      "Recent-window message 17",
      "Recent-window message 18",
      "Recent-window message 19",
      "Recent-window message 20",
      "Recent-window message 21",
      "Recent-window message 22",
      "Recent-window message 23",
      "Recent-window message 24",
    ]);
  });

  it("uses the existing summary when creating the next accumulated summary", async () => {
    const conversation =
      await createChatConversation(
        userId
      );

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Cycle message ${index}`
      );
    }

    generateTextMock.mockResolvedValueOnce({
      text: "First accumulated summary.",
      model: "test-model",
    });

    const firstSummary =
      await maybeSummarizeChatConversation(
        conversation
      );

    expect(firstSummary.summary).toBe(
      "First accumulated summary."
    );

    for (
      let index = 25;
      index <= 36;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Cycle message ${index}`
      );
    }

    generateTextMock.mockResolvedValueOnce({
      text: "Second accumulated summary.",
      model: "test-model",
    });

    const secondSummary =
      await maybeSummarizeChatConversation(
        firstSummary
      );

    expect(
      generateTextMock
    ).toHaveBeenCalledTimes(2);

    const secondGenerationRequest =
      generateTextMock.mock.calls[1][0];

    expect(
      secondGenerationRequest.userPrompt
    ).toContain(
      "First accumulated summary."
    );

    expect(
      secondGenerationRequest.userPrompt
    ).toContain(
      "Cycle message 13"
    );

    expect(
      secondGenerationRequest.userPrompt
    ).toContain(
      "Cycle message 24"
    );

    expect(
      secondGenerationRequest.userPrompt
    ).not.toContain(
      "Cycle message 25"
    );

    expect(
      secondSummary.summary
    ).toBe(
      "Second accumulated summary."
    );
  });

  it("advances the summarized-through marker on subsequent summary cycles", async () => {
    const conversation =
      await createChatConversation(
        userId
      );

    const messages = [];

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      const message =
        await createChatMessage(
          conversation.id,
          index % 2 === 0
            ? "assistant"
            : "user",
          `Marker message ${index}`
        );

      messages.push(message);
    }

    const firstResult =
      await maybeSummarizeChatConversation(
        conversation
      );

    expect(
      firstResult
        .summarizedThroughMessageId
    ).toBe(messages[11].id);

    for (
      let index = 25;
      index <= 36;
      index++
    ) {
      const message =
        await createChatMessage(
          conversation.id,
          index % 2 === 0
            ? "assistant"
            : "user",
          `Marker message ${index}`
        );

      messages.push(message);
    }

    const secondResult =
      await maybeSummarizeChatConversation(
        firstResult
      );

    expect(
      secondResult
        .summarizedThroughMessageId
    ).toBe(messages[23].id);

    expect(
      Number(
        secondResult
          .summarizedThroughMessageId
      )
    ).toBeGreaterThan(
      Number(
        firstResult
          .summarizedThroughMessageId
      )
    );
  });

  it("throws when the generated summary is empty and does not advance the marker", async () => {
    const conversation =
      await createChatConversation(
        userId
      );

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Empty-summary message ${index}`
      );
    }

    generateTextMock.mockResolvedValueOnce({
      text: "   ",
      model: "test-model",
    });

    await expect(
      maybeSummarizeChatConversation(
        conversation
      )
    ).rejects.toThrow(
      "Generated chat summary is empty."
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userId
      );

    expect(
      persisted?.summary
    ).toBeNull();

    expect(
      persisted
        ?.summarizedThroughMessageId
    ).toBeNull();
  });
});