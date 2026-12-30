import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { createTodo, deleteTodo, fetchTodos, setTodoCompleted, updateTodo, type Todo, type TodoInput } from "./todoApi";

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

export const toggleTodo = createAsyncThunk("todos/toggle", async ({ id, isCompleted }: { id: string; isCompleted: boolean }) => {
    await setTodoCompleted(id, isCompleted);
    // The server cascades completion to parents/children, so refetch
    // rather than patching just the toggled todo locally.
    return fetchTodos();
});

export const addTodo = createAsyncThunk("todos/add", async ({ input, parentId }: { input: TodoInput; parentId?: string }) => {
    await createTodo(input, parentId);
    return fetchTodos();
});

export const editTodo = createAsyncThunk("todos/edit", async ({ id, input }: { id: string; input: TodoInput }) => {
    await updateTodo(id, input);
    return fetchTodos();
});

export const removeTodo = createAsyncThunk("todos/remove", async (id: string) => {
    await deleteTodo(id);
    return fetchTodos();
});

const todoSlice = createSlice({
    name: "todos",
    initialState,
    reducers: {},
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
            .addCase(addTodo.fulfilled, (state, action: PayloadAction<Todo[]>) => {
                state.status = "succeeded";
                state.todos = action.payload;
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

export default todoSlice.reducer;
