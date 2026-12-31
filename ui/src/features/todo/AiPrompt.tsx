import { useEffect, useRef, useState, type FormEvent } from "react";
import { useDispatch, useStore } from "react-redux";

import type { AppDispatch, RootState } from "../../app/store";
import CheckIcon from "../../components/icons/CheckIcon";
import SparklesIcon from "../../components/icons/SparklesIcon";
import Spinner from "../../components/icons/Spinner";
import TrashIcon from "../../components/icons/TrashIcon";
import { runAiChat, type ChatMessage } from "./aiChat";
import { DEFAULT_DEVICE, deleteAiModel, downloadAiModel, isAiModelDownloaded, type AiDevice } from "./aiModel";
import useDelayedFlag from "./useDelayedFlag";

// Lifecycle: checking the cache, then either downloading the files or
// loading the already-downloaded pipeline into memory, then ready to chat.
type AiStage = "checking" | "download" | "downloading" | "load" | "loading" | "ready";

interface ToolCallEntry {
    role: "tool";
    name: string;
    done: boolean;
}

const DEVICE_OPTIONS: { value: AiDevice; label: string }[] = [
    { value: "auto", label: "Auto" },
    { value: "webgpu", label: "GPU" },
    { value: "wasm", label: "CPU" },
];

function DeviceSelect({
    device,
    onChange,
    children,
}: {
    device: AiDevice;
    onChange: (device: AiDevice) => void;
    children?: React.ReactNode;
}) {
    return (
        <div className="mt-4 flex items-center justify-center gap-2">
            <label htmlFor="ai-device" className="text-sm font-medium text-gray-700">
                Device
            </label>
            <select
                id="ai-device"
                value={device}
                onChange={(event) => onChange(event.target.value as AiDevice)}
                className="focus:ring-navy-500 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm transition-all duration-200 focus:border-transparent focus:ring-3 focus:outline-none"
            >
                {DEVICE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
            {children}
        </div>
    );
}

export default function AiPrompt() {
    const dispatch = useDispatch<AppDispatch>();
    const store = useStore<RootState>();
    const [stage, setStage] = useState<AiStage>("checking");
    const [device, setDevice] = useState<AiDevice>(DEFAULT_DEVICE);
    const [progress, setProgress] = useState(0);
    const [downloadError, setDownloadError] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [deleteError, setDeleteError] = useState(false);
    const [prompt, setPrompt] = useState("");
    // What is rendered. Tool calls are their own display-only entries:
    // they stay visible between responses but are never sent back to the
    // model, so it cannot imitate them as plain text on the next turn.
    const [display, setDisplay] = useState<(ChatMessage | ToolCallEntry)[]>([]);
    const [streaming, setStreaming] = useState(false);
    const [chatError, setChatError] = useState(false);
    const generatorRef = useRef<Awaited<ReturnType<typeof downloadAiModel>> | null>(null);
    const showThinking = useDelayedFlag(streaming);
    const showLoading = useDelayedFlag(stage === "loading");
    // The progress callback only reports file downloads; once it hits 100
    // the pipeline is still instantiating the ONNX session, which can
    // take a few seconds. Say so instead of leaving a stuck-looking bar.
    const showFinishing = useDelayedFlag(stage === "downloading" && progress >= 100);

    useEffect(() => {
        let cancelled = false;
        async function checkDownloaded() {
            const downloaded = await isAiModelDownloaded();
            if (!cancelled) {
                setStage(downloaded ? "load" : "download");
            }
        }
        void checkDownloaded();
        return () => {
            cancelled = true;
        };
    }, []);

    function handleDeviceChange(next: AiDevice) {
        setDevice(next);
        setDownloadError(false);
        setLoadError(false);
    }

    async function handleDownload() {
        setDownloadError(false);
        setProgress(0);
        setStage("downloading");
        try {
            generatorRef.current = await downloadAiModel(setProgress, device);
            setStage("ready");
        } catch {
            setStage("download");
            setDownloadError(true);
        }
    }

    async function handleLoad() {
        setLoadError(false);
        setStage("loading");
        try {
            generatorRef.current = await downloadAiModel(() => {}, device);
            setStage("ready");
        } catch {
            setStage("load");
            setLoadError(true);
        }
    }

    async function handleDeleteModel() {
        if (!window.confirm("Delete the downloaded AI model? You will need to download it again to use AI.")) {
            return;
        }
        setDeleteError(false);
        try {
            await deleteAiModel();
            generatorRef.current = null;
            setDisplay([]);
            setStage("download");
        } catch {
            setDeleteError(true);
        }
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        const text = prompt.trim();
        if (!text || streaming) {
            return;
        }
        // Show the prompt and the streaming state immediately; loading the
        // pipeline (if needed) must not delay the user's own message.
        // Only user/assistant entries go back to the model; tool entries
        // are display-only and stay in place between responses.
        const history: ChatMessage[] = [
            ...display.filter((entry): entry is ChatMessage => entry.role !== "tool"),
            { role: "user", content: text },
        ];
        setDisplay((current) => [...current, { role: "user", content: text }]);
        setPrompt("");
        setChatError(false);
        setStreaming(true);
        try {
            const generator = generatorRef.current ?? (await downloadAiModel(() => {}, device));
            generatorRef.current = generator;
            const updated = await runAiChat(
                generator,
                history,
                dispatch,
                store.getState,
                (token) => {
                    setDisplay((current) => {
                        const last = current.at(-1);
                        if (last?.role === "assistant") {
                            return [...current.slice(0, -1), { ...last, content: last.content + token }];
                        }
                        return [...current, { role: "assistant", content: token }];
                    });
                },
                (name) => {
                    if (name) {
                        setDisplay((current) => [...current, { role: "tool", name, done: false }]);
                    }
                },
            );
            // The returned history is the model-facing one; merge it back
            // into the display, keeping the tool entries in place and
            // marking them done so their spinners stop.
            setDisplay((current) => {
                const merged: (ChatMessage | ToolCallEntry)[] = [];
                let next = 0;
                for (const entry of current) {
                    if (entry.role === "tool") {
                        merged.push({ ...entry, done: true });
                    } else if (next < updated.length) {
                        merged.push(updated[next]);
                        next++;
                    }
                }
                while (next < updated.length) {
                    merged.push(updated[next]);
                    next++;
                }
                return merged;
            });
        } catch {
            setChatError(true);
        } finally {
            setStreaming(false);
        }
    }

    if (stage === "checking") {
        return (
            <section className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
                <h2 className="mb-1 text-sm font-medium text-gray-700">Ask AI</h2>
                <p className="text-sm text-gray-600">Checking whether the model is downloaded…</p>
            </section>
        );
    }

    if (stage === "download" || stage === "downloading") {
        return (
            <section className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
                <h2 className="mb-1 text-sm font-medium text-gray-700">Ask AI</h2>
                <p className="text-sm text-gray-600">
                    To use AI, first download the model. Once downloaded, all chats will run privately in your browser.
                </p>
                {stage === "downloading" ? (
                    progress >= 100 ? (
                        <p className="mt-4 flex items-center justify-center gap-2 text-sm text-gray-600">
                            {showFinishing && <Spinner />}
                            Finishing things up…
                        </p>
                    ) : (
                        <div className="mt-4">
                            <div
                                role="progressbar"
                                aria-label="Downloading model"
                                aria-valuenow={Math.round(progress)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                className="h-2 overflow-hidden rounded-full bg-gray-200"
                            >
                                <div className="bg-navy-700 h-full rounded-full" style={{ width: `${progress}%` }} />
                            </div>
                            <p className="mt-2 text-center text-sm text-gray-600">Downloading… {Math.round(progress)}%</p>
                        </div>
                    )
                ) : (
                    <div className="mt-4 flex items-center justify-center">
                        <button
                            type="button"
                            onClick={handleDownload}
                            className="bg-navy-700 hover:bg-navy-800 focus:ring-navy-500 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-all duration-200 focus:ring-3 focus:outline-none"
                        >
                            Download model
                        </button>
                    </div>
                )}
                {downloadError && (
                    <p role="alert" className="mt-3 text-center text-sm text-red-600">
                        Download failed. Please try again.
                    </p>
                )}
            </section>
        );
    }

    if (stage === "load" || stage === "loading") {
        return (
            <section className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
                <div className="mb-1 flex items-center justify-between">
                    <h2 className="text-sm font-medium text-gray-700">Ask AI</h2>
                    {stage === "load" && (
                        <button
                            type="button"
                            onClick={handleDeleteModel}
                            aria-label="Delete model"
                            title="Delete model"
                            className="rounded-md p-1.5 text-gray-400 transition-all duration-200 hover:bg-red-50 hover:text-red-700 focus:ring-2 focus:ring-red-500 focus:outline-none"
                        >
                            <TrashIcon />
                        </button>
                    )}
                </div>
                <p className="text-sm text-gray-600">The model is downloaded. Load it to start chatting.</p>
                {deleteError && (
                    <p role="alert" className="mt-3 text-center text-sm text-red-600">
                        Couldn&apos;t delete the model. Please try again.
                    </p>
                )}
                {stage === "loading" ? (
                    <p className="mt-4 flex items-center justify-center gap-2 text-sm text-gray-600">
                        {showLoading && <Spinner />}
                        Loading model…
                    </p>
                ) : (
                    <DeviceSelect device={device} onChange={handleDeviceChange}>
                        <button
                            type="button"
                            onClick={handleLoad}
                            className="bg-navy-700 hover:bg-navy-800 focus:ring-navy-500 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-all duration-200 focus:ring-3 focus:outline-none"
                        >
                            Load model
                        </button>
                    </DeviceSelect>
                )}
                {loadError && (
                    <p role="alert" className="mt-3 text-center text-sm text-red-600">
                        Couldn&apos;t load the model. Try the other device or try again.
                    </p>
                )}
            </section>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
            <div className="mb-1 flex items-center justify-between">
                <label htmlFor="ai-prompt" className="block text-sm font-medium text-gray-700">
                    Ask AI
                </label>
                <button
                    type="button"
                    onClick={handleDeleteModel}
                    aria-label="Delete model"
                    title="Delete model"
                    className="rounded-md p-1.5 text-gray-400 transition-all duration-200 hover:bg-red-50 hover:text-red-700 focus:ring-2 focus:ring-red-500 focus:outline-none"
                >
                    <TrashIcon />
                </button>
            </div>
            {deleteError && (
                <p role="alert" className="mb-2 text-sm text-red-600">
                    Couldn&apos;t delete the model. Please try again.
                </p>
            )}
            {display.length > 0 && (
                <ul className="mb-3 space-y-2" aria-label="Conversation">
                    {display.map((entry, index) => {
                        if (entry.role === "tool") {
                            return (
                                <li
                                    key={index}
                                    className="mr-auto flex w-fit items-center gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-xs text-gray-500"
                                >
                                    {entry.done ? <CheckIcon /> : <Spinner />}
                                    Calling {entry.name} tool…
                                </li>
                            );
                        }
                        return (
                            <li
                                key={index}
                                className={
                                    entry.role === "user"
                                        ? "bg-navy-200/40 ml-auto w-fit max-w-[85%] rounded-lg px-3 py-2 text-sm text-gray-800"
                                        : "mr-auto w-fit max-w-[85%] rounded-lg bg-gray-100 px-3 py-2 text-sm break-words whitespace-pre-line text-gray-800"
                                }
                            >
                                {entry.content}
                            </li>
                        );
                    })}
                    {streaming && showThinking && display.at(-1)?.role !== "assistant" && (
                        <li className="mr-auto flex w-fit items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-sm text-gray-600">
                            <Spinner />
                            Thinking…
                        </li>
                    )}
                </ul>
            )}
            {chatError && (
                <p role="alert" className="mb-2 text-sm text-red-600">
                    Couldn&apos;t get a response. Please try again.
                </p>
            )}
            <div className="flex items-end gap-3">
                <textarea
                    id="ai-prompt"
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                            event.preventDefault();
                            event.currentTarget.form?.requestSubmit();
                        }
                    }}
                    placeholder="Describe what you need to do…"
                    rows={2}
                    disabled={streaming}
                    className="focus:ring-navy-500 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm transition-all duration-200 focus:border-transparent focus:ring-3 focus:outline-none disabled:opacity-60"
                />
                <button
                    type="submit"
                    disabled={streaming}
                    aria-busy={streaming}
                    className="bg-navy-700 hover:bg-navy-800 focus:ring-navy-500 inline-flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-white transition-all duration-200 focus:ring-3 focus:outline-none disabled:opacity-60"
                >
                    <SparklesIcon />
                    Submit
                </button>
            </div>
        </form>
    );
}
