import type { TextGenerationPipeline } from "@huggingface/transformers";

const MODEL_ID = "onnx-community/granite-4.0-1b-ONNX-web";
const DOWNLOADED_KEY = "ai-model-downloaded";

export type AiDevice = "auto" | "webgpu" | "wasm";

export const DEFAULT_DEVICE: AiDevice = "webgpu";

let downloadPromise: Promise<TextGenerationPipeline> | null = null;
let downloadDevice: AiDevice | null = null;

// Debug aid for DevTools: `__aiModel` is set when a pipeline is loaded
// (e.g. `{ device: "webgpu", loadedAt: "..." }`) and cleared on delete.
declare global {
    interface Window {
        __aiModel?: { device: AiDevice; loadedAt: string } | null;
    }
}

// Whether the model files are already in the browser cache (transformers.js
// stores them in the Cache API). The cache check is the truth: the
// localStorage flag can be missing while the files remain (e.g. storage
// was unavailable when the download finished), and a flag alone can
// outlive a cleared cache. The flag is only used to keep the flag in
// sync when the cache check says the files are present.
export async function isAiModelDownloaded(): Promise<boolean> {
    try {
        const { ModelRegistry } = await import("@huggingface/transformers");
        const cached = await ModelRegistry.is_pipeline_cached("text-generation", MODEL_ID, { dtype: "q4" });
        if (cached) {
            try {
                localStorage.setItem(DOWNLOADED_KEY, "1");
            } catch {
                // Storage unavailable; the cache check alone is enough.
            }
        }
        return cached;
    } catch {
        return false;
    }
}

// Downloads (and caches) the model through transformers.js. The library is
// imported lazily so it is only fetched when the user asks for the model.
// `device` is a load-time choice: "webgpu" runs on the GPU, "wasm" on the
// CPU, "auto" lets transformers.js pick the fastest supported device.
// The cached promise is keyed by device, so switching devices reloads.
async function loadAiModel(onProgress: (progress: number) => void, device: AiDevice): Promise<TextGenerationPipeline> {
    const { pipeline } = await import("@huggingface/transformers");
    const generator = await pipeline("text-generation", MODEL_ID, {
        dtype: "q4",
        device,
        progress_callback: (info) => {
            if (info.status === "progress_total") {
                onProgress(info.progress);
            }
        },
    });
    try {
        localStorage.setItem(DOWNLOADED_KEY, "1");
    } catch {
        // Storage unavailable; the form still works for this session.
    }
    try {
        window.__aiModel = { device, loadedAt: new Date().toISOString() };
    } catch {
        // DevTools aid only.
    }
    return generator;
}

export function downloadAiModel(
    onProgress: (progress: number) => void,
    device: AiDevice = DEFAULT_DEVICE,
): Promise<TextGenerationPipeline> {
    if (!downloadPromise || downloadDevice !== device) {
        downloadDevice = device;
        downloadPromise = loadAiModel(onProgress, device).catch((error) => {
            downloadPromise = null;
            downloadDevice = null;
            throw error;
        });
    }
    return downloadPromise;
}

// Removes the cached model files and the downloaded flag, so the next
// visit shows the download prompt again.
export async function deleteAiModel(): Promise<void> {
    const { ModelRegistry } = await import("@huggingface/transformers");
    await ModelRegistry.clear_pipeline_cache("text-generation", MODEL_ID, { dtype: "q4" });
    downloadPromise = null;
    downloadDevice = null;
    try {
        window.__aiModel = null;
    } catch {
        // DevTools aid only.
    }
    try {
        localStorage.removeItem(DOWNLOADED_KEY);
    } catch {
        // Storage unavailable; the cache check alone still reports not downloaded.
    }
}
