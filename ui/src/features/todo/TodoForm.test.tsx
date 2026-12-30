import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import TodoForm from "./TodoForm";

afterEach(cleanup);

describe("TodoForm", () => {
    it("submits task, deadline, and details", async () => {
        const onSubmit = vi.fn();
        render(<TodoForm submitLabel="Add todo" onSubmit={onSubmit} onCancel={vi.fn()} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "  Write tests  ");
        await userEvent.type(screen.getByLabelText("Deadline"), "2026-12-31");
        await userEvent.type(screen.getByLabelText("Details"), "Cover the edge cases");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));

        // Assert
        expect(onSubmit).toHaveBeenCalledWith({ task: "Write tests", deadline: "2026-12-31", details: "Cover the edge cases" });
    });

    it("sends null details when the details field is blank", async () => {
        const onSubmit = vi.fn();
        render(<TodoForm submitLabel="Add todo" onSubmit={onSubmit} onCancel={vi.fn()} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "No details");
        await userEvent.type(screen.getByLabelText("Deadline"), "2026-12-31");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));

        // Assert
        expect(onSubmit).toHaveBeenCalledWith({ task: "No details", deadline: "2026-12-31", details: null });
    });

    it("does not submit when the task is blank", async () => {
        const onSubmit = vi.fn();
        render(<TodoForm submitLabel="Add todo" onSubmit={onSubmit} onCancel={vi.fn()} />);

        // Act
        await userEvent.type(screen.getByLabelText("Deadline"), "2026-12-31");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));

        // Assert
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("prefills the fields from initial values", async () => {
        const onSubmit = vi.fn();
        render(
            <TodoForm
                initial={{ task: "Existing task", deadline: "2026-12-31", details: "Existing details" }}
                submitLabel="Save changes"
                onSubmit={onSubmit}
                onCancel={vi.fn()}
            />,
        );

        // Act
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

        // Assert
        expect(onSubmit).toHaveBeenCalledWith({ task: "Existing task", deadline: "2026-12-31", details: "Existing details" });
    });

    it("does not submit when the deadline is missing", async () => {
        const onSubmit = vi.fn();
        render(<TodoForm submitLabel="Add todo" onSubmit={onSubmit} onCancel={vi.fn()} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "No deadline");
        await userEvent.click(screen.getByRole("button", { name: "Add todo" }));

        // Assert
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("calls onCancel when Cancel is clicked", async () => {
        const onCancel = vi.fn();
        render(<TodoForm submitLabel="Add todo" onSubmit={vi.fn()} onCancel={onCancel} />);

        // Act
        await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

        // Assert
        expect(onCancel).toHaveBeenCalledOnce();
    });
});
