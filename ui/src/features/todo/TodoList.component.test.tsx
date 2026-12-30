import { configureStore } from "@reduxjs/toolkit";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Todo } from "./todoApi";
import TodoList from "./TodoList";
import todoReducer from "./todoSlice";

vi.mock("./todoApi", () => ({
    fetchTodos: vi.fn(),
    setTodoCompleted: vi.fn(),
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
}));

import { fetchTodos } from "./todoApi";

function makeTodo(id: string, task: string, children: Todo[] = [], isOverdue = false): Todo {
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

describe("TodoList", () => {
    afterEach(cleanup);

    beforeEach(() => {
        vi.mocked(fetchTodos).mockReset();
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
