import type { Todo, TodoInput } from "./todoApi";
import TodoInputForm from "./TodoInputForm";

export default function EditTodo({
    todo,
    onSubmit,
    onCancel,
}: {
    todo: Todo;
    onSubmit: (input: TodoInput) => Promise<boolean>;
    onCancel: () => void;
}) {
    return (
        <TodoInputForm
            taskLabel="Task"
            idPrefix="edit-todo"
            formClassName="mt-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 shadow-sm"
            initial={{ task: todo.task, deadline: todo.deadline, details: todo.details }}
            submitLabel="Save changes"
            meta={
                <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <dt className="font-medium text-gray-500">Created</dt>
                        <dd className="text-gray-800">{new Date(todo.createdAt).toLocaleString()}</dd>
                    </div>
                    <div>
                        <dt className="font-medium text-gray-500">Completed</dt>
                        <dd className="text-gray-800">{todo.completedAt ? new Date(todo.completedAt).toLocaleString() : "—"}</dd>
                    </div>
                </dl>
            }
            onSubmit={onSubmit}
            onCancel={onCancel}
        />
    );
}
