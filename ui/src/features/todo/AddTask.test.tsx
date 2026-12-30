import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import AddTask from "./AddTask";

afterEach(cleanup);

describe("AddTask", () => {
    it("submits task, due date, and details", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "  Write tests  ");
        await userEvent.clear(screen.getByLabelText("Due date"));
        await userEvent.type(screen.getByLabelText("Due date"), "2026-12-31");
        await userEvent.type(screen.getByLabelText("Details"), "Cover the edge cases");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(onSubmit).toHaveBeenCalledWith({ task: "Write tests", deadline: "2026-12-31", details: "Cover the edge cases" });
    });

    it("defaults the due date to today and sends null details when blank", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "No details{Enter}");

        // Assert
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        expect(onSubmit).toHaveBeenCalledWith({ task: "No details", deadline: today, details: null });
    });

    it("does not submit when the task is blank", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it("highlights the task field and focuses it when the task is blank", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(screen.getByLabelText("Task")).toHaveFocus();
        expect(screen.getByLabelText("Task")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByLabelText("Task")).toHaveClass("border-red-500");
    });

    it("highlights the due date and focuses it when it is cleared", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "Missing date");
        await userEvent.clear(screen.getByLabelText("Due date"));
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(onSubmit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Due date")).toHaveFocus();
        expect(screen.getByLabelText("Due date")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByLabelText("Due date")).toHaveClass("border-red-500");
    });

    it("clears the due date highlight once a date is chosen", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "Missing date");
        await userEvent.clear(screen.getByLabelText("Due date"));
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));
        await userEvent.type(screen.getByLabelText("Due date"), "2026-12-31");

        // Assert
        expect(screen.getByLabelText("Due date")).not.toHaveClass("border-red-500");
        expect(screen.getByLabelText("Due date")).toHaveAttribute("aria-invalid", "false");
    });

    it("submits with Ctrl+Enter in the details textarea", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "From details");
        await userEvent.type(screen.getByLabelText("Details"), "Some details{Control>}{Enter}{/Control}");

        // Assert
        expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ task: "From details", details: "Some details" }));
    });

    it("inserts a newline with plain Enter in the details textarea", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "Multi-line");
        await userEvent.type(screen.getByLabelText("Details"), "First line{Enter}Second line");

        // Assert
        expect(onSubmit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Details")).toHaveValue("First line\nSecond line");
    });

    it("validates with Ctrl+Enter in the details textarea when the task is blank", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Details"), "Only details{Control>}{Enter}{/Control}");

        // Assert
        expect(onSubmit).not.toHaveBeenCalled();
        expect(screen.getByLabelText("Task")).toHaveFocus();
        expect(screen.getByLabelText("Task")).toHaveClass("border-red-500");
    });

    it("keeps the entered values and shows an inline error when the submit fails", async () => {
        const onSubmit = vi.fn().mockResolvedValue(false);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "Unlucky task");
        await userEvent.type(screen.getByLabelText("Details"), "Some details");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(screen.getByLabelText("Task")).toHaveValue("Unlucky task");
        expect(screen.getByLabelText("Details")).toHaveValue("Some details");
        expect(screen.getByRole("alert")).toHaveTextContent("Unable to save");
    });

    it("shows a spinner and disables the button while submitting", async () => {
        let resolveSubmit: (value: boolean) => void = () => {};
        const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (resolveSubmit = resolve)));
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "Slow save");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        const button = screen.getByRole("button", { name: "+ Add" });
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute("aria-busy", "true");
        expect(button.querySelector("svg.animate-spin")).toBeNull();

        // Assert
        await waitFor(() => expect(button.querySelector("svg.animate-spin")).not.toBeNull());

        // Act
        resolveSubmit(false);

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to save");
        expect(screen.getByRole("button", { name: "+ Add" })).toBeEnabled();
    });

    it("clears the error message when submitting again", async () => {
        let resolveSubmit: (value: boolean) => void = () => {};
        const onSubmit = vi.fn(() => new Promise<boolean>((resolve) => (resolveSubmit = resolve)));
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "Retry task");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));
        resolveSubmit(false);
        await screen.findByRole("alert");

        // Act
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        // Act
        resolveSubmit(false);

        // Assert
        expect(await screen.findByRole("alert")).toHaveTextContent("Unable to save");
    });

    it("clears the fields and refocuses the task textbox after submitting", async () => {
        const onSubmit = vi.fn().mockResolvedValue(true);
        render(<AddTask onSubmit={onSubmit} />);

        // Act
        await userEvent.type(screen.getByLabelText("Task"), "First task");
        await userEvent.type(screen.getByLabelText("Details"), "Some details");
        await userEvent.click(screen.getByRole("button", { name: "+ Add" }));

        // Assert
        expect(screen.getByLabelText("Task")).toHaveValue("");
        expect(screen.getByLabelText("Details")).toHaveValue("");
        expect(screen.getByLabelText("Task")).toHaveFocus();
    });
});
