import { useEffect, useState } from "react";

import { useAppDispatch, useAppSelector } from "../../app/hooks";
import type { Todo } from "./todoApi";
import TodoDetail from "./TodoDetail";
import TodoForm from "./TodoForm";
import { addTodo, loadTodos, toggleTodo } from "./todoSlice";

function TodoCard({ todo, nested = false, onSelect }: { todo: Todo; nested?: boolean; onSelect: (todo: Todo) => void }) {
    const dispatch = useAppDispatch();

    return (
        <li
            className={
                nested
                    ? "rounded-lg border border-gray-200 bg-gray-50 px-5 py-3 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md"
                    : "rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
            }
        >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input
                        type="checkbox"
                        checked={todo.isCompleted}
                        onChange={() => dispatch(toggleTodo({ id: todo.id, isCompleted: !todo.isCompleted }))}
                        className="accent-accent-500 size-4 shrink-0 translate-y-px cursor-pointer"
                    />
                    <span
                        className={
                            todo.isCompleted
                                ? "truncate leading-6 text-gray-400 line-through"
                                : "truncate leading-6 font-semibold text-gray-800"
                        }
                    >
                        {todo.task}
                    </span>
                </label>
                <span
                    className={
                        todo.isOverdue
                            ? "shrink-0 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200 ring-inset"
                            : "bg-navy-200 text-navy-800 ring-navy-300 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset"
                    }
                >
                    {todo.deadline}
                </span>
            </div>
            {todo.details && <p className="mt-1 pl-7 text-sm text-gray-600">{todo.details}</p>}
            <button
                type="button"
                onClick={() => onSelect(todo)}
                className="text-navy-700 hover:text-navy-900 mt-2 pl-7 text-sm font-medium"
            >
                Details
            </button>
            {todo.children.length > 0 && (
                <ul className="mt-2 ml-2 space-y-2 pt-2 pl-4">
                    {todo.children.map((child) => (
                        <TodoCard key={child.id} todo={child} nested onSelect={onSelect} />
                    ))}
                </ul>
            )}
        </li>
    );
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 shadow-sm ring-1 ring-red-100 ring-inset">
            <p className="font-semibold text-red-700">Something went wrong</p>
            <p className="mt-1 text-sm text-red-600">{message}</p>
            <button
                type="button"
                onClick={onRetry}
                className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700"
            >
                Retry
            </button>
        </div>
    );
}

function findTodo(todos: Todo[], id: string): Todo | null {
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

function TodoSkeleton() {
    return (
        <li className="animate-pulse rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm" aria-hidden="true">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <div className="flex items-center gap-3">
                    <div className="size-4 shrink-0 rounded bg-gray-200" />
                    <div className="h-4 w-48 rounded bg-gray-200" />
                </div>
                <div className="h-5 w-24 shrink-0 rounded-full bg-gray-200" />
            </div>
            <div className="mt-2 h-3 w-72 rounded bg-gray-100" />
        </li>
    );
}

export default function TodoList() {
    const dispatch = useAppDispatch();
    const { todos, status, error } = useAppSelector((state) => state.todos);
    const [showSkeletons, setShowSkeletons] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [showCreateForm, setShowCreateForm] = useState(false);

    useEffect(() => {
        dispatch(loadTodos());
    }, [dispatch]);

    // Only show skeletons if the load is still pending after a short delay,
    // so fast responses don't flash a loading state.
    useEffect(() => {
        if (status !== "loading" || todos.length > 0) {
            return;
        }
        const timer = setTimeout(() => setShowSkeletons(true), 300);
        return () => clearTimeout(timer);
    }, [status, todos.length]);

    if (status === "loading" && todos.length === 0 && showSkeletons) {
        return (
            <ul className="space-y-3" aria-busy="true">
                <TodoSkeleton />
                <TodoSkeleton />
                <TodoSkeleton />
            </ul>
        );
    }

    const selected = selectedId ? findTodo(todos, selectedId) : null;

    // A failed initial load has nothing to show; a failed mutation keeps the
    // current view and surfaces the error above it instead.
    if (status === "failed" && todos.length === 0) {
        return <ErrorBanner message={error ?? "Failed to load todos"} onRetry={() => dispatch(loadTodos())} />;
    }

    if (selected) {
        return (
            <div className="space-y-3">
                {status === "failed" && <ErrorBanner message={error ?? "Something went wrong"} onRetry={() => dispatch(loadTodos())} />}
                <TodoDetail todo={selected} onBack={() => setSelectedId(null)} />
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {status === "failed" && <ErrorBanner message={error ?? "Something went wrong"} onRetry={() => dispatch(loadTodos())} />}
            <button
                type="button"
                onClick={() => setShowCreateForm((open) => !open)}
                className="bg-navy-900 hover:bg-navy-800 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors"
            >
                {showCreateForm ? "Cancel" : "Add todo"}
            </button>
            {showCreateForm && (
                <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
                    <TodoForm
                        submitLabel="Add todo"
                        onSubmit={(input) => {
                            dispatch(addTodo({ input }));
                            setShowCreateForm(false);
                        }}
                        onCancel={() => setShowCreateForm(false)}
                    />
                </div>
            )}
            {todos.length === 0 && !showCreateForm ? (
                <p className="text-stone-500">No todos yet.</p>
            ) : (
                <ul className="space-y-3">
                    {todos.map((todo) => (
                        <TodoCard key={todo.id} todo={todo} onSelect={(selectedTodo) => setSelectedId(selectedTodo.id)} />
                    ))}
                </ul>
            )}
        </div>
    );
}
