import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import App from "./App";

vi.mock("./features/todo/TodoList", () => ({
    default: () => <div>Todo list placeholder</div>,
}));

describe("App", () => {
    it("renders the header and the todo list", () => {
        // Act
        render(<App />);

        // Assert
        expect(screen.getByRole("heading", { name: "Todo List" })).toBeInTheDocument();
        expect(screen.getByText("Todo list placeholder")).toBeInTheDocument();
    });
});
