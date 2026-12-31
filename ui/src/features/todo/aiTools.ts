import type { AppDispatch, RootState } from "../../app/store";
import { todayIso } from "./todayIso";
import type { Todo, TodoInput } from "./todoApi";
import { addTodo, editTodo, loadTodos, removeTodo, toggleTodo } from "./todoSlice";

// Tools are exposed to the model in the OpenAI-style function format the
// chat template renders into its <tools> block. The model refers to todos
// by their task text (it cannot know the server-assigned ids), so the
// executor resolves ids from the current store state.
export const aiTools = [
    {
        type: "function",
        function: {
            name: "get_current_date",
            description:
                "Get today's date. Call this before computing a relative due date such as 'tomorrow' or 'next Friday' — never guess the current date.",
            parameters: { type: "object", properties: {}, required: [] },
        },
    },
    {
        type: "function",
        function: {
            name: "calculate_date",
            description:
                "Add or subtract days, weeks, or months from a date and get the resulting date in YYYY-MM-DD format. Use this for any relative due date such as 'tomorrow', 'in 3 days', 'next Friday', or 'two weeks from now' — do not do date arithmetic yourself. First call get_current_date if you do not know the starting date.",
            parameters: {
                type: "object",
                properties: {
                    date: { type: "string", description: "Starting date in YYYY-MM-DD format." },
                    amount: { type: "number", description: "How many units to add (positive) or subtract (negative)." },
                    unit: {
                        type: "string",
                        enum: ["days", "weeks", "months"],
                        description: "The unit to add or subtract.",
                    },
                },
                required: ["date", "amount", "unit"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "list_todos",
            description:
                "List all todos, including their sub-todos, deadlines, details, and completion state. Call this when the user asks to see their todos, or when a tool returned an Error so you can see the current list and retry. Do not call it just to confirm a successful add, edit, or delete.",
            parameters: { type: "object", properties: {}, required: [] },
        },
    },
    {
        type: "function",
        function: {
            name: "add_todo",
            description: "Add a new top-level todo.",
            parameters: {
                type: "object",
                properties: {
                    task: { type: "string", description: "The task text." },
                    deadline: { type: "string", description: "Due date in YYYY-MM-DD format." },
                    details: { type: "string", description: "Optional extra details." },
                },
                required: ["task", "deadline"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "add_sub_todo",
            description: "Add a sub-todo under an existing top-level todo, identified by its task text.",
            parameters: {
                type: "object",
                properties: {
                    parent_task: { type: "string", description: "Task text of the parent todo." },
                    task: { type: "string", description: "The sub-todo's task text." },
                    deadline: { type: "string", description: "Due date in YYYY-MM-DD format." },
                    details: { type: "string", description: "Optional extra details." },
                },
                required: ["parent_task", "task", "deadline"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "edit_todo",
            description: "Edit a todo's task text, deadline, or details. Identify it by its current task text.",
            parameters: {
                type: "object",
                properties: {
                    task: { type: "string", description: "Current task text of the todo to edit." },
                    new_task: { type: "string", description: "New task text." },
                    deadline: { type: "string", description: "New due date in YYYY-MM-DD format." },
                    details: { type: "string", description: "New details." },
                },
                required: ["task"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "set_completed",
            description: "Mark a todo complete or incomplete. Identify it by its task text.",
            parameters: {
                type: "object",
                properties: {
                    task: { type: "string", description: "Task text of the todo." },
                    is_completed: { type: "boolean", description: "True to complete, false to uncomplete." },
                },
                required: ["task", "is_completed"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "delete_todo",
            description: "Delete a todo (and its sub-todos). Identify it by its task text.",
            parameters: {
                type: "object",
                properties: {
                    task: { type: "string", description: "Task text of the todo to delete." },
                },
                required: ["task"],
            },
        },
    },
];

type ToolArguments = Record<string, unknown>;

function flatten(todos: Todo[]): Todo[] {
    return todos.flatMap((todo) => [todo, ...flatten(todo.children)]);
}

function findByTask(todos: Todo[], task: unknown): Todo | undefined {
    if (typeof task !== "string") {
        return undefined;
    }
    const needle = task.trim().toLowerCase();
    return flatten(todos).find((todo) => todo.task.trim().toLowerCase() === needle);
}

// The API deserializes deadline as a strict DateOnly (yyyy-MM-dd), so a
// datetime or locale format from the model would crash the request
// before validation runs. Reject anything that is not a real date in
// that exact format here, so the model gets a tool error and can retry.
function isValidDeadline(value: unknown): value is string {
    return typeof value === "string" && shiftDate(value, 0, "days") !== null;
}

function toInput(args: ToolArguments, taskKey = "task"): TodoInput | null {
    if (typeof args[taskKey] !== "string" || !isValidDeadline(args.deadline)) {
        return null;
    }
    return {
        task: args[taskKey],
        deadline: args.deadline,
        details: typeof args.details === "string" ? args.details : null,
    };
}

// Adds `amount` units (days, weeks, or months) to a YYYY-MM-DD date and
// returns the result in the same format, or null when the input is not a
// real date. Months clamp to the last day of the target month (e.g.
// Jan 31 + 1 month is Feb 28/29, not Mar 3).
function shiftDate(date: string, amount: number, unit: "days" | "weeks" | "months"): string | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!match || !Number.isInteger(amount)) {
        return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const parsed = new Date(year, month, day);
    if (parsed.getFullYear() !== year || parsed.getMonth() !== month || parsed.getDate() !== day) {
        return null;
    }
    if (unit === "months") {
        const target = new Date(year, month + amount, 1);
        const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
        target.setDate(Math.min(day, lastDay));
        return toIsoDate(target);
    }
    parsed.setDate(parsed.getDate() + (unit === "weeks" ? amount * 7 : amount));
    return toIsoDate(parsed);
}

function toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function summarize(todo: Todo, all: Todo[]): Record<string, unknown> {
    return {
        task: todo.task,
        deadline: todo.deadline,
        is_completed: todo.isCompleted,
        details: todo.details,
        parent_task: todo.parentId ? (all.find((candidate) => candidate.id === todo.parentId)?.task ?? null) : null,
    };
}

// A mutation thunk resolves even when the server 404s on a stale id
// (resyncOnNotFound swallows it and refetches), so a fulfilled result
// alone does not prove the change landed. Verify against the refreshed
// state instead: the todo the server created must be present by id.
// Matching by task text would pass against a pre-existing duplicate
// even when this add never landed.
function verifyAdded(getState: () => RootState, created: Todo | null): boolean {
    if (!created) {
        return false;
    }
    const found = flatten(getState().todos.todos).find((todo) => todo.id === created.id);
    return Boolean(found && found.task === created.task && found.deadline === created.deadline && found.details === created.details);
}

function verifyEdited(getState: () => RootState, input: TodoInput, id: string): boolean {
    const found = flatten(getState().todos.todos).find((todo) => todo.id === id);
    return Boolean(found && found.task === input.task && found.deadline === input.deadline && found.details === input.details);
}

function verifyCompleted(getState: () => RootState, id: string, isCompleted: boolean): boolean {
    const found = flatten(getState().todos.todos).find((todo) => todo.id === id);
    return Boolean(found && found.isCompleted === isCompleted);
}

function verifyDeleted(getState: () => RootState, id: string): boolean {
    return !flatten(getState().todos.todos).some((todo) => todo.id === id);
}

// Runs one tool call through the same Redux thunks the UI uses, so the
// model gets the same validation and refetch behavior. Returns a string
// the model can read as the tool result.
export async function executeAiTool(dispatch: AppDispatch, getState: () => RootState, name: string, args: ToolArguments): Promise<string> {
    const todos = getState().todos.todos;
    switch (name) {
        case "get_current_date":
            return JSON.stringify({ today: todayIso() });
        case "calculate_date": {
            const { date, amount, unit } = args;
            if (typeof date !== "string" || typeof amount !== "number" || (unit !== "days" && unit !== "weeks" && unit !== "months")) {
                return "Error: calculate_date requires a date (YYYY-MM-DD), a numeric amount, and a unit of days, weeks, or months.";
            }
            const result = shiftDate(date, amount, unit);
            return result === null ? `Error: "${date}" is not a valid date.` : JSON.stringify({ date: result, from: date, amount, unit });
        }
        case "list_todos": {
            await dispatch(loadTodos());
            const fresh = getState().todos.todos;
            const flat = flatten(fresh);
            return JSON.stringify(flat.map((todo) => summarize(todo, flat)));
        }
        case "add_todo": {
            const input = toInput(args);
            if (!input) {
                return "Error: add_todo requires task and deadline.";
            }
            const result = await dispatch(addTodo({ input }));
            const created = addTodo.fulfilled.match(result) ? result.payload.created : null;
            return result.meta.requestStatus === "rejected" || !verifyAdded(getState, created)
                ? "Error: could not add the todo. Call list_todos to see the current list, then try again."
                : `Added "${input.task}" due ${input.deadline}.`;
        }
        case "add_sub_todo": {
            const parent = findByTask(todos, args.parent_task);
            if (!parent) {
                return `Error: no todo found with task "${String(args.parent_task)}".`;
            }
            if (parent.parentId) {
                return "Error: sub-todos can only be added to top-level todos.";
            }
            const input = toInput(args);
            if (!input) {
                return "Error: add_sub_todo requires task and deadline.";
            }
            const result = await dispatch(addTodo({ input, parentId: parent.id }));
            const created = addTodo.fulfilled.match(result) ? result.payload.created : null;
            return result.meta.requestStatus === "rejected" || !verifyAdded(getState, created)
                ? "Error: could not add the sub-todo. Call list_todos to see the current list, then try again."
                : `Added sub-todo "${input.task}" under "${parent.task}" due ${input.deadline}.`;
        }
        case "edit_todo": {
            const todo = findByTask(todos, args.task);
            if (!todo) {
                return `Error: no todo found with task "${String(args.task)}".`;
            }
            if (args.deadline !== undefined && !isValidDeadline(args.deadline)) {
                return "Error: deadline must be a real date in YYYY-MM-DD format.";
            }
            const input: TodoInput = {
                task: typeof args.new_task === "string" ? args.new_task : todo.task,
                deadline: typeof args.deadline === "string" ? args.deadline : todo.deadline,
                details: typeof args.details === "string" ? args.details : todo.details,
            };
            const result = await dispatch(editTodo({ id: todo.id, input }));
            return result.meta.requestStatus === "rejected" || !verifyEdited(getState, input, todo.id)
                ? "Error: could not edit the todo. Call list_todos to see the current list, then try again."
                : `Updated "${input.task}" due ${input.deadline}.`;
        }
        case "set_completed": {
            const todo = findByTask(todos, args.task);
            if (!todo) {
                return `Error: no todo found with task "${String(args.task)}".`;
            }
            if (typeof args.is_completed !== "boolean") {
                return "Error: set_completed requires is_completed.";
            }
            const result = await dispatch(toggleTodo({ id: todo.id, isCompleted: args.is_completed }));
            return result.meta.requestStatus === "rejected" || !verifyCompleted(getState, todo.id, args.is_completed)
                ? "Error: could not update the todo. Call list_todos to see the current list, then try again."
                : `${args.is_completed ? "Completed" : "Uncompleted"} "${todo.task}".`;
        }
        case "delete_todo": {
            const todo = findByTask(todos, args.task);
            if (!todo) {
                return `Error: no todo found with task "${String(args.task)}".`;
            }
            const result = await dispatch(removeTodo(todo.id));
            return result.meta.requestStatus === "rejected" || !verifyDeleted(getState, todo.id)
                ? "Error: could not delete the todo. Call list_todos to see the current list, then try again."
                : `Deleted "${todo.task}".`;
        }
        default:
            return `Error: unknown tool "${name}".`;
    }
}
