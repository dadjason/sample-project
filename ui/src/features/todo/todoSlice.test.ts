import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Todo } from "./todoApi";
import reducer, { addTodo, editTodo, loadTodos, removeTodo, toggleTodo, type TodoState } from "./todoSlice";

vi.mock("./todoApi", () => ({
    fetchTodos: vi.fn(),
    setTodoCompleted: vi.fn(),
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
}));

import { createTodo, deleteTodo, fetchTodos, setTodoCompleted, updateTodo } from "./todoApi";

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

describe("todos thunks", () => {
    beforeEach(() => {
        vi.mocked(fetchTodos).mockReset();
        vi.mocked(setTodoCompleted).mockReset();
        vi.mocked(createTodo).mockReset();
        vi.mocked(updateTodo).mockReset();
        vi.mocked(deleteTodo).mockReset();
    });

    it("loadTodos fetches the list", async () => {
        const todos = [makeTodo("1")];
        vi.mocked(fetchTodos).mockResolvedValue(todos);

        // Act
        const action = await loadTodos()(vi.fn(), vi.fn(), undefined);

        // Assert
        expect(action.type).toBe("todos/load/fulfilled");
        expect(action.payload).toEqual(todos);
    });

    it("toggleTodo updates completion then refetches", async () => {
        const todos = [makeTodo("1")];
        vi.mocked(setTodoCompleted).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue(todos);

        // Act
        const action = await toggleTodo({ id: "1", isCompleted: true })(vi.fn(), vi.fn(), undefined);

        // Assert
        expect(setTodoCompleted).toHaveBeenCalledWith("1", true);
        expect(action.payload).toEqual(todos);
    });

    it("addTodo creates then refetches, passing the parent id", async () => {
        const todos = [makeTodo("1")];
        const input = { task: "x", deadline: "2026-12-31", details: null };
        vi.mocked(createTodo).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue(todos);

        // Act
        const action = await addTodo({ input, parentId: "parent-1" })(vi.fn(), vi.fn(), undefined);

        // Assert
        expect(createTodo).toHaveBeenCalledWith(input, "parent-1");
        expect(action.payload).toEqual(todos);
    });

    it("editTodo updates then refetches", async () => {
        const todos = [makeTodo("1")];
        const input = { task: "x", deadline: "2026-12-31", details: null };
        vi.mocked(updateTodo).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue(todos);

        // Act
        const action = await editTodo({ id: "1", input })(vi.fn(), vi.fn(), undefined);

        // Assert
        expect(updateTodo).toHaveBeenCalledWith("1", input);
        expect(action.payload).toEqual(todos);
    });

    it("removeTodo deletes then refetches", async () => {
        const todos = [makeTodo("1")];
        vi.mocked(deleteTodo).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue(todos);

        // Act
        const action = await removeTodo("1")(vi.fn(), vi.fn(), undefined);

        // Assert
        expect(deleteTodo).toHaveBeenCalledWith("1");
        expect(action.payload).toEqual(todos);
    });
});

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

    it("pending sets loading and clears error for every mutation", () => {
        const state = { ...initialState, error: "boom" };

        // Act
        const pendingStates = [
            reducer(state, toggleTodo.pending("", { id: "1", isCompleted: true })),
            reducer(state, addTodo.pending("", { input: { task: "x", deadline: "2026-12-31", details: null } })),
            reducer(state, editTodo.pending("", { id: "1", input: { task: "x", deadline: "2026-12-31", details: null } })),
            reducer(state, removeTodo.pending("", "1")),
        ];

        // Assert
        for (const pendingState of pendingStates) {
            expect(pendingState.status).toBe("loading");
            expect(pendingState.error).toBeNull();
        }
    });

    it("rejected sets failed with the fallback message when the error has none", () => {
        // A rejected action whose error has no message: the typed API requires
        // a string, so cast through unknown to exercise the `??` fallbacks.
        const noMessage = { message: undefined } as unknown as Parameters<typeof loadTodos.rejected>[0];

        // Act
        const states = [
            reducer(initialState, loadTodos.rejected(noMessage, "", undefined)),
            reducer(initialState, toggleTodo.rejected(noMessage, "", { id: "1", isCompleted: true })),
            reducer(initialState, addTodo.rejected(noMessage, "", { input: { task: "x", deadline: "2026-12-31", details: null } })),
            reducer(
                initialState,
                editTodo.rejected(noMessage, "", { id: "1", input: { task: "x", deadline: "2026-12-31", details: null } }),
            ),
            reducer(initialState, removeTodo.rejected(noMessage, "", "1")),
        ];

        // Assert
        expect(states.map((state) => state.error)).toEqual([
            "Failed to load todos",
            "Failed to update todo",
            "Failed to create todo",
            "Failed to update todo",
            "Failed to delete todo",
        ]);
        for (const state of states) {
            expect(state.status).toBe("failed");
        }
    });

    it("addTodo fulfilled replaces todos", () => {
        const todos = [makeTodo("1")];

        // Act
        const state = reducer(initialState, addTodo.fulfilled(todos, "", { input: { task: "x", deadline: "2026-12-31", details: null } }));

        // Assert
        expect(state.status).toBe("succeeded");
        expect(state.todos).toEqual(todos);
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
