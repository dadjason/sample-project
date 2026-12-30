import { describe, expect, it } from "vitest";

import type { Todo } from "./todoApi";
import reducer, { addTodo, editTodo, loadTodos, removeTodo, toggleTodo, type TodoState } from "./todoSlice";

function makeTodo(id: string): Todo {
    return {
        id,
        task: `Task ${id}`,
        deadline: "2026-12-31",
        isCompleted: false,
        details: null,
        parentId: null,
        isOverdue: false,
        createdAt: "2026-12-30T09:00:00Z",
        completedAt: null,
        children: [],
    };
}

const initialState: TodoState = { todos: [], status: "idle", error: null };

describe("todos reducer", () => {
    it("loadTodos pending sets loading and clears error", () => {
        // Act
        const state = reducer({ ...initialState, error: "boom" }, loadTodos.pending("", undefined));

        // Assert
        expect(state.status).toBe("loading");
        expect(state.error).toBeNull();
    });

    it("loadTodos fulfilled stores todos and sets succeeded", () => {
        const todos = [makeTodo("1")];

        // Act
        const state = reducer(initialState, loadTodos.fulfilled(todos, "", undefined));

        // Assert
        expect(state.status).toBe("succeeded");
        expect(state.todos).toEqual(todos);
    });

    it("loadTodos rejected sets failed with the error message", () => {
        // Act
        const state = reducer(initialState, loadTodos.rejected(new Error("Failed to load todos (500)"), "", undefined));

        // Assert
        expect(state.status).toBe("failed");
        expect(state.error).toBe("Failed to load todos (500)");
    });

    it("mutation fulfilled replaces todos with the refetched list", () => {
        const todos = [makeTodo("1"), makeTodo("2")];

        // Act
        const state = reducer(initialState, toggleTodo.fulfilled(todos, "", { id: "1", isCompleted: true }));

        // Assert
        expect(state.status).toBe("succeeded");
        expect(state.todos).toEqual(todos);
    });

    it("addTodo rejected sets failed with the create error message", () => {
        // Act
        const state = reducer(
            initialState,
            addTodo.rejected(new Error("Failed to create todo (400)"), "", { input: { task: "x", deadline: "2026-12-31", details: null } }),
        );

        // Assert
        expect(state.status).toBe("failed");
        expect(state.error).toBe("Failed to create todo (400)");
    });

    it("editTodo and removeTodo fulfilled replace todos", () => {
        const todos = [makeTodo("1")];

        // Act
        const edited = reducer(
            initialState,
            editTodo.fulfilled(todos, "", { id: "1", input: { task: "x", deadline: "2026-12-31", details: null } }),
        );
        const removed = reducer(initialState, removeTodo.fulfilled(todos, "", "1"));

        // Assert
        expect(edited.todos).toEqual(todos);
        expect(removed.todos).toEqual(todos);
    });
});
