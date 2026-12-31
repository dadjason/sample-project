import type { TextGenerationPipeline } from "@huggingface/transformers";

import type { AppDispatch, RootState } from "../../app/store";
import { aiTools, executeAiTool } from "./aiTools";
import { todayIso } from "./todayIso";

export interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}

// The model only sees the conversation; tool results are fed back as
// `tool` messages between rounds. The loop is bounded so a model that
// keeps calling tools cannot spin forever.
const MAX_TOOL_ROUNDS = 20;

// Tools that change the list. A list_todos call after one of these is
// usually a "verify" step, so its result carries a hint steering the
// model to summarize the change instead of reciting the whole list.
const MUTATION_TOOLS = new Set(["add_todo", "add_sub_todo", "edit_todo", "set_completed", "delete_todo"]);

// The pipeline's response parser rejects a tool call whose JSON is
// slightly malformed (e.g. an extra closing brace) and falls back to
// plain text, so the call would be displayed instead of executed.
// Recover such calls from the raw text: drop trailing extra `}`s and
// parse again. Returns [] when nothing recoverable is present.
function recoverToolCalls(text: string): { function: { name: string; arguments: Record<string, unknown> } }[] {
    const calls: { function: { name: string; arguments: Record<string, unknown> } }[] = [];
    for (const match of text.matchAll(/<tool_call>([\s\S]*?)<\/tool_call>/g)) {
        let body = match[1].trim();
        while (body.endsWith("}")) {
            try {
                const parsed = JSON.parse(body) as { name?: unknown; arguments?: unknown };
                if (typeof parsed.name === "string" && parsed.arguments && typeof parsed.arguments === "object") {
                    calls.push({ function: { name: parsed.name, arguments: parsed.arguments as Record<string, unknown> } });
                }
                break;
            } catch {
                body = body.slice(0, -1).trimEnd();
            }
        }
    }
    return calls;
}

// Remove any <tool_call> blocks (closed or truncated) from text so raw
// markup never ends up as the visible reply.
function stripToolCallMarkup(text: string): string {
    return text
        .replace(/<tool_call>[\s\S]*?<\/tool_call>/g, "")
        .replace(/<tool_call>[\s\S]*$/, "")
        .trim();
}

export async function runAiChat(
    generator: TextGenerationPipeline,
    history: ChatMessage[],
    dispatch: AppDispatch,
    getState: () => RootState,
    onToken: (text: string) => void,
    onToolCall?: (name: string) => void,
): Promise<ChatMessage[]> {
    const { TextStreamer } = await import("@huggingface/transformers");
    // The model has no clock of its own, so state today's date up front
    // and require it to call get_current_date before computing any
    // relative due date instead of guessing from its training data.
    const messages: Record<string, unknown>[] = [
        {
            role: "system",
            content: `You are a helpful assistant for a todo list app. Today is ${todayIso()}. When the user gives a relative due date (such as "tomorrow" or "next Friday"), first call get_current_date, then call calculate_date to convert it to a YYYY-MM-DD date. Never guess the current date and never do date arithmetic yourself. If the user asks for several todos, call add_todo once for each one (and add_sub_todo once for each sub-todo) before replying — do not stop after the first one. The user can already see their todos on screen, so after adding, editing, completing, or deleting a todo, reply with a brief confirmation only — do not call list_todos to verify and do not repeat the list back to them. If a tool returns an Error, do not claim the change happened: call list_todos to see the current list, then retry the action with the correct information.`,
        },
        ...history.map((message) => ({ role: message.role, content: message.content })),
    ];

    // The last tool result of the turn, kept as a fallback reply when the
    // model finishes with no text after running tools.
    let lastToolResult = "";
    // The name of a tool whose last call returned an Error, until a call
    // to the same tool succeeds. A later successful call (e.g. list_todos
    // after a failed add) must not clear it, or the model could claim a
    // change happened when it did not.
    let failedTool: string | null = null;
    // Whether a mutation has run this turn, so a later list_todos result
    // can be hinted to summarize the change instead of reciting the list.
    let mutated = false;
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        // <tool_call> is not a special token, so the streamer emits it as
        // text. Hold back anything that could be part of a tool-call block
        // so the raw markup never flashes in the chat bubble; the final
        // history replaces the bubble once the round is parsed.
        let held = "";
        const streamer = new TextStreamer(generator.tokenizer, {
            skip_prompt: true,
            skip_special_tokens: true,
            callback_function: (token: string) => {
                held += token;
                const open = held.indexOf("<tool_call>");
                if (open !== -1) {
                    if (open > 0) {
                        onToken(held.slice(0, open));
                    }
                    held = held.slice(open);
                    return;
                }
                const partial = held.match(/<[^>]*$/);
                if (partial) {
                    const partialIndex = partial.index ?? 0;
                    if (partialIndex > 0) {
                        onToken(held.slice(0, partialIndex));
                    }
                    held = partial[0];
                    return;
                }
                onToken(held);
                held = "";
            },
        });
        const output = await generator(messages as never, { tools: aiTools, streamer, max_new_tokens: 512 });
        const assistant = (output[0] as { generated_text: Record<string, unknown>[] }).generated_text.at(-1) ?? {};
        let toolCalls = Array.isArray(assistant.tool_calls) ? assistant.tool_calls : [];
        if (toolCalls.length === 0 && typeof assistant.content === "string" && assistant.content.includes("<tool_call>")) {
            toolCalls = recoverToolCalls(assistant.content);
        }

        if (toolCalls.length === 0 || round === MAX_TOOL_ROUNDS) {
            // The streamer already flushed the visible text; anything left
            // in `held` is a <tool_call> block or a partial tag fragment,
            // so it is dropped rather than leaked into the bubble. A
            // round that ends in unrecoverable markup (e.g. a truncated
            // <tool_call> with no closing tag) falls through to the
            // confirmation nudge or the last tool result below.
            const rawContent = typeof assistant.content === "string" ? assistant.content : "";
            const content = stripToolCallMarkup(rawContent);
            // A 1B model sometimes stops right after a tool call and
            // returns no text, leaving a blank bubble even though the
            // action succeeded. Nudge it once for a confirmation; if it
            // is still empty, fall back to the last tool result. A
            // truncated tool call (markup with no closing tag) gets a
            // retry nudge instead, so the action is not silently lost.
            if (round < MAX_TOOL_ROUNDS && failedTool) {
                // A tool call failed and has not succeeded since, so a
                // success claim (or silence) would be a lie. Send the
                // model back to verify and retry instead of accepting.
                messages.push({ role: "assistant", content: content || "", tool_calls: [] });
                messages.push({
                    role: "user",
                    content:
                        "The last tool call failed. Do not claim the change happened: call list_todos to see the current list, then retry the action with the correct information.",
                });
                continue;
            }
            if (!content.trim() && round < MAX_TOOL_ROUNDS) {
                if (lastToolResult) {
                    messages.push({ role: "assistant", content: "", tool_calls: [] });
                    messages.push({ role: "user", content: "Please reply with a brief confirmation of what you did." });
                    continue;
                }
                if (rawContent.includes("<tool_call>")) {
                    messages.push({ role: "assistant", content: rawContent, tool_calls: [] });
                    messages.push({
                        role: "user",
                        content: "Your previous response was cut off before the tool call completed. Please try again.",
                    });
                    continue;
                }
            }
            const reply = content.trim() ? content : lastToolResult;
            return [...history, { role: "assistant", content: reply }];
        }

        messages.push({ role: "assistant", content: assistant.content ?? "", tool_calls: toolCalls });
        for (const call of toolCalls) {
            const fn = (call as { function?: { name?: string; arguments?: Record<string, unknown> } }).function ?? {};
            onToolCall?.(fn.name ?? "");
            let result = await executeAiTool(dispatch, getState, fn.name ?? "", fn.arguments ?? {});
            if (fn.name === "list_todos" && mutated) {
                result +=
                    "\nHint: you already changed the list this turn. Reply with a brief summary of what changed instead of repeating the list.";
            }
            if (MUTATION_TOOLS.has(fn.name ?? "")) {
                mutated = true;
            }
            if (result.startsWith("Error:")) {
                failedTool = fn.name ?? "";
            } else if (failedTool === fn.name) {
                failedTool = null;
            }
            lastToolResult = result;
            messages.push({ role: "tool", content: result });
        }
    }

    return history;
}
