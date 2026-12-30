import type { Todo } from "./todoApi";

/**
 * Finds a todo by id in the nested list returned by the API: top-level
 * todos carry their sub-todos in `children`, so the search recurses.
 * Returns `null` when no todo with the id exists.
 */
export function findTodo(todos: Todo[], id: string): Todo | null {
    for (const todo of todos) {
        if (todo.id === id) {
            return todo;
        }
        const child = findTodo(todo.children, id);
        if (child) {
            return child;
        }
    }
    return null;
}
