import { useRef, useState, type FormEvent, type ReactNode } from "react";

import Spinner from "../../components/icons/Spinner";
import { todayIso } from "./todayIso";
import type { TodoInput } from "./todoApi";
import useDelayedFlag from "./useDelayedFlag";

const baseClass = "w-full rounded-lg bg-white px-3 text-sm text-gray-800 shadow-sm transition-all duration-200";
const inputClass = `${baseClass} border border-gray-300 py-2 focus:border-transparent focus:outline-none focus:ring-3 focus:ring-navy-500`;
const errorClass = `${baseClass} border border-red-500 py-2 outline outline-1 outline-red-500 -outline-offset-1 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500`;

interface TodoInputFormProps {
    taskLabel: string;
    idPrefix: string;
    formClassName: string;
    initial?: TodoInput;
    submitLabel?: string;
    meta?: ReactNode;
    // Resolves true on success, false on failure; the form stays open on failure.
    onSubmit: (input: TodoInput) => Promise<boolean>;
    onSubmitted?: () => void;
    onCancel?: () => void;
    resetOnSubmit?: boolean;
}

export default function TodoInputForm({
    taskLabel,
    idPrefix,
    formClassName,
    initial,
    submitLabel = "+ Add",
    meta,
    onSubmit,
    onSubmitted,
    onCancel,
    resetOnSubmit,
}: TodoInputFormProps) {
    const [task, setTask] = useState(initial?.task ?? "");
    const [deadline, setDeadline] = useState(initial?.deadline ?? todayIso());
    const [details, setDetails] = useState(initial?.details ?? "");
    const [taskError, setTaskError] = useState(false);
    const [deadlineError, setDeadlineError] = useState(false);
    const [submitError, setSubmitError] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const showSpinner = useDelayedFlag(submitting);
    const taskRef = useRef<HTMLInputElement>(null);
    const deadlineRef = useRef<HTMLInputElement>(null);

    async function submit() {
        if (submitting) {
            return;
        }
        setTaskError(!task.trim());
        setDeadlineError(!deadline);
        if (!task.trim()) {
            taskRef.current?.focus();
            return;
        }
        if (!deadline) {
            deadlineRef.current?.focus();
            return;
        }
        setSubmitError(false);
        setSubmitting(true);
        const saved = await onSubmit({ task: task.trim(), deadline, details: details.trim() || null });
        setSubmitting(false);
        if (!saved) {
            setSubmitError(true);
            return;
        }
        if (resetOnSubmit) {
            setTask("");
            setDetails("");
            setDeadline(todayIso());
            taskRef.current?.focus();
        }
        onSubmitted?.();
    }

    function handleSubmit(event: FormEvent) {
        event.preventDefault();
        void submit();
    }

    return (
        <form
            onSubmit={handleSubmit}
            onKeyDown={(event) => {
                if (event.key === "Escape" && onCancel) {
                    onCancel();
                }
            }}
            className={formClassName}
        >
            <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-48 flex-1">
                    <label htmlFor={`${idPrefix}-task`} className="mb-1 block text-sm font-medium text-gray-700">
                        {taskLabel}
                    </label>
                    <input
                        ref={taskRef}
                        id={`${idPrefix}-task`}
                        value={task}
                        onChange={(event) => {
                            setTask(event.target.value);
                            setTaskError(false);
                        }}
                        placeholder="What needs to be done?"
                        maxLength={500}
                        autoFocus
                        aria-invalid={taskError}
                        aria-label={taskError ? `${taskLabel}, required` : undefined}
                        className={taskError ? errorClass : inputClass}
                    />
                </div>
                <div className="w-40">
                    <label htmlFor={`${idPrefix}-deadline`} className="mb-1 block text-sm font-medium text-gray-700">
                        Due date
                    </label>
                    <input
                        ref={deadlineRef}
                        id={`${idPrefix}-deadline`}
                        type="date"
                        value={deadline}
                        onChange={(event) => {
                            setDeadline(event.target.value);
                            setDeadlineError(false);
                        }}
                        aria-invalid={deadlineError}
                        aria-label={deadlineError ? "Due date, required" : undefined}
                        className={deadlineError ? errorClass : inputClass}
                    />
                </div>
            </div>
            <div className="mt-3">
                <label htmlFor={`${idPrefix}-details`} className="mb-1 block text-sm font-medium text-gray-700">
                    Details
                </label>
                <textarea
                    id={`${idPrefix}-details`}
                    value={details}
                    onChange={(event) => setDetails(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                            event.preventDefault();
                            void submit();
                        }
                    }}
                    placeholder="Optional"
                    rows={2}
                    maxLength={2000}
                    className={inputClass}
                />
            </div>
            {meta && <div className="mt-3">{meta}</div>}
            {submitError && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                    Unable to save. Please check your entries and try again.
                </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={submitting}
                        className="focus:ring-navy-500 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition-all duration-200 hover:border-gray-400 hover:text-gray-900 focus:ring-2 focus:outline-none disabled:opacity-50"
                    >
                        Cancel
                    </button>
                )}
                <button
                    type="submit"
                    disabled={submitting}
                    aria-busy={submitting}
                    className="bg-accent-500 hover:bg-accent-400 focus:ring-accent-300 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-all duration-200 focus:ring-3 focus:outline-none disabled:opacity-70"
                >
                    {showSpinner && <Spinner />}
                    {submitLabel}
                </button>
            </div>
        </form>
    );
}
