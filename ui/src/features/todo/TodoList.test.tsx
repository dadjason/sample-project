import { describe, expect, it } from "vitest";

import { findTodo } from "./findTodo";
import type { Todo } from "./todoApi";

function makeTodo(id: string, children: Todo[] = []): Todo {
    return {
        id,
        task: `Task ${id}`,
        deadline: "2026-12-31",
        isCompleted: false,
        details: null,
        parentId: children.length > 0 ? null : "parent",
        isOverdue: false,
        createdAt: "2026-12-30T09:00:00Z",
        completedAt: null,
        children,
    };
}

describe("findTodo", () => {
    it("finds a top-level todo", () => {
        const parent = makeTodo("parent");

        // Act
        const todo = findTodo([parent], "parent");

        // Assert
        expect(todo).toBe(parent);
    });

    it("finds a child todo nested under its parent", () => {
        const child = makeTodo("child");
        const parent = makeTodo("parent", [child]);

        // Act
        const todo = findTodo([parent], "child");

        // Assert
        expect(todo).toBe(child);
    });

    it("returns null when the id is not present", () => {
        const parent = makeTodo("parent", [makeTodo("child")]);

        // Act
        const todo = findTodo([parent], "missing");

        // Assert
        expect(todo).toBeNull();
    });

    it("returns null for an empty list", () => {
        // Act
        const todo = findTodo([], "anything");

        // Assert
        expect(todo).toBeNull();
    });
});
