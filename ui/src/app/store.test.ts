import { describe, expect, it } from "vitest";

import { store } from "./store";

describe("store", () => {
    it("starts with an empty todos state", () => {
        // Act
        const state = store.getState();

        // Assert
        expect(state.todos).toEqual({ todos: [], status: "idle", error: null });
    });
});
