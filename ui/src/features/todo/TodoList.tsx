import { useEffect, useState } from "react";

import { useAppDispatch, useAppSelector } from "../../app/hooks";
import PencilIcon from "../../components/icons/PencilIcon";
import PlusIcon from "../../components/icons/PlusIcon";
import Spinner from "../../components/icons/Spinner";
import TrashIcon from "../../components/icons/TrashIcon";
import AddSubTodo from "./AddSubTodo";
import AddTodo from "./AddTodo";
import AiPrompt from "./AiPrompt";
import EditTodo from "./EditTodo";
import type { Todo, TodoInput } from "./todoApi";
import { addTodo, clearError, editTodo, loadTodos, removeTodo, toggleTodo } from "./todoSlice";
import useDelayedFlag from "./useDelayedFlag";

function TodoCard({ todo, nested = false }: { todo: Todo; nested?: boolean }) {
    const dispatch = useAppDispatch();
    const [addingSubTodo, setAddingSubTodo] = useState(false);
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const showDeleteSpinner = useDelayedFlag(deleting);
    const [deleteError, setDeleteError] = useState(false);
    const [toggleError, setToggleError] = useState(false);

    return (
        <li
            className={
                nested
                    ? "rounded-lg border border-gray-200 bg-gray-50 px-5 py-3 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md"
                    : "rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
            }
        >
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <label className="flex min-w-0 cursor-pointer items-center gap-3">
                        <input
                            type="checkbox"
                            checked={todo.isCompleted}
                            onChange={async () => {
                                setToggleError(false);
                                const result = await dispatch(toggleTodo({ id: todo.id, isCompleted: !todo.isCompleted }));
                                if (!toggleTodo.fulfilled.match(result)) {
                                    setToggleError(true);
                                    dispatch(clearError());
                                }
                            }}
                            className="accent-accent-500 size-4 shrink-0 translate-y-px cursor-pointer"
                        />
                        <span
                            className={
                                todo.isCompleted
                                    ? "truncate text-base leading-6 text-gray-400 line-through"
                                    : "truncate text-base leading-6 font-semibold text-gray-900"
                            }
                        >
                            {todo.task}
                        </span>
                    </label>
                    {todo.details && <p className="mt-1 pl-7 text-sm break-words whitespace-pre-line text-gray-600">{todo.details}</p>}
                    {toggleError && (
                        <p role="alert" className="mt-1 pl-7 text-sm text-red-600">
                            Couldn&apos;t update. Please try again.
                        </p>
                    )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span
                        className={
                            todo.isOverdue
                                ? "rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200 ring-inset"
                                : "bg-navy-200 text-navy-800 ring-navy-300 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset"
                        }
                    >
                        {todo.deadline}
                    </span>
                    <div className="flex gap-0.5">
                        {!nested && (
                            <button
                                type="button"
                                onClick={() => setAddingSubTodo(true)}
                                aria-label="Add Subtask"
                                title="Add Subtask"
                                className="hover:bg-accent-200/50 hover:text-accent-600 focus:ring-accent-300 rounded-md p-1.5 text-gray-400 transition-all duration-200 focus:ring-2 focus:outline-none"
                            >
                                <PlusIcon />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setEditing(true)}
                            aria-label="Edit"
                            title="Edit"
                            className="hover:bg-navy-200/40 hover:text-navy-700 focus:ring-navy-500 rounded-md p-1.5 text-gray-400 transition-all duration-200 focus:ring-2 focus:outline-none"
                        >
                            <PencilIcon />
                        </button>
                        <button
                            type="button"
                            onClick={async () => {
                                if (!window.confirm(`Delete "${todo.task}"${todo.children.length > 0 ? " and its sub-todos" : ""}?`)) {
                                    return;
                                }
                                setDeleteError(false);
                                setDeleting(true);
                                const result = await dispatch(removeTodo(todo.id));
                                setDeleting(false);
                                if (!removeTodo.fulfilled.match(result)) {
                                    setDeleteError(true);
                                    dispatch(clearError());
                                }
                            }}
                            aria-label="Delete"
                            title="Delete"
                            disabled={deleting}
                            aria-busy={deleting}
                            className="rounded-md p-1.5 text-gray-400 transition-all duration-200 hover:bg-red-50 hover:text-red-700 focus:ring-2 focus:ring-red-500 focus:outline-none disabled:opacity-50"
                        >
                            {showDeleteSpinner ? <Spinner /> : <TrashIcon />}
                        </button>
                    </div>
                    {deleteError && (
                        <p role="alert" className="text-right text-sm text-red-600">
                            Couldn&apos;t delete. Please try again.
                        </p>
                    )}
                </div>
            </div>
            {editing && (
                <EditTodo
                    todo={todo}
                    onSubmit={async (input: TodoInput) => {
                        const result = await dispatch(editTodo({ id: todo.id, input }));
                        if (editTodo.fulfilled.match(result)) {
                            setEditing(false);
                            return true;
                        }
                        dispatch(clearError());
                        return false;
                    }}
                    onCancel={() => setEditing(false)}
                />
            )}
            {addingSubTodo && (
                <AddSubTodo
                    onSubmit={async (input: TodoInput) => {
                        const result = await dispatch(addTodo({ input, parentId: todo.id }));
                        if (addTodo.fulfilled.match(result)) {
                            return true;
                        }
                        dispatch(clearError());
                        return false;
                    }}
                    onCancel={() => setAddingSubTodo(false)}
                />
            )}
            {todo.children.length > 0 && (
                <ul className="mt-2 ml-2 space-y-2 pt-2 pl-4">
                    {todo.children.map((child) => (
                        <TodoCard key={child.id} todo={child} nested />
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

    // Load the overview list once on mount.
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

    // A failed initial load has nothing to show; a failed mutation keeps the
    // current view and surfaces the error above it instead.
    if (status === "failed" && todos.length === 0) {
        return <ErrorBanner message={error ?? "Failed to load todos"} onRetry={() => dispatch(loadTodos())} />;
    }

    return (
        <div className="space-y-3">
            <AddTodo
                onSubmit={async (input) => {
                    const result = await dispatch(addTodo({ input }));
                    if (addTodo.fulfilled.match(result)) {
                        return true;
                    }
                    dispatch(clearError());
                    return false;
                }}
            />
            <AiPrompt />
            {todos.length === 0 ? (
                <div className="flex flex-col items-center gap-2 pt-10 text-center">
                    <span aria-hidden="true" className="text-5xl">
                        🌱
                    </span>
                    <p className="text-stone-500">Nothing in the list yet — add a task above.</p>
                </div>
            ) : (
                <ul className="space-y-3">
                    {todos.map((todo) => (
                        <TodoCard key={todo.id} todo={todo} />
                    ))}
                </ul>
            )}
        </div>
    );
}
