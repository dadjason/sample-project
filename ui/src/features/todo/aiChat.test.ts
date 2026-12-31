import { configureStore } from "@reduxjs/toolkit";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { runAiChat } from "./aiChat";
import type { Todo } from "./todoApi";
import todoReducer, { loadTodos } from "./todoSlice";

vi.mock("./todoApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./todoApi")>()),
    fetchTodos: vi.fn(),
    setTodoCompleted: vi.fn(),
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
}));

vi.mock("@huggingface/transformers", () => ({
    TextStreamer: class {
        constructor(_tokenizer: unknown, options: { callback_function?: (text: string) => void }) {
            this.callback = options.callback_function;
        }
        callback?: (text: string) => void;
    },
}));

import { createTodo, fetchTodos, NotFoundError } from "./todoApi";

function makeTodo(id: string, task: string, overrides: Partial<Todo> = {}): Todo {
    return {
        id,
        task,
        deadline: "2026-12-31",
        isCompleted: false,
        details: null,
        parentId: null,
        isOverdue: false,
        createdAt: "2026-12-30T09:00:00Z",
        completedAt: null,
        children: [],
        ...overrides,
    };
}

function makeStore(todos: Todo[]) {
    const store = configureStore({ reducer: { todos: todoReducer } });
    store.dispatch(loadTodos.fulfilled(todos, "request-1", undefined));
    return store;
}

// A fake generator: each call returns the next scripted assistant message
// and streams its content through the streamer callback.
function fakeGenerator(script: { content?: string; tool_calls?: unknown[] }[]) {
    const calls: unknown[][] = [];
    const generator = vi.fn(async (messages: unknown[], options: { streamer?: { callback?: (text: string) => void } }) => {
        // Snapshot: runAiChat keeps mutating the same array between rounds.
        calls.push([...messages]);
        const next = script.shift() ?? { content: "" };
        if (next.content) {
            options.streamer?.callback?.(next.content);
        }
        return [{ generated_text: [...messages, { role: "assistant", content: next.content ?? "", tool_calls: next.tool_calls }] }];
    });
    return { generator: generator as never, calls };
}

describe("runAiChat", () => {
    beforeEach(() => {
        vi.mocked(fetchTodos).mockReset();
        vi.mocked(createTodo).mockReset();
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Buy milk"));
    });

    it("returns the assistant reply for a plain question", async () => {
        const store = makeStore([]);
        const { generator } = fakeGenerator([{ content: "Hello!" }]);
        const tokens: string[] = [];

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Hi" }], store.dispatch, store.getState, (token) =>
            tokens.push(token),
        );

        // Assert
        expect(history).toEqual([
            { role: "user", content: "Hi" },
            { role: "assistant", content: "Hello!" },
        ]);
        expect(tokens).toEqual(["Hello!"]);
    });

    it("sends a system prompt stating today's date and requiring get_current_date for relative dates", async () => {
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([{ content: "Hello!" }]);

        // Act
        await runAiChat(generator, [{ role: "user", content: "Hi" }], store.dispatch, store.getState, () => {});

        // Assert
        const now = new Date();
        const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const firstCall = calls[0] as { role: string; content: string }[];
        expect(firstCall[0].role).toBe("system");
        expect(firstCall[0].content).toContain(expected);
        expect(firstCall[0].content).toContain("get_current_date");
    });

    it("executes tool calls and feeds the result back before answering", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "Done — added Buy milk." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        expect(createTodo).toHaveBeenCalledWith({ task: "Buy milk", deadline: "2026-12-31", details: null }, undefined);
        expect(history.at(-1)).toEqual({ role: "assistant", content: "Done — added Buy milk." });
        const secondCall = calls[1] as { role: string; content: string }[];
        expect(secondCall).toContainEqual({ role: "tool", content: `Added "Buy milk" due 2026-12-31.` });
    });

    it("recovers a tool call whose JSON has an extra closing brace", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "wow"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "wow")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            { content: '<tool_call>\n{"name": "add_todo", "arguments": {"task": "wow", "deadline": "2026-12-31"}}}\n</tool_call>' },
            { content: "Done — added wow." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add wow" }], store.dispatch, store.getState, () => {});

        // Assert
        expect(createTodo).toHaveBeenCalledWith({ task: "wow", deadline: "2026-12-31", details: null }, undefined);
        expect(history.at(-1)).toEqual({ role: "assistant", content: "Done — added wow." });
        const secondCall = calls[1] as { role: string; content: string }[];
        expect(secondCall).toContainEqual({ role: "tool", content: `Added "wow" due 2026-12-31.` });
    });

    it("does not stream raw tool-call markup to the UI", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "wow"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "wow")]);
        const store = makeStore([]);
        const { generator } = fakeGenerator([
            {
                content: '<tool_call>\n{"name": "add_todo", "arguments": {"task": "wow", "deadline": "2026-12-31"}}\n</tool_call>',
                tool_calls: [{ type: "function", function: { name: "add_todo", arguments: { task: "wow", deadline: "2026-12-31" } } }],
            },
            { content: "Done — added wow." },
        ]);
        const tokens: string[] = [];

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add wow" }], store.dispatch, store.getState, (token) =>
            tokens.push(token),
        );

        // Assert
        expect(tokens.join("")).not.toContain("<tool_call>");
        expect(tokens.join("")).toBe("Done — added wow.");
        expect(history.at(-1)).toEqual({ role: "assistant", content: "Done — added wow." });
        expect(createTodo).toHaveBeenCalledWith({ task: "wow", deadline: "2026-12-31", details: null }, undefined);
    });

    it("reports each tool call through onToolCall without putting it in the history", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator } = fakeGenerator([
            {
                tool_calls: [
                    { type: "function", function: { name: "get_current_date", arguments: {} } },
                    { type: "function", function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } } },
                ],
            },
            { content: "Done — added Buy milk." },
        ]);
        const tokens: string[] = [];
        const toolCalls: string[] = [];

        // Act
        const history = await runAiChat(
            generator,
            [{ role: "user", content: "Add Buy milk" }],
            store.dispatch,
            store.getState,
            (token) => tokens.push(token),
            (name) => toolCalls.push(name),
        );

        // Assert
        expect(toolCalls).toEqual(["get_current_date", "add_todo"]);
        expect(tokens.join("")).toBe("Done — added Buy milk.");
        expect(history.at(-1)).toEqual({ role: "assistant", content: "Done — added Buy milk." });
    });

    it("does not show raw tool-call markup when the model emits a truncated tool call", async () => {
        const store = makeStore([]);
        const { generator } = fakeGenerator([
            { content: '<tool_call>\n{"name": "add_todo", "arguments": {"task": "wow10", "deadline": "2027-01-01"}' },
            { content: "Done — added wow10." },
        ]);
        const tokens: string[] = [];

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add wow10" }], store.dispatch, store.getState, (token) =>
            tokens.push(token),
        );

        // Assert
        expect(tokens.join("")).not.toContain("<tool_call>");
        expect(history.at(-1)).toEqual({ role: "assistant", content: "Done — added wow10." });
    });

    it("asks for a confirmation when the model returns no text after a tool call", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "" },
            { content: "Done — added Buy milk." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        expect(history.at(-1)).toEqual({ role: "assistant", content: "Done — added Buy milk." });
        const thirdCall = calls[2] as { role: string; content: string }[];
        expect(thirdCall.at(-1)).toEqual({ role: "user", content: "Please reply with a brief confirmation of what you did." });
    });

    it("falls back to the tool result when the model stays silent after a tool call", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "" },
            { content: "" },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        expect(history.at(-1)).toEqual({ role: "assistant", content: `Added "Buy milk" due 2026-12-31.` });
    });

    it("hints the model to summarize the change when it lists todos after a mutation", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            {
                tool_calls: [{ type: "function", function: { name: "list_todos", arguments: {} } }],
            },
            { content: "Done — added Buy milk." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        const thirdCall = calls[2] as { role: string; content: string }[];
        expect(thirdCall).toContainEqual({
            role: "tool",
            content:
                '[{"task":"Buy milk","deadline":"2026-12-31","is_completed":false,"details":null,"parent_task":null}]\nHint: you already changed the list this turn. Reply with a brief summary of what changed instead of repeating the list.',
        });
        expect(history.at(-1)).toEqual({
            role: "assistant",
            content: "Done — added Buy milk.",
        });
    });

    it("executes every add_todo call in a single round", async () => {
        vi.mocked(createTodo)
            .mockResolvedValueOnce(makeTodo("1", "First"))
            .mockResolvedValueOnce(makeTodo("2", "Second", { deadline: "2027-01-01" }));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "First"), makeTodo("2", "Second", { deadline: "2027-01-01" })]);
        const store = makeStore([]);
        const { generator } = fakeGenerator([
            {
                tool_calls: [
                    { type: "function", function: { name: "add_todo", arguments: { task: "First", deadline: "2026-12-31" } } },
                    { type: "function", function: { name: "add_todo", arguments: { task: "Second", deadline: "2027-01-01" } } },
                ],
            },
            { content: "Done — added both." },
        ]);

        // Act
        const history = await runAiChat(
            generator,
            [{ role: "user", content: "Add First and Second" }],
            store.dispatch,
            store.getState,
            () => {},
        );

        // Assert
        expect(createTodo).toHaveBeenCalledTimes(2);
        expect(createTodo).toHaveBeenCalledWith({ task: "First", deadline: "2026-12-31", details: null }, undefined);
        expect(createTodo).toHaveBeenCalledWith({ task: "Second", deadline: "2027-01-01", details: null }, undefined);
        expect(history.at(-1)).toEqual({
            role: "assistant",
            content: "Done — added both.",
        });
    });

    it("tells the model when an add did not land so it can verify and retry", async () => {
        // First refetch comes back empty (the add was swallowed by a
        // stale-id resync); the retry's refetch shows the todo.
        vi.mocked(createTodo).mockRejectedValueOnce(new NotFoundError("create todo")).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos)
            .mockResolvedValueOnce([])
            .mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            {
                tool_calls: [{ type: "function", function: { name: "list_todos", arguments: {} } }],
            },
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "Done — added Buy milk." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        const secondCall = calls[1] as { role: string; content: string }[];
        expect(secondCall.at(-1)).toEqual({
            role: "tool",
            content: "Error: could not add the todo. Call list_todos to see the current list, then try again.",
        });
        expect(createTodo).toHaveBeenCalledTimes(2);
        expect(history.at(-1)).toEqual({
            role: "assistant",
            content: "Done — added Buy milk.",
        });
    });

    it("does not accept a success claim after a tool error", async () => {
        // The add fails, then the model claims success anyway. The loop
        // must send it back to verify and retry instead of accepting.
        vi.mocked(createTodo).mockRejectedValueOnce(new NotFoundError("create todo")).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos)
            .mockResolvedValueOnce([])
            .mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "Done — added Buy milk." },
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "Done — added Buy milk." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        const thirdCall = calls[2] as { role: string; content: string }[];
        expect(thirdCall.at(-1)).toEqual({
            role: "user",
            content:
                "The last tool call failed. Do not claim the change happened: call list_todos to see the current list, then retry the action with the correct information.",
        });
        expect(createTodo).toHaveBeenCalledTimes(2);
        expect(history.at(-1)).toEqual({
            role: "assistant",
            content: "Done — added Buy milk.",
        });
    });

    it("does not accept a success claim after a tool error even when list_todos succeeds in between", async () => {
        // The add fails, the model verifies with list_todos (which
        // succeeds), then claims success anyway. The error must still
        // block the claim until the add itself succeeds.
        vi.mocked(createTodo).mockRejectedValueOnce(new NotFoundError("create todo")).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(fetchTodos)
            .mockResolvedValueOnce([])
            .mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);
        const { generator, calls } = fakeGenerator([
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            {
                tool_calls: [{ type: "function", function: { name: "list_todos", arguments: {} } }],
            },
            { content: "Done — added Buy milk." },
            {
                tool_calls: [
                    {
                        type: "function",
                        function: { name: "add_todo", arguments: { task: "Buy milk", deadline: "2026-12-31" } },
                    },
                ],
            },
            { content: "Done — added Buy milk." },
        ]);

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Add Buy milk" }], store.dispatch, store.getState, () => {});

        // Assert
        const fourthCall = calls[3] as { role: string; content: string }[];
        expect(fourthCall.at(-1)).toEqual({
            role: "user",
            content:
                "The last tool call failed. Do not claim the change happened: call list_todos to see the current list, then retry the action with the correct information.",
        });
        expect(createTodo).toHaveBeenCalledTimes(2);
        expect(history.at(-1)).toEqual({
            role: "assistant",
            content: "Done — added Buy milk.",
        });
    });

    it("stops after the maximum tool rounds", async () => {
        const store = makeStore([]);
        const loop = {
            tool_calls: [{ type: "function", function: { name: "list_todos", arguments: {} } }],
        };
        const { generator } = fakeGenerator(Array.from({ length: 25 }, () => loop));

        // Act
        const history = await runAiChat(generator, [{ role: "user", content: "Loop" }], store.dispatch, store.getState, () => {});

        // Assert
        expect(generator).toHaveBeenCalledTimes(21);
        expect(history.at(-1)).toEqual({
            role: "assistant",
            content: "[]",
        });
    });
});
