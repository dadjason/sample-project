import { useState } from "react";

import { useAppDispatch } from "../../app/hooks";
import type { Todo } from "./todoApi";
import TodoForm from "./TodoForm";
import { addTodo, editTodo, removeTodo, toggleTodo } from "./todoSlice";

interface TodoDetailProps {
    todo: Todo;
    onBack: () => void;
}

export default function TodoDetail({ todo, onBack }: TodoDetailProps) {
    const dispatch = useAppDispatch();
    const [mode, setMode] = useState<"view" | "edit" | "addChild">("view");

    return (
        <div className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
            <button type="button" onClick={onBack} className="text-navy-700 hover:text-navy-900 mb-3 text-sm font-medium">
                ← Back to list
            </button>

            {mode === "view" && (
                <>
                    <div className="flex items-start gap-3">
                        <input
                            type="checkbox"
                            checked={todo.isCompleted}
                            onChange={() => dispatch(toggleTodo({ id: todo.id, isCompleted: !todo.isCompleted }))}
                            className="accent-accent-500 mt-1 size-4 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                            <h2 className={todo.isCompleted ? "font-semibold text-gray-400 line-through" : "font-semibold text-gray-800"}>
                                {todo.task}
                            </h2>
                            {todo.details && <p className="mt-1 text-sm text-gray-600">{todo.details}</p>}
                        </div>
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

                    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div>
                            <dt className="font-medium text-gray-500">Created</dt>
                            <dd className="text-gray-800">{new Date(todo.createdAt).toLocaleString()}</dd>
                        </div>
                        <div>
                            <dt className="font-medium text-gray-500">Completed</dt>
                            <dd className="text-gray-800">{todo.completedAt ? new Date(todo.completedAt).toLocaleString() : "—"}</dd>
                        </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => setMode("edit")}
                            className="bg-navy-900 hover:bg-navy-800 rounded-lg px-3 py-1.5 text-sm font-medium text-white transition-colors"
                        >
                            Edit
                        </button>
                        {todo.parentId === null && (
                            <button
                                type="button"
                                onClick={() => setMode("addChild")}
                                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                            >
                                Add sub-todo
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                if (window.confirm(`Delete "${todo.task}"${todo.children.length > 0 ? " and its sub-todos" : ""}?`)) {
                                    dispatch(removeTodo(todo.id));
                                    onBack();
                                }
                            }}
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-100"
                        >
                            Delete
                        </button>
                    </div>
                </>
            )}

            {mode === "edit" && (
                <TodoForm
                    initial={{ task: todo.task, deadline: todo.deadline, details: todo.details }}
                    submitLabel="Save changes"
                    onSubmit={(input) => {
                        dispatch(editTodo({ id: todo.id, input }));
                        setMode("view");
                    }}
                    onCancel={() => setMode("view")}
                />
            )}

            {mode === "addChild" && (
                <TodoForm
                    submitLabel="Add sub-todo"
                    onSubmit={(input) => {
                        dispatch(addTodo({ input, parentId: todo.id }));
                        setMode("view");
                    }}
                    onCancel={() => setMode("view")}
                />
            )}
        </div>
    );
}
