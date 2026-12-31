const API_BASE = "http://localhost:5118/api/todos";

export interface Todo {
    id: string;
    task: string;
    deadline: string;
    isCompleted: boolean;
    details: string | null;
    parentId: string | null;
    isOverdue: boolean;
    createdAt: string;
    completedAt: string | null;
    children: Todo[];
}

// Thrown when the server reports an unknown id (404). The store is
// in-memory and re-seeds with fresh ids on restart, so a 404 usually
// means the UI is holding stale ids and should resync instead of failing.
export class NotFoundError extends Error {
    constructor(action: string) {
        super(`Failed to ${action} (404)`);
        this.name = "NotFoundError";
    }
}

function ensureOk(response: Response, action: string): void {
    if (response.ok) {
        return;
    }
    if (response.status === 404) {
        throw new NotFoundError(action);
    }
    throw new Error(`Failed to ${action} (${response.status})`);
}

export async function fetchTodos(): Promise<Todo[]> {
    const response = await fetch(API_BASE);
    if (!response.ok) {
        throw new Error(`Failed to load todos (${response.status})`);
    }
    return response.json();
}

export async function setTodoCompleted(id: string, isCompleted: boolean): Promise<void> {
    const response = await fetch(`${API_BASE}/${id}/completed`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted }),
    });
    ensureOk(response, "update todo");
}

export interface TodoInput {
    task: string;
    deadline: string;
    details: string | null;
}

export async function createTodo(input: TodoInput, parentId?: string): Promise<Todo> {
    const response = await fetch(parentId ? `${API_BASE}/${parentId}/children` : API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    ensureOk(response, "create todo");
    return response.json();
}

export async function updateTodo(id: string, input: TodoInput): Promise<void> {
    const response = await fetch(`${API_BASE}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    ensureOk(response, "update todo");
}

export async function deleteTodo(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/${id}`, { method: "DELETE" });
    ensureOk(response, "delete todo");
}
