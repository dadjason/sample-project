import { useState, type FormEvent } from "react";

import type { TodoInput } from "./todoApi";

interface TodoFormProps {
    initial?: TodoInput;
    submitLabel: string;
    onSubmit: (input: TodoInput) => void;
    onCancel: () => void;
}

const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm outline-none focus:border-navy-500 focus:ring-2 focus:ring-navy-200";

export default function TodoForm({ initial, submitLabel, onSubmit, onCancel }: TodoFormProps) {
    const [task, setTask] = useState(initial?.task ?? "");
    const [deadline, setDeadline] = useState(initial?.deadline ?? "");
    const [details, setDetails] = useState(initial?.details ?? "");

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!task.trim() || !deadline) {
            return;
        }
        onSubmit({ task: task.trim(), deadline, details: details.trim() || null });
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <div>
                <label htmlFor="todo-task" className="mb-1 block text-sm font-medium text-gray-700">
                    Task
                </label>
                <input
                    id="todo-task"
                    value={task}
                    onChange={(event) => setTask(event.target.value)}
                    required
                    maxLength={500}
                    className={inputClass}
                />
            </div>
            <div>
                <label htmlFor="todo-deadline" className="mb-1 block text-sm font-medium text-gray-700">
                    Deadline
                </label>
                <input
                    id="todo-deadline"
                    type="date"
                    value={deadline}
                    onChange={(event) => setDeadline(event.target.value)}
                    required
                    className={inputClass}
                />
            </div>
            <div>
                <label htmlFor="todo-details" className="mb-1 block text-sm font-medium text-gray-700">
                    Details
                </label>
                <textarea
                    id="todo-details"
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    maxLength={2000}
                    rows={3}
                    className={inputClass}
                />
            </div>
            <div className="flex gap-2">
                <button
                    type="submit"
                    className="bg-navy-900 hover:bg-navy-800 rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors"
                >
                    {submitLabel}
                </button>
                <button
                    type="button"
                    onClick={onCancel}
                    className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                >
                    Cancel
                </button>
            </div>
        </form>
    );
}
