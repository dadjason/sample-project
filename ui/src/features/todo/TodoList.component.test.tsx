import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Todo } from "./todoApi";
import TodoList from "./TodoList";
import todoReducer, { loadTodos, toggleTodo } from "./todoSlice";

vi.mock("./todoApi", () => ({
    fetchTodos: vi.fn(),
    setTodoCompleted: vi.fn(),
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
}));

import { createTodo, fetchTodos, setTodoCompleted } from "./todoApi";

function makeTodo(id: string, task: string, children: Todo[] = [], isOverdue = false, overrides: Partial<Todo> = {}): Todo {
    return {
        id,
        task,
        deadline: "2026-12-31",
        isCompleted: false,
        details: null,
        parentId: children.length > 0 ? null : "parent-1",
        isOverdue,
        createdAt: "2026-12-30T09:00:00Z",
        completedAt: null,
        children,
        ...overrides,
    };
}

function renderWithStore() {
    const store = configureStore({ reducer: { todos: todoReducer } });
    return render(
        <Provider store={store}>
            <TodoList />
        </Provider>,
    );
}

// Renders and returns the store, so tests can dispatch rejected actions
// with no error message — the only way to reach the `error ?? ...`
// fallbacks, since real API failures always carry a message.
const noMessageError = { message: undefined } as unknown as Parameters<typeof loadTodos.rejected>[0];

function renderWithStoreAndDispatch() {
    const store = configureStore({ reducer: { todos: todoReducer } });
    render(
        <Provider store={store}>
            <TodoList />
        </Provider>,
    );
    return store;
}

describe("TodoList", () => {
    afterEach(cleanup);

    beforeEach(() => {
        vi.mocked(fetchTodos).mockReset();
        vi.mocked(setTodoCompleted).mockReset();
        vi.mocked(createTodo).mockReset();
    });

    it("opens the detail view for a sub-todo", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent", [makeTodo("child-1", "Child task")])]);
        renderWithStore();

        // Act
        await screen.findByText("Child task");
        const detailsButtons = screen.getAllByRole("button", { name: "Details" });
        await userEvent.click(detailsButtons[1]);

        // Assert
        expect(await screen.findByRole("heading", { name: "Child task" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "← Back to list" })).toBeInTheDocument();
    });

    it("highlights overdue todos in the red badge style", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Overdue task", [], true), makeTodo("parent-2", "On-time task")]);
        renderWithStore();

        // Act
        await screen.findByText("Overdue task");
        const badges = screen.getAllByText("2026-12-31", { selector: "span" });
        const overdueBadge = badges.find((badge) => badge.className.includes("bg-red-50"));
        const onTimeBadge = badges.find((badge) => badge.className.includes("bg-navy-200"));

        // Assert
        expect(overdueBadge).toBeDefined();
        expect(onTimeBadge).toBeDefined();
        expect(overdueBadge).toHaveClass("text-red-700");
        expect(onTimeBadge).toHaveClass("text-navy-800");
    });

    it("shows skeletons while a slow initial load is pending", async () => {
        vi.useFakeTimers();
        vi.mocked(fetchTodos).mockReturnValue(new Promise<Todo[]>(() => {}));

        try {
            renderWithStore();

            // Act
            await act(async () => {
                await vi.advanceTimersByTimeAsync(300);
            });

            // Assert
            expect(screen.getByRole("list", { busy: true })).toBeInTheDocument();
            expect(document.querySelectorAll("li.animate-pulse")).toHaveLength(3);
        } finally {
            vi.useRealTimers();
        }
    });

    it("shows the empty state when there are no todos", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderWithStore();
        await screen.findByText("No todos yet.");

        // Assert
        expect(screen.getByRole("button", { name: "Add todo" })).toBeInTheDocument();
    });

    it("creates a todo from the create form and closes it", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(createTodo).mockResolvedValue(undefined);

        // Act
        renderWithStore();
        await screen.findByText("No todos yet.");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));
        await userEvent.type(screen.getByLabelText("Task"), "New task");
        await userEvent.type(screen.getByLabelText("Deadline"), "2027-01-15");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));

        // Assert
        expect(createTodo).toHaveBeenCalledWith({ task: "New task", deadline: "2027-01-15", details: null }, undefined);
        expect(screen.getByRole("button", { name: "Add todo" })).toBeInTheDocument();
    });

    it("closes the create form with Cancel", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderWithStore();
        await screen.findByText("No todos yet.");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));
        // The toggle button also becomes "Cancel" while the form is open.
        await userEvent.click(screen.getAllByRole("button", { name: "Cancel" })[1]);

        // Assert
        expect(screen.queryByLabelText("Task")).not.toBeInTheDocument();
    });

    it("toggles a completed todo back to incomplete", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Done task", [], false, { isCompleted: true })]);
        vi.mocked(setTodoCompleted).mockResolvedValue(undefined);

        // Act
        renderWithStore();
        await screen.findByText("Done task");
        await userEvent.click(screen.getByRole("checkbox"));

        // Assert
        expect(setTodoCompleted).toHaveBeenCalledWith("1", false);
    });

    it("shows details text on a card when present", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Task with details", [], false, { details: "Card details" })]);

        // Act
        renderWithStore();

        // Assert
        expect(await screen.findByText("Card details")).toBeInTheDocument();
    });

    it("shows the error banner above the list when a mutation fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Existing task")]);
        vi.mocked(setTodoCompleted).mockRejectedValue(new Error("Failed to update todo (500)"));

        // Act
        renderWithStore();
        await screen.findByText("Existing task");
        await userEvent.click(screen.getByRole("checkbox"));

        // Assert
        expect(await screen.findByText("Failed to update todo (500)")).toBeInTheDocument();
        expect(screen.getByText("Existing task")).toBeInTheDocument();
    });

    it("uses the fallback message when a failed load has no error", async () => {
        vi.mocked(fetchTodos).mockReturnValue(new Promise<Todo[]>(() => {}));
        const store = renderWithStoreAndDispatch();

        // Act
        await act(async () => {
            store.dispatch(loadTodos.rejected(noMessageError, "", undefined));
        });

        // Assert
        expect(screen.getByText("Failed to load todos")).toBeInTheDocument();
    });

    it("uses the fallback message when a failed mutation has no error", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Existing task")]);
        const store = renderWithStoreAndDispatch();
        await screen.findByText("Existing task");

        // Act
        await act(async () => {
            store.dispatch(toggleTodo.rejected(noMessageError, "", { id: "1", isCompleted: true }));
        });

        // Assert
        expect(screen.getByText("Something went wrong")).toBeInTheDocument();
        expect(screen.getByText("Existing task")).toBeInTheDocument();
    });

    it("uses the fallback message in the detail view when a mutation fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Existing task")]);
        const store = renderWithStoreAndDispatch();
        await screen.findByText("Existing task");
        await userEvent.click(screen.getByRole("button", { name: "Details" }));

        // Act
        await act(async () => {
            store.dispatch(toggleTodo.rejected(noMessageError, "", { id: "1", isCompleted: true }));
        });

        // Assert
        expect(screen.getByText("Something went wrong")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Existing task" })).toBeInTheDocument();
    });

    it("shows the error card with Retry when loading fails", async () => {
        vi.mocked(fetchTodos).mockRejectedValue(new Error("Failed to load todos (500)"));
        renderWithStore();

        // Act
        await screen.findByText("Something went wrong");

        // Assert
        expect(screen.getByText("Failed to load todos (500)")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    });
});
