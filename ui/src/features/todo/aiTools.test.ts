import { configureStore } from "@reduxjs/toolkit";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { executeAiTool } from "./aiTools";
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

import { createTodo, deleteTodo, fetchTodos, setTodoCompleted, updateTodo } from "./todoApi";

function makeTodo(id: string, task: string, children: Todo[] = [], overrides: Partial<Todo> = {}): Todo {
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
        children,
        ...overrides,
    };
}

function makeStore(todos: Todo[]) {
    const store = configureStore({ reducer: { todos: todoReducer } });
    store.dispatch(loadTodos.fulfilled(todos, "request-1", undefined));
    return store;
}

describe("executeAiTool", () => {
    beforeEach(() => {
        vi.mocked(fetchTodos).mockReset();
        vi.mocked(setTodoCompleted).mockReset();
        vi.mocked(createTodo).mockReset();
        vi.mocked(updateTodo).mockReset();
        vi.mocked(deleteTodo).mockReset();
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(setTodoCompleted).mockResolvedValue(undefined);
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Buy milk"));
        vi.mocked(updateTodo).mockResolvedValue(undefined);
        vi.mocked(deleteTodo).mockResolvedValue(undefined);
    });

    it("reports today's date", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "get_current_date", {});

        // Assert
        const now = new Date();
        const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        expect(JSON.parse(result)).toEqual({ today: expected });
    });

    it("adds days with calculate_date", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "calculate_date", {
            date: "2026-12-30",
            amount: 1,
            unit: "days",
        });

        // Assert
        expect(JSON.parse(result)).toEqual({ date: "2026-12-31", from: "2026-12-30", amount: 1, unit: "days" });
    });

    it("subtracts weeks with calculate_date", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "calculate_date", {
            date: "2026-12-30",
            amount: -2,
            unit: "weeks",
        });

        // Assert
        expect(JSON.parse(result)).toEqual({ date: "2026-12-16", from: "2026-12-30", amount: -2, unit: "weeks" });
    });

    it("clamps months to the last day of the target month", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "calculate_date", {
            date: "2026-01-31",
            amount: 1,
            unit: "months",
        });

        // Assert
        expect(JSON.parse(result)).toEqual({ date: "2026-02-28", from: "2026-01-31", amount: 1, unit: "months" });
    });

    it("rejects an invalid date for calculate_date", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "calculate_date", {
            date: "2026-02-30",
            amount: 1,
            unit: "days",
        });

        // Assert
        expect(result).toContain("Error");
    });

    it("rejects missing or bad arguments for calculate_date", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "calculate_date", {
            date: "2026-12-30",
            amount: 1,
            unit: "years",
        });

        // Assert
        expect(result).toContain("Error");
    });

    it("lists todos with parent task names", async () => {
        const todos = [makeTodo("1", "Parent", [makeTodo("2", "Child", [], { parentId: "1" })])];
        vi.mocked(fetchTodos).mockResolvedValue(todos);
        const store = makeStore(todos);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "list_todos", {});

        // Assert
        const listed = JSON.parse(result) as { task: string; parent_task: string | null }[];
        expect(listed).toEqual([
            expect.objectContaining({ task: "Parent", parent_task: null }),
            expect.objectContaining({ task: "Child", parent_task: "Parent" }),
        ]);
    });

    it("adds a todo", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Buy milk")]);
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_todo", { task: "Buy milk", deadline: "2026-12-31" });

        // Assert
        expect(result).toBe(`Added "Buy milk" due 2026-12-31.`);
        expect(createTodo).toHaveBeenCalledWith({ task: "Buy milk", deadline: "2026-12-31", details: null }, undefined);
    });

    it("reports an error when the add did not land (stale id resync)", async () => {
        // The thunk swallows a 404 and refetches, so it fulfills even
        // though nothing was added. A pre-existing duplicate with the
        // same task text must not fool the verification.
        vi.mocked(createTodo).mockRejectedValue(new Error("Failed to create todo (404)"));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("old", "Buy milk")]);
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_todo", { task: "Buy milk", deadline: "2026-12-31" });

        // Assert
        expect(result).toContain("Error");
        expect(result).toContain("list_todos");
    });

    it("rejects add_todo without a deadline", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_todo", { task: "Buy milk" });

        // Assert
        expect(result).toContain("Error");
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("rejects add_todo with a deadline that is not YYYY-MM-DD", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_todo", {
            task: "Buy milk",
            deadline: "2027-01-01T00:00:00",
        });

        // Assert
        expect(result).toContain("Error");
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("rejects edit_todo with a deadline that is not a real date", async () => {
        const store = makeStore([makeTodo("1", "Task")]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "edit_todo", { task: "Task", deadline: "2026-02-30" });

        // Assert
        expect(result).toContain("Error");
        expect(updateTodo).not.toHaveBeenCalled();
    });

    it("reports an error when adding fails", async () => {
        vi.mocked(createTodo).mockRejectedValue(new Error("Failed to create todo (400)"));
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_todo", { task: "Buy milk", deadline: "2026-12-31" });

        // Assert
        expect(result).toContain("Error");
    });

    it("adds a sub-todo under the parent matched by task text", async () => {
        vi.mocked(createTodo).mockResolvedValue(makeTodo("2", "Child", [], { parentId: "1" }));
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Parent", [makeTodo("2", "Child", [], { parentId: "1" })])]);
        const store = makeStore([makeTodo("1", "Parent")]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_sub_todo", {
            parent_task: "Parent",
            task: "Child",
            deadline: "2026-12-31",
        });

        // Assert
        expect(result).toBe(`Added sub-todo "Child" under "Parent" due 2026-12-31.`);
        expect(createTodo).toHaveBeenCalledWith({ task: "Child", deadline: "2026-12-31", details: null }, "1");
    });

    it("rejects a sub-todo for an unknown parent", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_sub_todo", {
            parent_task: "Missing",
            task: "Child",
            deadline: "2026-12-31",
        });

        // Assert
        expect(result).toContain("Error");
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("rejects a sub-todo under a child", async () => {
        const store = makeStore([makeTodo("1", "Parent", [makeTodo("2", "Child", [], { parentId: "1" })])]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "add_sub_todo", {
            parent_task: "Child",
            task: "Grandchild",
            deadline: "2026-12-31",
        });

        // Assert
        expect(result).toContain("Error");
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("edits a todo, keeping fields the model did not change", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "New task", [], { details: "Keep me" })]);
        const store = makeStore([makeTodo("1", "Old task", [], { details: "Keep me" })]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "edit_todo", { task: "Old task", new_task: "New task" });

        // Assert
        expect(result).toBe(`Updated "New task" due 2026-12-31.`);
        expect(updateTodo).toHaveBeenCalledWith("1", { task: "New task", deadline: "2026-12-31", details: "Keep me" });
    });

    it("sets completion by task text", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Task", [], { isCompleted: true })]);
        const store = makeStore([makeTodo("1", "Task")]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "set_completed", { task: "Task", is_completed: true });

        // Assert
        expect(result).toBe(`Completed "Task".`);
        expect(setTodoCompleted).toHaveBeenCalledWith("1", true);
    });

    it("deletes a todo by task text", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        const store = makeStore([makeTodo("1", "Doomed")]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "delete_todo", { task: "Doomed" });

        // Assert
        expect(result).toBe(`Deleted "Doomed".`);
        expect(deleteTodo).toHaveBeenCalledWith("1");
    });

    it("rejects an unknown tool", async () => {
        const store = makeStore([]);

        // Act
        const result = await executeAiTool(store.dispatch, store.getState, "fly_to_moon", {});

        // Assert
        expect(result).toContain("Error");
    });
});
