import { configureStore } from "@reduxjs/toolkit";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Todo } from "./todoApi";
import TodoDetail from "./TodoDetail";
import todoReducer from "./todoSlice";

vi.mock("./todoApi", () => ({
    fetchTodos: vi.fn(),
    setTodoCompleted: vi.fn(),
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
}));

import { createTodo, deleteTodo, fetchTodos, setTodoCompleted, updateTodo } from "./todoApi";

function makeTodo(overrides: Partial<Todo> = {}): Todo {
    return {
        id: "1",
        task: "Parent task",
        deadline: "2026-12-31",
        isCompleted: false,
        details: "Some details",
        parentId: null,
        isOverdue: false,
        createdAt: "2026-12-30T09:00:00Z",
        completedAt: null,
        children: [],
        ...overrides,
    };
}

function renderDetail(todo: Todo, onBack = vi.fn()) {
    const store = configureStore({ reducer: { todos: todoReducer } });
    render(
        <Provider store={store}>
            <TodoDetail todo={todo} onBack={onBack} />
        </Provider>,
    );
    return { onBack };
}

afterEach(cleanup);

beforeEach(() => {
    vi.mocked(fetchTodos).mockReset();
    vi.mocked(setTodoCompleted).mockReset();
    vi.mocked(createTodo).mockReset();
    vi.mocked(updateTodo).mockReset();
    vi.mocked(deleteTodo).mockReset();
    vi.stubGlobal("confirm", vi.fn());
});

describe("TodoDetail", () => {
    it("shows the task, details, deadline, and dates in view mode", () => {
        // Act
        renderDetail(makeTodo());

        // Assert
        expect(screen.getByRole("heading", { name: "Parent task" })).toBeInTheDocument();
        expect(screen.getByText("Some details")).toBeInTheDocument();
        expect(screen.getByText("2026-12-31")).toBeInTheDocument();
        expect(screen.getByText(new Date("2026-12-30T09:00:00Z").toLocaleString())).toBeInTheDocument();
        expect(screen.getByText("—")).toBeInTheDocument();
    });

    it("shows the completed date and struck-through task for a completed todo", () => {
        // Act
        renderDetail(makeTodo({ isCompleted: true, completedAt: "2026-12-29T10:00:00Z" }));

        // Assert
        expect(screen.getByRole("heading", { name: "Parent task" })).toHaveClass("line-through");
        expect(screen.getByText(new Date("2026-12-29T10:00:00Z").toLocaleString())).toBeInTheDocument();
    });

    it("highlights an overdue todo in red", () => {
        // Act
        renderDetail(makeTodo({ isOverdue: true }));

        // Assert
        expect(screen.getByText("2026-12-31")).toHaveClass("text-red-700");
    });

    it("hides details and the sub-todo button for a child todo", () => {
        // Act
        renderDetail(makeTodo({ parentId: "parent-1", details: null }));

        // Assert
        expect(screen.queryByText("Some details")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add sub-todo" })).not.toBeInTheDocument();
    });

    it("toggles completion when the checkbox is clicked", async () => {
        vi.mocked(setTodoCompleted).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderDetail(makeTodo());
        await userEvent.click(screen.getByRole("checkbox"));

        // Assert
        expect(setTodoCompleted).toHaveBeenCalledWith("1", true);
    });

    it("calls onBack when Back is clicked", async () => {
        const { onBack } = renderDetail(makeTodo());

        // Act
        await userEvent.click(screen.getByRole("button", { name: "← Back to list" }));

        // Assert
        expect(onBack).toHaveBeenCalledOnce();
    });

    it("edits the todo and returns to view mode on submit", async () => {
        vi.mocked(updateTodo).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderDetail(makeTodo());
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        await userEvent.clear(screen.getByLabelText("Task"));
        await userEvent.type(screen.getByLabelText("Task"), "Renamed task");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        // Assert
        expect(updateTodo).toHaveBeenCalledWith("1", { task: "Renamed task", deadline: "2026-12-31", details: "Some details" });
        expect(screen.getByRole("heading", { name: "Parent task" })).toBeInTheDocument();
    });

    it("returns to view mode when editing is cancelled", async () => {
        // Act
        renderDetail(makeTodo());
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

        // Assert
        expect(screen.getByRole("heading", { name: "Parent task" })).toBeInTheDocument();
    });

    it("adds a sub-todo under the parent", async () => {
        vi.mocked(createTodo).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderDetail(makeTodo());
        await userEvent.click(screen.getByRole("button", { name: "Add sub-todo" }));
        await userEvent.type(screen.getByLabelText("Task"), "Child task");
        await userEvent.type(screen.getByLabelText("Deadline"), "2027-01-15");
        await userEvent.click(screen.getByRole("button", { name: "Add sub-todo" }));

        // Assert
        expect(createTodo).toHaveBeenCalledWith({ task: "Child task", deadline: "2027-01-15", details: null }, "1");
    });

    it("returns to view mode when adding a sub-todo is cancelled", async () => {
        // Act
        renderDetail(makeTodo());
        await userEvent.click(screen.getByRole("button", { name: "Add sub-todo" }));
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

        // Assert
        expect(screen.getByRole("heading", { name: "Parent task" })).toBeInTheDocument();
    });

    it("deletes the todo and goes back when confirmed", async () => {
        vi.mocked(confirm).mockReturnValue(true);
        vi.mocked(deleteTodo).mockResolvedValue(undefined);
        vi.mocked(fetchTodos).mockResolvedValue([]);
        const { onBack } = renderDetail(makeTodo());

        // Act
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        expect(confirm).toHaveBeenCalledWith('Delete "Parent task"?');
        expect(deleteTodo).toHaveBeenCalledWith("1");
        expect(onBack).toHaveBeenCalledOnce();
    });

    it("mentions sub-todos in the delete confirmation when children exist", async () => {
        vi.mocked(confirm).mockReturnValue(false);
        const child = makeTodo({ id: "child-1", task: "Child task", parentId: "1" });

        // Act
        renderDetail(makeTodo({ children: [child] }));
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        expect(confirm).toHaveBeenCalledWith('Delete "Parent task" and its sub-todos?');
        expect(deleteTodo).not.toHaveBeenCalled();
    });

    it("keeps the detail view when deletion is cancelled", async () => {
        vi.mocked(confirm).mockReturnValue(false);
        const { onBack } = renderDetail(makeTodo());

        // Act
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        expect(deleteTodo).not.toHaveBeenCalled();
        expect(onBack).not.toHaveBeenCalled();
        expect(screen.getByRole("heading", { name: "Parent task" })).toBeInTheDocument();
    });
});
