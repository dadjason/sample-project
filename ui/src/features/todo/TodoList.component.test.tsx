import { configureStore } from "@reduxjs/toolkit";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Todo } from "./todoApi";
import TodoList from "./TodoList";
import todoReducer, { loadTodos } from "./todoSlice";

vi.mock("./todoApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./todoApi")>()),
    fetchTodos: vi.fn(),
    setTodoCompleted: vi.fn(),
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
}));

vi.mock("./aiModel", () => ({
    DEFAULT_DEVICE: "webgpu",
    isAiModelDownloaded: vi.fn(async () => true),
    downloadAiModel: vi.fn(),
    deleteAiModel: vi.fn(),
}));

vi.mock("./aiChat", () => ({
    runAiChat: vi.fn(),
}));

import { runAiChat } from "./aiChat";
import { deleteAiModel, downloadAiModel, isAiModelDownloaded } from "./aiModel";
import { createTodo, deleteTodo, fetchTodos, NotFoundError, setTodoCompleted, updateTodo } from "./todoApi";

function makeTodo(id: string, task: string, children: Todo[] = [], isOverdue = false, overrides: Partial<Todo> = {}): Todo {
    return {
        id,
        task,
        deadline: "2026-12-31",
        isCompleted: false,
        details: null,
        parentId: children.length > 0 ? null : "parent-1",
        isOverdue,
        createdAt: "2026-12-30T09:00:00Z",
        completedAt: null,
        children,
        ...overrides,
    };
}

function renderWithStore() {
    const store = configureStore({ reducer: { todos: todoReducer } });
    return render(
        <Provider store={store}>
            <TodoList />
        </Provider>,
    );
}

// Renders and returns the store, so tests can dispatch rejected actions
// with no error message — the only way to reach the `error ?? ...`
// fallbacks, since real API failures always carry a message.
const noMessageError = { message: undefined } as unknown as Parameters<typeof loadTodos.rejected>[0];

function renderWithStoreAndDispatch() {
    const store = configureStore({ reducer: { todos: todoReducer } });
    render(
        <Provider store={store}>
            <TodoList />
        </Provider>,
    );
    return store;
}

describe("TodoList", () => {
    afterEach(cleanup);

    beforeEach(() => {
        vi.mocked(fetchTodos).mockReset();
        vi.mocked(setTodoCompleted).mockReset();
        vi.mocked(createTodo).mockReset();
        vi.mocked(updateTodo).mockReset();
        vi.mocked(deleteTodo).mockReset();
        vi.mocked(isAiModelDownloaded).mockReset();
        vi.mocked(isAiModelDownloaded).mockResolvedValue(true);
        vi.mocked(downloadAiModel).mockReset();
        vi.mocked(deleteAiModel).mockReset();
        vi.mocked(runAiChat).mockReset();
        vi.mocked(runAiChat).mockImplementation(async (_generator, history) => history);
        vi.mocked(downloadAiModel).mockResolvedValue({} as never);
    });

    it("edits a todo from its card", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Old task")]);
        vi.mocked(updateTodo).mockResolvedValue(undefined);

        // Act
        renderWithStore();
        await screen.findByText("Old task");
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        // Index 1: index 0 is the AddTodo bar's Task field.
        await userEvent.clear(screen.getAllByLabelText("Task")[1]);
        await userEvent.type(screen.getAllByLabelText("Task")[1], "New task");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        // Assert
        expect(updateTodo).toHaveBeenCalledWith("1", expect.objectContaining({ task: "New task", deadline: "2026-12-31" }));
    });

    it("keeps the edit form open with an inline error when the save fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Old task")]);
        vi.mocked(updateTodo).mockRejectedValue(new Error("Failed to update todo (400)"));

        // Act
        renderWithStore();
        await screen.findByText("Old task");
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        // Index 1: index 0 is the AddTodo bar's Task field.
        await userEvent.clear(screen.getAllByLabelText("Task")[1]);
        await userEvent.type(screen.getAllByLabelText("Task")[1], "New task");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        // Assert
        expect(screen.getByRole("alert")).toHaveTextContent("Unable to save");
        expect(screen.getAllByLabelText("Task")[1]).toHaveValue("New task");
        expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    });

    it("closes the edit form and resyncs when the id is stale (404)", async () => {
        vi.mocked(fetchTodos)
            .mockResolvedValueOnce([makeTodo("stale-1", "Old task")])
            .mockResolvedValue([makeTodo("fresh-1", "Fresh task")]);
        vi.mocked(updateTodo).mockRejectedValue(new NotFoundError("update todo"));

        // Act
        renderWithStore();
        await screen.findByText("Old task");
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        // Index 1: index 0 is the AddTodo bar's Task field.
        await userEvent.clear(screen.getAllByLabelText("Task")[1]);
        await userEvent.type(screen.getAllByLabelText("Task")[1], "New task");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        // Assert
        expect(await screen.findByText("Fresh task")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("shows created and completed timestamps in the edit form", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([
            makeTodo("1", "Timed task", [], false, { createdAt: "2026-12-30T09:00:00Z", completedAt: "2026-12-29T10:00:00Z" }),
        ]);

        // Act
        renderWithStore();
        await screen.findByText("Timed task");
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));

        // Assert
        expect(screen.getByText("Created")).toBeInTheDocument();
        expect(screen.getByText("Completed")).toBeInTheDocument();
        expect(screen.getByText(new Date("2026-12-30T09:00:00Z").toLocaleString())).toBeInTheDocument();
        expect(screen.getByText(new Date("2026-12-29T10:00:00Z").toLocaleString())).toBeInTheDocument();
    });

    it("edits a sub-todo from its card", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent", [makeTodo("child-1", "Child task")])]);
        vi.mocked(updateTodo).mockResolvedValue(undefined);

        // Act
        renderWithStore();
        await screen.findByText("Child task");
        await userEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
        // Index 1: index 0 is the AddTodo bar's Task field.
        await userEvent.clear(screen.getAllByLabelText("Task")[1]);
        await userEvent.type(screen.getAllByLabelText("Task")[1], "Renamed child");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        // Assert
        expect(updateTodo).toHaveBeenCalledWith("child-1", expect.objectContaining({ task: "Renamed child" }));
    });

    it("deletes a todo after confirmation", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Doomed task")]);
        vi.mocked(deleteTodo).mockResolvedValue(undefined);
        vi.spyOn(window, "confirm").mockReturnValue(true);

        // Act
        renderWithStore();
        await screen.findByText("Doomed task");
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        expect(deleteTodo).toHaveBeenCalledWith("1");
    });

    it("shows a spinner and disables the delete button while deleting", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Doomed task")]);
        let resolveDelete: (value: void) => void = () => {};
        vi.mocked(deleteTodo).mockReturnValue(new Promise<void>((resolve) => (resolveDelete = resolve)));
        vi.spyOn(window, "confirm").mockReturnValue(true);

        // Act
        renderWithStore();
        await screen.findByText("Doomed task");
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        const button = screen.getByRole("button", { name: "Delete" });
        expect(button).toBeDisabled();
        expect(button.querySelector("svg.animate-spin")).toBeNull();

        // Assert
        await waitFor(() => expect(button.querySelector("svg.animate-spin")).not.toBeNull());

        // Act
        resolveDelete(undefined);

        // Assert
        await waitFor(() => expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled());
    });

    it("does not delete a todo when confirmation is cancelled", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Kept task")]);
        vi.spyOn(window, "confirm").mockReturnValue(false);

        // Act
        renderWithStore();
        await screen.findByText("Kept task");
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        expect(deleteTodo).not.toHaveBeenCalled();
    });

    it("highlights overdue todos in the red badge style", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Overdue task", [], true), makeTodo("parent-2", "On-time task")]);
        renderWithStore();

        // Act
        await screen.findByText("Overdue task");
        const badges = screen.getAllByText("2026-12-31", { selector: "span" });
        const overdueBadge = badges.find((badge) => badge.className.includes("bg-red-50"));
        const onTimeBadge = badges.find((badge) => badge.className.includes("bg-navy-200"));

        // Assert
        expect(overdueBadge).toBeDefined();
        expect(onTimeBadge).toBeDefined();
        expect(overdueBadge).toHaveClass("text-red-700");
        expect(onTimeBadge).toHaveClass("text-navy-800");
    });

    it("shows skeletons while a slow initial load is pending", async () => {
        vi.useFakeTimers();
        vi.mocked(fetchTodos).mockReturnValue(new Promise<Todo[]>(() => {}));

        try {
            renderWithStore();

            // Act
            await act(async () => {
                await vi.advanceTimersByTimeAsync(300);
            });

            // Assert
            expect(screen.getByRole("list", { busy: true })).toBeInTheDocument();
            expect(document.querySelectorAll("li.animate-pulse")).toHaveLength(3);
        } finally {
            vi.useRealTimers();
        }
    });

    it("shows the empty state when there are no todos", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");

        // Assert
        expect(screen.getByRole("button", { name: "+ Add" })).toBeInTheDocument();
        expect(screen.getByLabelText("Task")).toBeInTheDocument();
    });

    it("shows the AI prompt card below the add-todo bar", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));

        // Assert
        const prompt = await screen.findByLabelText("Ask AI");
        const addButton = screen.getByRole("button", { name: "+ Add" });
        expect(prompt.compareDocumentPosition(addButton) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
        expect(screen.getByRole("button", { name: /Submit/ })).toBeInTheDocument();
    });

    it("shows a Load model button when the model is already downloaded", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");

        // Assert
        expect(await screen.findByRole("button", { name: "Load model" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Download model" })).not.toBeInTheDocument();
        expect(screen.queryByLabelText("Ask AI")).not.toBeInTheDocument();
        expect(downloadAiModel).not.toHaveBeenCalled();
    });

    it("shows the AI form after loading the downloaded model", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(downloadAiModel).mockResolvedValue({} as never);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));

        // Assert
        expect(downloadAiModel).toHaveBeenCalledTimes(1);
        expect(downloadAiModel).toHaveBeenCalledWith(expect.any(Function), "webgpu");
        expect(await screen.findByLabelText("Ask AI")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Submit/ })).toBeInTheDocument();
    });

    it("loads the model on the CPU when the CPU option is selected", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(downloadAiModel).mockResolvedValue({} as never);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.selectOptions(await screen.findByLabelText("Device"), "wasm");
        await userEvent.click(screen.getByRole("button", { name: "Load model" }));

        // Assert
        expect(downloadAiModel).toHaveBeenCalledWith(expect.any(Function), "wasm");
        expect(await screen.findByLabelText("Ask AI")).toBeInTheDocument();
    });

    it("shows an error and keeps the Load model button when loading fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(downloadAiModel).mockRejectedValue(new Error("webgpu"));

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the model. Try the other device or try again.");
        expect(screen.getByRole("button", { name: "Load model" })).toBeEnabled();
        expect(screen.queryByLabelText("Ask AI")).not.toBeInTheDocument();
    });

    it("deletes the model and shows the download prompt when confirmed", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(deleteAiModel).mockResolvedValue(undefined);
        const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.click(await screen.findByRole("button", { name: "Delete model" }));

        // Assert
        expect(deleteAiModel).toHaveBeenCalledTimes(1);
        expect(await screen.findByRole("button", { name: "Download model" })).toBeInTheDocument();
        expect(screen.queryByLabelText("Ask AI")).not.toBeInTheDocument();
        // The device choice only appears at the load stage.
        expect(screen.queryByLabelText("Device")).not.toBeInTheDocument();
        confirmSpy.mockRestore();
    });

    it("deletes the model from the load stage when confirmed", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(deleteAiModel).mockResolvedValue(undefined);
        const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Delete model" }));

        // Assert
        expect(deleteAiModel).toHaveBeenCalledTimes(1);
        expect(await screen.findByRole("button", { name: "Download model" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Load model" })).not.toBeInTheDocument();
        confirmSpy.mockRestore();
    });

    it("keeps the load stage when deleting the model is cancelled", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Delete model" }));

        // Assert
        expect(deleteAiModel).not.toHaveBeenCalled();
        expect(screen.getByRole("button", { name: "Load model" })).toBeInTheDocument();
        confirmSpy.mockRestore();
    });

    it("keeps the AI form when deleting the model is cancelled", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.click(await screen.findByRole("button", { name: "Delete model" }));

        // Assert
        expect(deleteAiModel).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Ask AI")).toBeInTheDocument();
        confirmSpy.mockRestore();
    });

    it("shows an error and keeps the AI form when deleting the model fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(deleteAiModel).mockRejectedValue(new Error("cache"));
        const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.click(await screen.findByRole("button", { name: "Delete model" }));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't delete the model. Please try again.");
        expect(screen.getByLabelText("Ask AI")).toBeInTheDocument();
        confirmSpy.mockRestore();
    });

    it("shows a download prompt instead of the AI form until the model is downloaded", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(isAiModelDownloaded).mockResolvedValue(false);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");

        // Assert
        expect(
            screen.getByText("To use AI, first download the model. Once downloaded, all chats will run privately in your browser."),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Download model" })).toBeInTheDocument();
        expect(screen.queryByLabelText("Ask AI")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Submit/ })).not.toBeInTheDocument();
    });

    it("shows the AI form after downloading the model", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(isAiModelDownloaded).mockResolvedValue(false);
        vi.mocked(downloadAiModel).mockResolvedValue({} as never);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(screen.getByRole("button", { name: "Download model" }));

        // Assert
        expect(downloadAiModel).toHaveBeenCalledTimes(1);
        expect(downloadAiModel).toHaveBeenCalledWith(expect.any(Function), "webgpu");
        expect(await screen.findByLabelText("Ask AI")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Submit/ })).toBeInTheDocument();
    });

    it("shows a progress bar while downloading and the form when complete", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(isAiModelDownloaded).mockResolvedValue(false);
        let reportProgress: (progress: number) => void = () => {};
        let finishDownload: () => void = () => {};
        vi.mocked(downloadAiModel).mockImplementation(
            (onProgress) =>
                new Promise<never>((resolve) => {
                    reportProgress = onProgress;
                    finishDownload = () => resolve({} as never);
                }),
        );

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(screen.getByRole("button", { name: "Download model" }));

        // Assert
        const progressbar = await screen.findByRole("progressbar", { name: "Downloading model" });
        expect(screen.queryByRole("button", { name: "Download model" })).not.toBeInTheDocument();
        expect(screen.queryByLabelText("Ask AI")).not.toBeInTheDocument();

        // Act
        reportProgress(42);

        // Assert
        expect(await screen.findByText("Downloading… 42%")).toBeInTheDocument();
        expect(progressbar).toHaveAttribute("aria-valuenow", "42");

        // Act
        reportProgress(100);

        // Assert
        expect(await screen.findByText("Finishing things up…")).toBeInTheDocument();
        expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

        // Act
        finishDownload();

        // Assert
        expect(await screen.findByLabelText("Ask AI")).toBeInTheDocument();
        expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    });

    it("shows an error and keeps the download button when the download fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(isAiModelDownloaded).mockResolvedValue(false);
        vi.mocked(downloadAiModel).mockRejectedValue(new Error("network"));

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(screen.getByRole("button", { name: "Download model" }));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Download failed. Please try again.");
        expect(screen.getByRole("button", { name: "Download model" })).toBeEnabled();
        expect(screen.queryByLabelText("Ask AI")).not.toBeInTheDocument();
    });

    it("submits the AI prompt with Enter and inserts a newline with Shift+Enter", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        const submitSpy = vi.spyOn(HTMLFormElement.prototype, "requestSubmit");

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.type(await screen.findByLabelText("Ask AI"), "Plan a trip{Shift>}{Enter}{/Shift}with details");

        // Assert
        expect(submitSpy).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Ask AI")).toHaveValue("Plan a trip\nwith details");

        // Act
        await userEvent.type(screen.getByLabelText("Ask AI"), "{Enter}");

        // Assert
        expect(submitSpy).toHaveBeenCalledTimes(1);

        // Act
        await userEvent.type(screen.getByLabelText("Ask AI"), "{Control>}{Enter}{/Control}");

        // Assert
        expect(submitSpy).toHaveBeenCalledTimes(2);
        submitSpy.mockRestore();
    });

    it("shows the conversation after submitting a prompt", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(runAiChat).mockImplementation(async (_generator, history) => [
            ...history,
            { role: "assistant", content: "Added it for you." },
        ]);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.type(await screen.findByLabelText("Ask AI"), "Add Buy milk");
        await userEvent.click(screen.getByRole("button", { name: /Submit/ }));

        // Assert
        expect(await screen.findByText("Added it for you.")).toBeInTheDocument();
        expect(screen.getByText("Add Buy milk")).toBeInTheDocument();
        expect(screen.getByLabelText("Ask AI")).toHaveValue("");
    });

    it("shows the user message immediately while the chat is still running", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        let finishChat: () => void = () => {};
        vi.mocked(runAiChat).mockImplementation(
            (_generator, history) =>
                new Promise((resolve) => {
                    finishChat = () => resolve([...history, { role: "assistant", content: "Done." }]);
                }),
        );

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.type(await screen.findByLabelText("Ask AI"), "Add Buy milk");
        await userEvent.click(screen.getByRole("button", { name: /Submit/ }));

        // Assert
        expect(await screen.findByText("Add Buy milk")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Submit/ })).toBeDisabled();

        // Act
        finishChat();

        // Assert
        expect(await screen.findByText("Done.")).toBeInTheDocument();
    });

    it("shows which tool is being called while the chat is running", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        let finishChat: () => void = () => {};
        vi.mocked(runAiChat).mockImplementation(
            (_generator, history, _dispatch, _getState, _onToken, onToolCall) =>
                new Promise((resolve) => {
                    onToolCall?.("add_todo");
                    finishChat = () => resolve([...history, { role: "assistant", content: "Done." }]);
                }),
        );

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.type(await screen.findByLabelText("Ask AI"), "Add Buy milk");
        await userEvent.click(screen.getByRole("button", { name: /Submit/ }));

        // Assert
        const toolBubble = await screen.findByText("Calling add_todo tool…");
        expect(toolBubble.closest("li")).toContainHTML("animate-spin");

        // Act
        finishChat();

        // Assert
        expect(await screen.findByText("Done.")).toBeInTheDocument();
        // The tool call stays as its own bubble between the responses,
        // but its spinner stops once the turn finishes.
        expect(screen.getByText("Calling add_todo tool…").closest("li")).not.toContainHTML("animate-spin");
    });

    it("shows an inline error when the chat fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(runAiChat).mockRejectedValue(new Error("model"));

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(await screen.findByRole("button", { name: "Load model" }));
        await userEvent.type(await screen.findByLabelText("Ask AI"), "Hello");
        await userEvent.click(screen.getByRole("button", { name: /Submit/ }));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't get a response");
        expect(screen.getByText("Hello")).toBeInTheDocument();
    });

    it("creates a todo from the add-todo bar", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "New task"));

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.type(screen.getByLabelText("Task"), "New task");
        await userEvent.clear(screen.getByLabelText("Due date"));
        await userEvent.type(screen.getByLabelText("Due date"), "2027-01-15");
        await userEvent.type(screen.getByLabelText("Details"), "Some details");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(createTodo).toHaveBeenCalledWith({ task: "New task", deadline: "2027-01-15", details: "Some details" }, undefined);
    });

    it("creates a todo when Enter is pressed in the task textbox", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);
        vi.mocked(createTodo).mockResolvedValue(makeTodo("1", "Enter task"));

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.type(screen.getByLabelText("Task"), "Enter task{Enter}");

        // Assert
        expect(createTodo).toHaveBeenCalledWith(expect.objectContaining({ task: "Enter task", details: null }), undefined);
    });

    it("does not create a todo when the task is blank", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([]);

        // Act
        renderWithStore();
        await screen.findByText("Nothing in the list yet — add a task above.");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("adds a Subtask from the parent card", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent")]);
        vi.mocked(createTodo).mockResolvedValue(makeTodo("child-1", "Child task", [], false, { parentId: "parent-1" }));

        // Act
        renderWithStore();
        await screen.findByText("Parent");
        await userEvent.click(screen.getByRole("button", { name: "Add Subtask" }));
        await userEvent.type(screen.getByLabelText("Subtask"), "Child task");
        // Index 1: index 0 is the AddTodo bar's submit button.
        await userEvent.click(screen.getAllByRole("button", { name: "+ Add" })[1]);

        // Assert
        expect(createTodo).toHaveBeenCalledWith(expect.objectContaining({ task: "Child task" }), "parent-1");
    });

    it("keeps the subtask form open and resets it after adding", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent")]);
        vi.mocked(createTodo).mockResolvedValue(makeTodo("child-1", "Child task", [], false, { parentId: "parent-1" }));

        // Act
        renderWithStore();
        await screen.findByText("Parent");
        await userEvent.click(screen.getByRole("button", { name: "Add Subtask" }));
        await userEvent.type(screen.getByLabelText("Subtask"), "Child task");
        // Index 1: index 0 is the AddTodo bar's Details field.
        await userEvent.type(screen.getAllByLabelText("Details")[1], "Some details");
        // Index 1: index 0 is the AddTodo bar's submit button.
        await userEvent.click(screen.getAllByRole("button", { name: "+ Add" })[1]);

        // Assert
        expect(screen.getByLabelText("Subtask")).toHaveValue("");
        expect(screen.getAllByLabelText("Details")[1]).toHaveValue("");
        expect(screen.getByLabelText("Subtask")).toHaveFocus();
        expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    });

    it("closes the subtask form with Escape", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent")]);

        // Act
        renderWithStore();
        await screen.findByText("Parent");
        await userEvent.click(screen.getByRole("button", { name: "Add Subtask" }));
        await userEvent.type(screen.getByLabelText("Subtask"), "Child task");
        await userEvent.keyboard("{Escape}");

        // Assert
        expect(screen.queryByLabelText("Subtask")).not.toBeInTheDocument();
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("does not offer to add a Subtask on a nested card", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent", [makeTodo("child-1", "Child task")])]);

        // Act
        renderWithStore();
        await screen.findByText("Child task");

        // Assert
        expect(screen.getByRole("button", { name: "+ Add" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add Subtask" })).toBeInTheDocument();
    });

    it("does not create a Subtask when the task is blank", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("parent-1", "Parent")]);

        // Act
        renderWithStore();
        await screen.findByText("Parent");
        await userEvent.click(screen.getByRole("button", { name: "Add Subtask" }));
        // Index 1: index 0 is the AddTodo bar's submit button.
        await userEvent.click(screen.getAllByRole("button", { name: "+ Add" })[1]);

        // Assert
        expect(createTodo).not.toHaveBeenCalled();
    });

    it("toggles a completed todo back to incomplete", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Done task", [], false, { isCompleted: true })]);
        vi.mocked(setTodoCompleted).mockResolvedValue(undefined);

        // Act
        renderWithStore();
        await screen.findByText("Done task");
        await userEvent.click(screen.getByRole("checkbox"));

        // Assert
        expect(setTodoCompleted).toHaveBeenCalledWith("1", false);
    });

    it("shows details text on a card when present", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Task with details", [], false, { details: "Card details" })]);

        // Act
        renderWithStore();

        // Assert
        expect(await screen.findByText("Card details")).toBeInTheDocument();
    });

    it("shows an inline error under the task when toggling fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Existing task")]);
        vi.mocked(setTodoCompleted).mockRejectedValue(new Error("Failed to update todo (500)"));

        // Act
        renderWithStore();
        await screen.findByText("Existing task");
        await userEvent.click(screen.getByRole("checkbox"));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't update");
        expect(screen.getByText("Existing task")).toBeInTheDocument();
        expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    });

    it("shows an inline error under the actions when deleting fails", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Doomed task")]);
        vi.mocked(deleteTodo).mockRejectedValue(new Error("Failed to delete todo (500)"));
        vi.spyOn(window, "confirm").mockReturnValue(true);

        // Act
        renderWithStore();
        await screen.findByText("Doomed task");
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't delete");
        expect(screen.getByText("Doomed task")).toBeInTheDocument();
        expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    });

    it("uses the fallback message when a failed load has no error", async () => {
        vi.mocked(fetchTodos).mockReturnValue(new Promise<Todo[]>(() => {}));
        const store = renderWithStoreAndDispatch();

        // Act
        await act(async () => {
            store.dispatch(loadTodos.rejected(noMessageError, "", undefined));
        });

        // Assert
        expect(screen.getByText("Failed to load todos")).toBeInTheDocument();
    });

    it("shows an inline error when a toggle fails with no error message", async () => {
        vi.mocked(fetchTodos).mockResolvedValue([makeTodo("1", "Existing task")]);
        vi.mocked(setTodoCompleted).mockRejectedValue(noMessageError);

        // Act
        renderWithStore();
        await screen.findByText("Existing task");
        await userEvent.click(screen.getByRole("checkbox"));

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't update");
        expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
    });

    it("shows the error card with Retry when loading fails", async () => {
        vi.mocked(fetchTodos).mockRejectedValue(new Error("Failed to load todos (500)"));
        renderWithStore();

        // Act
        await screen.findByText("Something went wrong");

        // Assert
        expect(screen.getByText("Failed to load todos (500)")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    });
});
