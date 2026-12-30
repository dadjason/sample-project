import type { TodoInput } from "./todoApi";
import TodoInputForm from "./TodoInputForm";

export default function AddTask({ onSubmit }: { onSubmit: (input: TodoInput) => Promise<boolean> }) {
    return (
        <TodoInputForm
            taskLabel="Task"
            idPrefix="quick-add"
            formClassName="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm"
            onSubmit={onSubmit}
            resetOnSubmit
        />
    );
}
