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
    if (!response.ok) {
        throw new Error(`Failed to update todo (${response.status})`);
    }
}

export interface TodoInput {
    task: string;
    deadline: string;
    details: string | null;
}

export async function createTodo(input: TodoInput, parentId?: string): Promise<void> {
    const response = await fetch(parentId ? `${API_BASE}/${parentId}/children` : API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw new Error(`Failed to create todo (${response.status})`);
    }
}

export async function updateTodo(id: string, input: TodoInput): Promise<void> {
    const response = await fetch(`${API_BASE}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
    });
    if (!response.ok) {
        throw new Error(`Failed to update todo (${response.status})`);
    }
}

export async function deleteTodo(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/${id}`, { method: "DELETE" });
    if (!response.ok) {
        throw new Error(`Failed to delete todo (${response.status})`);
    }
}
