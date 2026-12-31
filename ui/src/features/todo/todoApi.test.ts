import { afterEach, describe, expect, it, vi } from "vitest";

import { createTodo, deleteTodo, fetchTodos, NotFoundError, setTodoCompleted, updateTodo, type Todo, type TodoInput } from "./todoApi";

const todo: Todo = {
    id: "1",
    task: "Task 1",
    deadline: "2026-12-31",
    isCompleted: false,
    details: null,
    parentId: null,
    isOverdue: false,
    createdAt: "2026-12-30T09:00:00Z",
    completedAt: null,
    children: [],
};

const input: TodoInput = { task: "Task 1", deadline: "2026-12-31", details: null };

function stubFetch(response: Response) {
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("fetchTodos", () => {
    it("returns the parsed todo list", async () => {
        stubFetch(new Response(JSON.stringify([todo]), { status: 200 }));

        // Act
        const todos = await fetchTodos();

        // Assert
        expect(todos).toEqual([todo]);
    });

    it("throws with the status when the request fails", async () => {
        stubFetch(new Response(null, { status: 500 }));

        // Act
        const promise = fetchTodos();

        // Assert
        await expect(promise).rejects.toThrow("Failed to load todos (500)");
    });
});

describe("setTodoCompleted", () => {
    it("PATCHes the completed flag", async () => {
        const fetchMock = stubFetch(new Response(null, { status: 204 }));

        // Act
        await setTodoCompleted("1", true);

        // Assert
        expect(fetchMock).toHaveBeenCalledWith("http://localhost:5118/api/todos/1/completed", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isCompleted: true }),
        });
    });

    it("throws with the status when the request fails", async () => {
        stubFetch(new Response(null, { status: 500 }));

        // Act
        const promise = setTodoCompleted("1", true);

        // Assert
        await expect(promise).rejects.toThrow("Failed to update todo (500)");
    });
});

describe("createTodo", () => {
    it("POSTs to the collection without a parent and returns the created todo", async () => {
        const fetchMock = stubFetch(new Response(JSON.stringify(todo), { status: 201 }));

        // Act
        const created = await createTodo(input);

        // Assert
        expect(fetchMock).toHaveBeenCalledWith("http://localhost:5118/api/todos", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
        });
        expect(created).toEqual(todo);
    });

    it("POSTs to the parent's children endpoint with a parent", async () => {
        const fetchMock = stubFetch(new Response(JSON.stringify(todo), { status: 201 }));

        // Act
        await createTodo(input, "parent-1");

        // Assert
        expect(fetchMock).toHaveBeenCalledWith("http://localhost:5118/api/todos/parent-1/children", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
        });
    });

    it("throws with the status when the request fails", async () => {
        stubFetch(new Response(null, { status: 400 }));

        // Act
        const promise = createTodo(input);

        // Assert
        await expect(promise).rejects.toThrow("Failed to create todo (400)");
    });
});

describe("updateTodo", () => {
    it("PUTs the updated input", async () => {
        const fetchMock = stubFetch(new Response(null, { status: 200 }));

        // Act
        await updateTodo("1", input);

        // Assert
        expect(fetchMock).toHaveBeenCalledWith("http://localhost:5118/api/todos/1", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
        });
    });

    it("throws with the status when the request fails", async () => {
        stubFetch(new Response(null, { status: 404 }));

        // Act
        const promise = updateTodo("1", input);

        // Assert
        await expect(promise).rejects.toThrow("Failed to update todo (404)");
    });

    it("throws a NotFoundError on 404", async () => {
        stubFetch(new Response(null, { status: 404 }));

        // Act
        const promise = updateTodo("1", input);

        // Assert
        await expect(promise).rejects.toBeInstanceOf(NotFoundError);
    });
});

describe("deleteTodo", () => {
    it("DELETEs the todo", async () => {
        const fetchMock = stubFetch(new Response(null, { status: 204 }));

        // Act
        await deleteTodo("1");

        // Assert
        expect(fetchMock).toHaveBeenCalledWith("http://localhost:5118/api/todos/1", { method: "DELETE" });
    });

    it("throws with the status when the request fails", async () => {
        stubFetch(new Response(null, { status: 404 }));

        // Act
        const promise = deleteTodo("1");

        // Assert
        await expect(promise).rejects.toThrow("Failed to delete todo (404)");
    });
});
