import type { TodoInput } from "./todoApi";
import TodoInputForm from "./TodoInputForm";

export default function AddSubTodo({ onSubmit, onCancel }: { onSubmit: (input: TodoInput) => Promise<boolean>; onCancel: () => void }) {
    return (
        <TodoInputForm
            taskLabel="Subtask"
            idPrefix="add-sub-todo"
            formClassName="mt-2 ml-6 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 shadow-sm"
            onSubmit={onSubmit}
            onCancel={onCancel}
            resetOnSubmit
        />
    );
}
