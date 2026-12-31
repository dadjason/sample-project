import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { createTodo, deleteTodo, fetchTodos, NotFoundError, setTodoCompleted, updateTodo, type Todo, type TodoInput } from "./todoApi";

export interface TodoState {
    todos: Todo[];
    status: "idle" | "loading" | "succeeded" | "failed";
    error: string | null;
}

const initialState: TodoState = {
    todos: [],
    status: "idle",
    error: null,
};

export const loadTodos = createAsyncThunk("todos/load", async () => {
    return fetchTodos();
});

// A 404 means the id is stale (the in-memory store re-seeds with fresh
// ids on restart). Resync with the current list instead of failing, so
// the UI drops the stale ids and the next attempt uses fresh ones.
async function resyncOnNotFound(action: () => Promise<void>): Promise<Todo[]> {
    try {
        await action();
    } catch (error) {
        if (!(error instanceof NotFoundError)) {
            throw error;
        }
    }
    return fetchTodos();
}

export const toggleTodo = createAsyncThunk("todos/toggle", async ({ id, isCompleted }: { id: string; isCompleted: boolean }) => {
    // The server cascades completion to parents/children, so refetch
    // rather than patching just the toggled todo locally.
    return resyncOnNotFound(() => setTodoCompleted(id, isCompleted));
});

export const addTodo = createAsyncThunk(
    "todos/add",
    async ({ input, parentId }: { input: TodoInput; parentId?: string }): Promise<{ created: Todo | null; todos: Todo[] }> => {
        // A 404 means the parent id is stale and nothing was created, so
        // `created` stays null and callers can tell the add did not land.
        let created: Todo | null = null;
        try {
            created = await createTodo(input, parentId);
        } catch (error) {
            if (!(error instanceof NotFoundError)) {
                throw error;
            }
        }
        return { created, todos: await fetchTodos() };
    },
);

export const editTodo = createAsyncThunk("todos/edit", async ({ id, input }: { id: string; input: TodoInput }) => {
    return resyncOnNotFound(() => updateTodo(id, input));
});

export const removeTodo = createAsyncThunk("todos/remove", async (id: string) => {
    return resyncOnNotFound(() => deleteTodo(id));
});

const todoSlice = createSlice({
    name: "todos",
    initialState,
    reducers: {
        // Forms that show their own inline error call this so the top banner
        // does not duplicate the message.
        clearError(state) {
            state.status = "succeeded";
            state.error = null;
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(loadTodos.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(loadTodos.fulfilled, (state, action: PayloadAction<Todo[]>) => {
                state.status = "succeeded";
                state.todos = action.payload;
            })
            .addCase(loadTodos.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.error.message ?? "Failed to load todos";
            })
            .addCase(toggleTodo.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(toggleTodo.fulfilled, (state, action: PayloadAction<Todo[]>) => {
                state.status = "succeeded";
                state.todos = action.payload;
            })
            .addCase(toggleTodo.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.error.message ?? "Failed to update todo";
            })
            .addCase(addTodo.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(addTodo.fulfilled, (state, action: PayloadAction<{ created: Todo | null; todos: Todo[] }>) => {
                state.status = "succeeded";
                state.todos = action.payload.todos;
            })
            .addCase(addTodo.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.error.message ?? "Failed to create todo";
            })
            .addCase(editTodo.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(editTodo.fulfilled, (state, action: PayloadAction<Todo[]>) => {
                state.status = "succeeded";
                state.todos = action.payload;
            })
            .addCase(editTodo.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.error.message ?? "Failed to update todo";
            })
            .addCase(removeTodo.pending, (state) => {
                state.status = "loading";
                state.error = null;
            })
            .addCase(removeTodo.fulfilled, (state, action: PayloadAction<Todo[]>) => {
                state.status = "succeeded";
                state.todos = action.payload;
            })
            .addCase(removeTodo.rejected, (state, action) => {
                state.status = "failed";
                state.error = action.error.message ?? "Failed to delete todo";
            });
    },
});

export const { clearError } = todoSlice.actions;

export default todoSlice.reducer;
