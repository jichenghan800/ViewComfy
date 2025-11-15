/* eslint-disable @next/next/no-img-element */
import {
    Settings,
    History,
    Download,
    CircleX
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
    Drawer,
    DrawerContent,
    DrawerTrigger,
} from "@/components/ui/drawer"
import { Fragment, useEffect, useState, useCallback, useMemo } from "react";
import PlaygroundForm from "./playground-form";
import { usePostPlayground } from "@/hooks/playground/use-post-playground";
import { ActionType, type IViewComfy, type IViewComfyWorkflow, useViewComfy } from "@/app/providers/view-comfy-provider";
import { ErrorAlertDialog } from "@/components/ui/error-alert-dialog";
import { ApiErrorHandler } from "@/lib/api-error-handler";
import type { ResponseError } from "@/app/models/errors";
import BlurFade from "@/components/ui/blur-fade";
import { cn, getComfyUIRandomSeed } from "@/lib/utils";
import WorkflowSwitcher from "@/components/workflow-switchter";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PreviewOutputsImageGallery } from "@/components/images-preview"
import dynamic from "next/dynamic";
import { useSearchParams } from 'next/navigation';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogTrigger,
} from "@/components/ui/dialog"
import { IUsePostPlayground } from "@/hooks/playground/interfaces";
import { HistorySidebar } from "@/components/history-sidebar";
import { Textarea } from "@/components/ui/textarea";
import * as constants from "@/app/constants";
import { useSocket } from "@/app/providers/socket-provider";
import { ISetResults, S3FilesData } from "@/app/models/prompt-result";
import { usePostPlaygroundUser } from "@/hooks/playground/use-post-playground-user";
import { ComparisonButton } from "@/components/comparison/comparison-button";
import { ComparisonDialog } from "@/components/comparison/comparison-dialog";
import { SelectableImage } from "@/components/comparison/selectable-image";
import { ImgComparisonSlider } from "@img-comparison-slider/react";
import { Header } from "@/components/header";
import {
    TransformWrapper,
    TransformComponent,

} from "react-zoom-pan-pinch";
import { IWorkflowHistoryModel, IWorkflowResult } from "@/app/interfaces/workflow-history";
import { useWorkflowData } from "@/app/providers/workflows-data-provider";
import { saveResult, loadAllResults, PersistedResult, clearAll } from "@/app/helpers/results-persist";
import { SettingsService } from "@/app/services/settings-service";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { AspectVideo } from "@/components/ui/aspect-video";


export interface IOutput {
    file: File | S3FilesData,
    url: string
}

interface IGeneration {
    status?: string | undefined;
    outputs: IOutput[],
    errorData?: string | undefined;
}


interface IResults {
    [promptId: string]: IGeneration;
}


const apiErrorHandler = new ApiErrorHandler();
const settingsService = new SettingsService();

// Dynamically import the user content wrapper
const UserContentWrapper = dynamic(
    () => import("@/components/auth/user-content-wrapper"),
    { ssr: false }
);

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function PlaygroundWithAuth({ userId }: { userId: string | null }) {
    const { setLoading, ...params } = usePostPlaygroundUser();
    const { runningWorkflows, workflowsCompleted } = useWorkflowData();

    return <PlaygroundPageContent {...{ ...params, runningWorkflows, setLoading, workflowsCompleted }} />;
}

function PlaygroundWithoutAuth() {
    const params = usePostPlayground();
    return <PlaygroundPageContent {...{ ...params, runningWorkflows: [], workflowsCompleted: [] }} />;
}

interface IPlaygroundPageContent {
    doPost: (params: IUsePostPlayground) => void;
    loading: boolean;
    setLoading: (loading: boolean) => void;
    runningWorkflows: IWorkflowHistoryModel[];
    workflowsCompleted: IWorkflowResult[];
}

function PlaygroundPageContent({ doPost, loading, setLoading, runningWorkflows, workflowsCompleted }: IPlaygroundPageContent) {
    const [results, setResults] = useState<IResults>({});
    const { viewComfyState, viewComfyStateDispatcher } = useViewComfy();
    const viewMode = process.env.NEXT_PUBLIC_VIEW_MODE === "true";
    const [errorAlertDialog, setErrorAlertDialog] = useState<{ open: boolean, errorTitle: string | undefined, errorDescription: React.JSX.Element, onClose: () => void }>({ open: false, errorTitle: undefined, errorDescription: <></>, onClose: () => { } });
    const searchParams = useSearchParams();
    const appId = searchParams?.get("appId");
    const [historySidebarOpen, setHistorySidebarOpen] = useState(false);
    const [textOutputEnabled, setTextOutputEnabled] = useState(false);
    const [showOutputFileName, setShowOutputFileName] = useState(false);
    const [permission, setPermission] = useState<"default" | "granted" | "denied">("default");
    const [isRequesting, setIsRequesting] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [autoDownload, setAutoDownload] = useState<boolean>(false);
    // Queue info for local ComfyUI runs (estimated)
    const [queueInfo, setQueueInfo] = useState<{ reachable: boolean, queue: number, running: number, position: number, state: "running" | "queued" | "unknown", promptId?: string } | null>(null);

    // Initialize auto-download from localStorage or env default
    useEffect(() => {
        try {
            const saved = typeof window !== "undefined" ? window.localStorage.getItem("vc:autoDownload") : null;
            if (saved !== null) {
                setAutoDownload(saved === "true");
            } else {
                setAutoDownload(settingsService.isAutoDownloadOnSuccess());
            }
        } catch {
            setAutoDownload(settingsService.isAutoDownloadOnSuccess());
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Persist user setting
    useEffect(() => {
        try {
            if (typeof window !== "undefined") {
                window.localStorage.setItem("vc:autoDownload", String(autoDownload));
            }
        } catch {
            // ignore
        }
    }, [autoDownload]);
    const isNotificationAvailable = 'Notification' in window

    const requestPermission = useCallback(async () => {
        if (!isNotificationAvailable) {
            return;
        }
        if (permission === 'default' && !isRequesting) {
            setIsRequesting(true);
            try {
                const result = await Notification.requestPermission();
                setPermission(result);
                setPermission(Notification.permission);
            } catch (error) {
                console.error('Error requesting notification permission:', error);
                setPermission(Notification.permission);
            } finally {
                setIsRequesting(false);
            }
        }
    }, [permission, isRequesting, isNotificationAvailable]);

    const sendNotification = useCallback(async () => {
        if (!isNotificationAvailable) {
            return;
        }
        if (permission === 'granted') {
            new Notification('ViewComfy Generation Complete!', {
                body: 'Your image generation has finished.',
                icon: '/view_comfy_logo.svg',
            });
        } else if (permission === 'default') {
            await requestPermission();
        }
    }, [permission, requestPermission, isNotificationAvailable]);

    useEffect(() => {
        const fetchViewComfy = async () => {
            try {
                const apiUrl = appId ? `/api/playground?appId=${appId}` : "/api/playground";
                const response = await fetch(apiUrl);
                if (!response.ok) {
                    const responseError: ResponseError =
                        await response.json();
                    throw responseError;
                }
            const data = await response.json();
            const vc = data.viewComfyJSON as IViewComfyJSON;
            // Mark server-sourced workflows for UI distinction
            vc.workflows = vc.workflows.map(w => ({
                ...w,
                source: "server"
            }));
            viewComfyStateDispatcher({ type: ActionType.INIT_VIEW_COMFY, payload: vc });
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
            } catch (error: any) {
                // In non-view mode, this is just a best-effort fallback; only show dialog in viewMode
                if (viewMode) {
                    if (error.errorType) {
                        const responseError =
                            apiErrorHandler.apiErrorToDialog(error);
                        setErrorAlertDialog({
                            open: true,
                            errorTitle: responseError.title,
                            errorDescription: <>{responseError.description}</>,
                            onClose: () => { },
                        });
                    } else {
                        setErrorAlertDialog({
                            open: true,
                            errorTitle: "Error",
                            errorDescription: <>{error.message}</>,
                            onClose: () => { },
                        });
                    }
                }
            }
        };
        if (viewMode) {
            fetchViewComfy();
        } else if (!viewComfyState.currentViewComfy) {
            // Editor mode but no state (likely after refresh w/out persistence): try to hydrate from local view_comfy.json if present
            fetchViewComfy();
        }
    }, [viewMode, viewComfyStateDispatcher, appId, viewComfyState.currentViewComfy]);

    // While loading (local run), poll status endpoint for Comfy queue info to show position
    useEffect(() => {
        let timer: NodeJS.Timeout | null = null;
        const poll = async () => {
            try {
                if (typeof window === "undefined") return;
                const rid = window.localStorage.getItem("vc:pendingRunId");
                if (!rid) {
                    setQueueInfo(null);
                    return;
                }
        const res = await fetch(`/api/comfy/status?runId=${encodeURIComponent(rid)}`, { cache: "no-store" });
        if (!res.ok) return;
        const meta = await res.json() as { promptId?: string; comfy?: { reachable: boolean; queue: number; running: number; position?: number | null, state?: "running" | "queued" | "unknown" } };
        const reachable = !!meta?.comfy?.reachable;
        const queue = meta?.comfy?.queue || 0;
        const running = meta?.comfy?.running || 0;
        const st = meta?.comfy?.state || "unknown";
        const rawPos = (typeof meta?.comfy?.position === "number" && meta.comfy.position > 0) ? meta.comfy.position : undefined;
        // 如果缺少精确位置，估算为“前面执行 + 等待”的总数（最小 1）
        const fallbackPos = st === "running" ? 1 : Math.max(1, queue + running);
        const pos = rawPos ?? fallbackPos;
        setQueueInfo({ reachable, queue, running, position: pos, state: st, promptId: meta?.promptId });
            } catch {
                // ignore
            }
        };
        if (loading) {
            void poll();
            timer = setInterval(poll, 2000);
        } else {
            setQueueInfo(null);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [loading]);

    const onSetResults = useCallback(async (params: ISetResults) => {
        const { promptId, status, errorData } = params;
        const outputs = params.outputs || [];
        const resultOutputs: {
            file: File | S3FilesData,
            url: string
        }[] = [];

        for (const output of outputs) {
            let url;
            if (output instanceof S3FilesData) {
                url = output.filepath;
            } else {
                url = URL.createObjectURL(output);
            }
            resultOutputs.push({ file: output, url })
        }

        const newGeneration: IResults = {
            [promptId]: {
                status: status,
                outputs: resultOutputs,
                errorData,
            }
        };

        setResults((prevResults) => {
            if (prevResults[promptId]) {
                return prevResults;
            }
            return {
                ...newGeneration,
                ...prevResults,
            };
        });
        setLoading(false);
        await sendNotification();

        // Persist to IndexedDB so refresh won't lose outputs.
        try {
            const itemsForPersist = await Promise.all(resultOutputs.map(async (o) => {
                if (o.file instanceof S3FilesData) {
                    try {
                        const resp = await fetch(o.url, { mode: "cors" });
                        const blob = await resp.blob();
                        const filename = o.file.filename || (o.url.split("/").pop() || "output");
                        return { filename, contentType: blob.type || o.file.contentType, blob };
                    } catch {
                        // If fetch fails (CORS/expired), skip persisting this item
                        return null;
                    }
                } else {
                    const f = o.file as File;
                    return { filename: f.name || "output", contentType: f.type || "application/octet-stream", blob: f };
                }
            }));
            const filtered = itemsForPersist.filter(Boolean) as { filename: string; contentType: string; blob: Blob }[];
            if (filtered.length > 0) {
                const record: PersistedResult = {
                    promptId,
                    createdAt: Date.now(),
                    status,
                    errorData,
                    items: filtered
                };
                await saveResult(record);
            }
        } catch (e) {
            // best-effort persistence; ignore failures
            console.error("Persist outputs failed:", e);
        }

        // Optional: auto-download on success if enabled
        if (autoDownload && resultOutputs.length > 0) {
            for (const o of resultOutputs) {
                const link = document.createElement('a');
                link.href = o.url;
                const name = o.file instanceof S3FilesData
                    ? (o.file.filename || o.url.split('/').pop() || "output")
                    : ((o.file as File).name || "output");
                link.download = name;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        }
    }, [setLoading, sendNotification, autoDownload]);

    useEffect(() => {
        if (workflowsCompleted.length === 0) {
            return;
        }
        const addWorkflows = async () => {
            for (const w of workflowsCompleted) {
                const outputs = w.outputs || [];
                await onSetResults({ promptId: w.promptId, outputs, errorData: w.errorData, status: w.status });
            };
        }
        addWorkflows();

    }, [workflowsCompleted, onSetResults]);

    // Rehydrate from IndexedDB on load (no auto-download)
    useEffect(() => {
        let cancelled = false;
        const rehydrate = async () => {
            try {
                const persisted = await loadAllResults();
                if (cancelled) return;
                const restored: IResults = {};
                for (const r of persisted) {
                    const outputs: { file: File, url: string }[] = [];
                    for (const it of r.items) {
                        const f = new File([it.blob], it.filename, { type: it.contentType, lastModified: Date.now() });
                        const url = URL.createObjectURL(f);
                        outputs.push({ file: f, url });
                    }
                    if (outputs.length > 0) {
                        restored[r.promptId] = {
                            status: r.status,
                            outputs,
                            errorData: r.errorData
                        };
                    }
                }
                if (Object.keys(restored).length > 0) {
                    setResults((prev) => ({ ...restored, ...prev }));
                }
            } catch (e) {
                // ignore rehydrate failures
                console.error("Rehydrate failed:", e);
            }
            // Continue pending run if exists
            try {
                if (typeof window !== "undefined") {
                    const pendingRunId = window.localStorage.getItem("vc:pendingRunId");
                    const pendingAtStr = window.localStorage.getItem("vc:pendingRunAt");
                    const pendingAt = pendingAtStr ? parseInt(pendingAtStr, 10) : Date.now();
                    const now = Date.now();
                    const maxStaleMs = 5 * 60 * 1000; // 5 minutes
                    if (pendingRunId && (now - pendingAt) <= maxStaleMs) {
                        setLoading(true);
                        // Poll status and fetch files, then onSetResults
                        let unreachableCount = 0;
                        const UNREACHABLE_MAX = 5;
                        const poll = async (): Promise<void> => {
                            const res = await fetch(`/api/comfy/status?runId=${encodeURIComponent(pendingRunId)}`);
                            if (!res.ok) {
                                if (res.status === 404) {
                                    // Run likely cleaned up or never existed; stop waiting
                                    try {
                                        window.localStorage.removeItem("vc:pendingRunId");
                                        window.localStorage.removeItem("vc:pendingRunAt");
                                    } catch { /* ignore */ }
                                    setLoading(false);
                                    return;
                                }
                                await new Promise(r => setTimeout(r, 2000));
                                return poll();
                            }
                            const meta = await res.json() as {
                                status: string;
                                outputs?: Array<{ filename: string; contentType: string; size: number }>;
                                error?: string;
                                comfy?: { reachable: boolean; queue: number; running: number; probe?: { type?: string } };
                            };
                            if (meta.status === "error") {
                                setLoading(false);
                                return;
                            }
                            if (meta.status !== "completed") {
                                const reachable = !!meta.comfy?.reachable;
                                const probeType = meta.comfy?.probe?.type || "";
                                if (!reachable && probeType !== "timeout") {
                                    unreachableCount += 1;
                                    if (unreachableCount >= UNREACHABLE_MAX) {
                                        try {
                                            window.localStorage.removeItem("vc:pendingRunId");
                                            window.localStorage.removeItem("vc:pendingRunAt");
                                        } catch { /* ignore */ }
                                        setLoading(false);
                                        return;
                                    }
                                } else {
                                    unreachableCount = 0;
                                }
                                await new Promise(r => setTimeout(r, 2000));
                                return poll();
                            }
                            const outs = meta.outputs || [];
                            const files: File[] = [];
                            for (const o of outs) {
                                try {
                                    const fRes = await fetch(`/api/comfy/file?runId=${encodeURIComponent(pendingRunId)}&name=${encodeURIComponent(o.filename)}`);
                                    if (!fRes.ok) continue;
                                    const blob = await fRes.blob();
                                    const f = new File([blob], o.filename, { type: o.contentType || blob.type || "application/octet-stream", lastModified: Date.now() });
                                    files.push(f);
                                } catch { /* ignore */ }
                            }
                            try {
                                window.localStorage.removeItem("vc:pendingRunId");
                                window.localStorage.removeItem("vc:pendingRunAt");
                            } catch { /* ignore */ }
                            await onSetResults({ promptId: pendingRunId, outputs: files, status: "completed" });
                            setLoading(false);
                        };
                        await poll();
                    } else if (pendingRunId) {
                        // Stale pending, clear it
                        try {
                            window.localStorage.removeItem("vc:pendingRunId");
                            window.localStorage.removeItem("vc:pendingRunAt");
                        } catch { /* ignore */ }
                        setLoading(false);
                    }
                }
            } catch { /* ignore */ }
        };
        rehydrate();
        return () => {
            cancelled = true;
        };
    }, [onSetResults, setLoading]);


    function onSubmit(data: IViewComfyWorkflow) {
        const inputs: { key: string, value: unknown }[] = [];

        for (const dataInputs of data.inputs) {
            for (const input of dataInputs.inputs) {
                inputs.push({ key: input.key, value: input.value });
            }
        }

        for (const advancedInput of data.advancedInputs) {
            for (const input of advancedInput.inputs) {
                inputs.push({ key: input.key, value: input.value });
            }
        }

        const generationData = {
            inputs: inputs,
            textOutputEnabled: data.textOutputEnabled ?? false
        };

        for (const input of generationData.inputs) {
            if (constants.SEED_LIKE_INPUT_VALUES.some(str => input.key.includes(str)) && input.value === Number.MIN_VALUE) {
                const newSeed = getComfyUIRandomSeed();
                input.value = newSeed;
            }
        };

        setTextOutputEnabled(data.textOutputEnabled ?? false);
        setShowOutputFileName(data.showOutputFileName ?? false);

        const doPostParams = {
            viewComfy: generationData,
            workflow: viewComfyState.currentViewComfy?.workflowApiJSON,
            viewcomfyEndpoint: viewComfyState.currentViewComfy?.viewComfyJSON.viewcomfyEndpoint ?? "",
            onSuccess: (params: { promptId: string, outputs: File[] }) => {
                onSetResults({ ...params });
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
            }, onError: (error: any) => {
                const errorDialog = apiErrorHandler.apiErrorToDialog(error);
                setErrorAlertDialog({
                    open: true,
                    errorTitle: errorDialog.title,
                    errorDescription: <> {errorDialog.description} </>,
                    onClose: () => {
                        setErrorAlertDialog({ open: false, errorTitle: undefined, errorDescription: <></>, onClose: () => { } });
                    }
                });
            }
        }

        doPost(doPostParams);
    }

    useEffect(() => {
        return () => {
            for (const generation of Object.values(results)) {
                for (const output of generation.outputs) {
                    URL.revokeObjectURL(output.url);
                }
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onSelectChange = (data: IViewComfy) => {
        return viewComfyStateDispatcher({
            type: ActionType.UPDATE_CURRENT_VIEW_COMFY,
            payload: { ...data }
        });
    }

    const onShowErrorDialog = (error: string) => {
        setErrorAlertDialog({
            open: true,
            errorTitle: "Error",
            errorDescription: <> {error} </>,
            onClose: () => {
                setErrorAlertDialog({ open: false, errorTitle: undefined, errorDescription: <></>, onClose: () => { } });
            }
        });
    }

    if (!viewComfyState.currentViewComfy) {
        return <>
            <div className="flex flex-col h-screen">
                <ErrorAlertDialog open={errorAlertDialog.open} errorTitle={errorAlertDialog.errorTitle} errorDescription={errorAlertDialog.errorDescription} onClose={errorAlertDialog.onClose} />
            </div>
        </>;
    }

    return (
        <>
            <div className="flex flex-col h-full">
                <div className="md:grid md:grid-cols-2">
                    <div>
                        <Header title={""} />
                    </div>
                    <div className="hidden pr-4 md:flex md:items-center md:justify-end gap-2">
                        <ComparisonButton />
                        <ComparisonDialog />

                        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
                            <DialogTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="gap-1.5 text-sm"
                                >
                                    <Settings className="h-4 w-4" />
                                    Downloads
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-md">
                                <div className="flex flex-col gap-4">
                                    <div className="flex items-center gap-3">
                                        <Checkbox
                                            id="auto-download"
                                            checked={autoDownload}
                                            onCheckedChange={(v) => setAutoDownload(!!v)}
                                        />
                                        <Label htmlFor="auto-download">Auto-download results on success</Label>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Button
                                            variant="outline"
                                            onClick={async () => {
                                                try {
                                                    if (typeof window !== "undefined") {
                                                        const rid = window.localStorage.getItem("vc:pendingRunId");
                                                        if (rid) {
                                                            await fetch(`/api/comfy/cancel?runId=${encodeURIComponent(rid)}`, { method: "POST" });
                                                            window.localStorage.removeItem("vc:pendingRunId");
                                                            window.localStorage.removeItem("vc:pendingRunAt");
                                                        }
                                                    }
                                                } catch { /* ignore */ }
                                                setLoading(false);
                                            }}
                                        >
                                            Cancel Pending
                                        </Button>
                                        <span className="text-xs text-muted-foreground">Stop waiting current pending run</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <Button
                                            variant="outline"
                                            onClick={async () => {
                                                // Revoke in-memory object URLs and clear state + IndexedDB
                                                for (const generation of Object.values(results)) {
                                                    for (const output of generation.outputs) {
                                                        try { URL.revokeObjectURL(output.url); } catch { /* ignore */ }
                                                    }
                                                }
                                                setResults({});
                                                try { await clearAll(); } catch { /* ignore */ }
                                                setSettingsOpen(false);
                                            }}
                                        >
                                            Clear History
                                        </Button>
                                        <span className="text-xs text-muted-foreground">Remove locally stored outputs</span>
                                    </div>
                                </div>
                            </DialogContent>
                        </Dialog>

                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setHistorySidebarOpen(value => !value)}
                        >
                            <History className="h-4 w-4" />
                            History
                        </Button>
                    </div>
                </div>
                <div className="md:hidden w-full flex pl-4 gap-x-2">
                    <WorkflowSwitcher viewComfys={viewComfyState.viewComfys} currentViewComfy={viewComfyState.currentViewComfy} onSelectChange={onSelectChange} />
                    <Drawer>
                        <DrawerTrigger asChild>
                            <Button variant="ghost" size="icon" className="md:hidden self-bottom w-[85px] gap-1">
                                <Settings className="size-4" />
                                Settings
                            </Button>
                        </DrawerTrigger>
                        <DrawerContent className="max-h-[80vh] gap-4 px-4 h-full">
                            <PlaygroundForm viewComfyJSON={viewComfyState.currentViewComfy?.viewComfyJSON} onSubmit={onSubmit} loading={loading} />
                            <div className="mt-4 border-t pt-4">
                                <div className="text-sm font-medium mb-2">Downloads & History</div>
                                <div className="flex items-center gap-3 mb-3">
                                    <Checkbox
                                        id="auto-download-mobile"
                                        checked={autoDownload}
                                        onCheckedChange={(v) => setAutoDownload(!!v)}
                                    />
                                    <Label htmlFor="auto-download-mobile">Auto-download results on success</Label>
                                </div>
                                <Button
                                    variant="outline"
                                    className="mb-3"
                                    onClick={async () => {
                                        try {
                                            if (typeof window !== "undefined") {
                                                const rid = window.localStorage.getItem("vc:pendingRunId");
                                                if (rid) {
                                                    await fetch(`/api/comfy/cancel?runId=${encodeURIComponent(rid)}`, { method: "POST" });
                                                    window.localStorage.removeItem("vc:pendingRunId");
                                                    window.localStorage.removeItem("vc:pendingRunAt");
                                                }
                                            }
                                        } catch { /* ignore */ }
                                        setLoading(false);
                                    }}
                                >
                                    Cancel Pending
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={async () => {
                                        for (const generation of Object.values(results)) {
                                            for (const output of generation.outputs) {
                                                try { URL.revokeObjectURL(output.url); } catch { /* ignore */ }
                                            }
                                        }
                                        setResults({});
                                        try { await clearAll(); } catch { /* ignore */ }
                                    }}
                                >
                                    Clear History
                                </Button>
                            </div>
                        </DrawerContent>
                    </Drawer>
                </div>
                <main className="grid overflow-hidden flex-1 gap-4 p-2 md:grid-cols-2 lg:grid-cols-3">
                    <div className="relative hidden flex-col items-start gap-8 md:flex overflow-hidden">
                        {viewComfyState.viewComfys.length > 0 && viewComfyState.currentViewComfy && (
                            <div className="px-3 w-full">
                                <WorkflowSwitcher viewComfys={viewComfyState.viewComfys} currentViewComfy={viewComfyState.currentViewComfy} onSelectChange={onSelectChange} />
                            </div>
                        )}
                        {viewComfyState.currentViewComfy && <PlaygroundForm viewComfyJSON={viewComfyState.currentViewComfy?.viewComfyJSON} onSubmit={onSubmit} loading={loading} />}
                    </div>
                    <div className="relative flex h-full min-h-[50vh] rounded-xl bg-muted/50 p-1 lg:col-span-2">
                        <ScrollArea className="relative flex h-full w-full flex-1 flex-col">
                            {(Object.keys(results).length === 0) && runningWorkflows.length === 0 && !loading && (
                                <>  <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-full">
                                    <PreviewOutputsImageGallery viewComfyJSON={viewComfyState.currentViewComfy?.viewComfyJSON} />
                                </div>
                                    <Badge variant="outline" className="absolute right-3 top-3">
                                        Output preview
                                    </Badge>
                                </>
                            )}
                            {(Object.keys(results).length > 0) && (
                                <div className="absolute right-3 top-3 flex gap-2 items-center">
                                    <Badge variant="outline">Output</Badge>
                                    {(loading || runningWorkflows.length > 0) && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={async () => {
                                                try {
                                                    if (typeof window !== "undefined") {
                                                        const rid = window.localStorage.getItem("vc:pendingRunId");
                                                        if (rid) {
                                                            await fetch(`/api/comfy/cancel?runId=${encodeURIComponent(rid)}`, { method: "POST" });
                                                        }
                                                        window.localStorage.removeItem("vc:pendingRunId");
                                                        window.localStorage.removeItem("vc:pendingRunAt");
                                                    }
                                                } catch { /* ignore */ }
                                                setLoading(false);
                                            }}
                                        >
                                            Cancel
                                        </Button>
                                    )}
                                </div>
                            )}
                            {(Object.keys(results).length === 0 && (loading || runningWorkflows.length > 0)) && (
                                <div className="absolute right-3 top-3 flex gap-2 items-center">
                                    <Badge variant="outline">Generating</Badge>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={async () => {
                                            try {
                                                if (typeof window !== "undefined") {
                                                    const rid = window.localStorage.getItem("vc:pendingRunId");
                                                    if (rid) {
                                                        await fetch(`/api/comfy/cancel?runId=${encodeURIComponent(rid)}`, { method: "POST" });
                                                    }
                                                    window.localStorage.removeItem("vc:pendingRunId");
                                                    window.localStorage.removeItem("vc:pendingRunAt");
                                                }
                                            } catch { /* ignore */ }
                                            setLoading(false);
                                        }}
                                    >
                                        Cancel
                                    </Button>
                                </div>
                            )}
                            <div className="flex-1 h-full p-4 flex overflow-y-auto">
                                <div className="flex flex-col w-full h-full">
                                    <Generating
                                        loading={loading}
                                        runningWorkflows={runningWorkflows}
                                        queueInfo={queueInfo}
                                        onCancel={async () => {
                                            try {
                                                if (typeof window !== "undefined") {
                                                    const rid = window.localStorage.getItem("vc:pendingRunId");
                                                    if (rid) {
                                                        await fetch(`/api/comfy/cancel?runId=${encodeURIComponent(rid)}`, { method: "POST" });
                                                    }
                                                    window.localStorage.removeItem("vc:pendingRunId");
                                                    window.localStorage.removeItem("vc:pendingRunAt");
                                                }
                                            } catch { /* ignore */ }
                                            setLoading(false);
                                        }}
                                    />
                                    {Object.entries(results).map(([promptId, generation], index, array) => (
                                        <div className="flex flex-col gap-4 w-full h-full" key={promptId}>
                                            <div className="flex flex-wrap w-full h-full gap-4 pt-4" key={promptId}>
                                                {generation.status && generation.status === "error" &&
                                                    <GenerationError
                                                        generation={generation}
                                                        onShowErrorDialog={onShowErrorDialog}
                                                        promptId={promptId}

                                                    />
                                                }
                                                {!(generation.status && generation.status === "error") && generation.outputs.map((output) => (
                                                    <Fragment key={output.url}>
                                                        <OutputRenderer
                                                            output={output}
                                                            showOutputFileName={showOutputFileName}
                                                            textOutputEnabled={textOutputEnabled}
                                                        />
                                                    </Fragment>
                                                ))}
                                            </div>
                                            <hr className={
                                                `w-full py-4 
                                            ${index !== array.length - 1 ? 'border-gray-300' : 'border-transparent'}
                                            `
                                            }
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </ScrollArea>
                        <HistorySidebar open={historySidebarOpen} setOpen={setHistorySidebarOpen} />
                    </div>
                </main>
                <ErrorAlertDialog open={errorAlertDialog.open} errorTitle={errorAlertDialog.errorTitle} errorDescription={errorAlertDialog.errorDescription} onClose={errorAlertDialog.onClose} />
            </div>
        </>
    )
}

export default function PlaygroundPage() {
    const userManagement = process.env.NEXT_PUBLIC_USER_MANAGEMENT === "true";

    const content = !userManagement ? <PlaygroundWithoutAuth /> : (
        <UserContentWrapper>
            {(userId) => <PlaygroundWithAuth userId={userId} />}
        </UserContentWrapper>
    );

    return content;
}

export function ImageDialog({ output, showOutputFileName }: { output: { file: File | S3FilesData, url: string }, showOutputFileName: boolean }) {
    const backgroundColor = "black";
    const scaleUp = false;
    const zoomFactor = 8;

    const [container, setContainer] = useState<HTMLDivElement | null>(null);

    const [containerWidth, setContainerWidth] = useState<number>(0);
    const [containerHeight, setContainerHeight] = useState<number>(0);

    const [imageNaturalWidth, setImageNaturalWidth] = useState<number>(0);
    const [imageNaturalHeight, setImageNaturalHeight] = useState<number>(0);

    const imageScale = useMemo((): number => {
        if (
            containerWidth === 0 ||
            containerHeight === 0 ||
            imageNaturalWidth === 0 ||
            imageNaturalHeight === 0
        )
            return 0;
        const scale = Math.min(
            containerWidth / imageNaturalWidth,
            containerHeight / imageNaturalHeight,
        );
        return scaleUp ? scale : Math.max(scale, 1);
    }, [
        scaleUp,
        containerWidth,
        containerHeight,
        imageNaturalWidth,
        imageNaturalHeight,
    ]);

    const handleResize = useCallback(() => {
        if (container !== null) {
            const rect = container.getBoundingClientRect();
            setContainerWidth(rect.width);
            setContainerHeight(rect.height);
        } else {
            setContainerWidth(0);
            setContainerHeight(0);
        }
    }, [container]);

    useEffect(() => {
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => {
            window.removeEventListener("resize", handleResize);
        };
    }, [handleResize]);

    const handleImageOnLoad = (image: HTMLImageElement) => {
        setImageNaturalWidth(image.naturalWidth);
        setImageNaturalHeight(image.naturalHeight);
    };

    useEffect(() => {
        const image = new Image();
        image.onload = () => handleImageOnLoad(image);
        image.src = output.url;
    }, [output]);


    return (
        <Dialog>
            <DialogTrigger asChild>
                <img
                    key={output.url}
                    src={output.url}
                    alt={`${output.url}`}
                    className={cn("w-full max-h-64 h-auto object-contain rounded-md transition-all hover:scale-105 hover:cursor-pointer")}
                />
            </DialogTrigger>
            {showOutputFileName && parseFileName(output.file instanceof S3FilesData ? output.file.filename : output.file.name)}
            <DialogContent className="max-w-fit max-h-[90vh] border-0 p-0 bg-transparent [&>button]:bg-background [&>button]:border [&>button]:border-border [&>button]:rounded-full [&>button]:p-1 [&>button]:shadow-md">
                <div
                    style={{
                        width: "100%",
                        height: "100%",
                        backgroundColor,
                        cursor: "zoom-in"
                    }}
                    ref={(el: HTMLDivElement | null) => setContainer(el)}
                >
                    <TransformWrapper
                        key={`${containerWidth}x${containerHeight}`}
                        initialScale={imageScale}
                        minScale={imageScale}
                        maxScale={imageScale * zoomFactor}
                        centerOnInit
                    >
                        <TransformComponent
                            wrapperStyle={{
                                width: "100%",
                                height: "100%",
                            }}
                        >
                            <img key={output.url}
                                src={output.url}
                                alt={`${output.url}`}
                                className="max-h-[85vh] w-auto object-contain rounded-md"
                            />
                        </TransformComponent>
                    </TransformWrapper>
                </div>
                <DialogFooter className="bg-transparent">
                    <Button className="w-full"
                        onClick={() => {
                            const link = document.createElement('a');
                            link.href = output.url;
                            link.download = `${output.url.split('/').pop()}`;
                            link.click();
                        }}
                    >Download</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export function VideoDialog({ output }: { output: IOutput }) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <AspectVideo
                    key={output.url}
                    src={output.url}
                    controls
                    wrapperClassName="hover:cursor-pointer"
                />
            </DialogTrigger>
            <DialogContent className="max-w-fit max-h-[90vh] border-0 p-0 bg-transparent [&>button]:bg-background [&>button]:border [&>button]:border-border [&>button]:rounded-full [&>button]:p-1 [&>button]:shadow-md">
                <video
                    key={output.url}
                    className="max-h-[85vh] w-auto object-contain rounded-md"
                    controls
                >
                    <source src={output.url} />
                </video>
            </DialogContent>
        </Dialog>
    )
}

export function AudioDialog({ output }: { output: IOutput }) {
    return (
        <Dialog>
            <DialogTrigger asChild>
                <audio src={output.url} controls />
            </DialogTrigger>
            <DialogContent className="max-w-fit max-h-[90vh] border-0 p-0 bg-transparent [&>button]:bg-background [&>button]:border [&>button]:border-border [&>button]:rounded-full [&>button]:p-1 [&>button]:shadow-md">
                <audio src={output.url} controls />
            </DialogContent>
        </Dialog>
    )
}

export function TextOutput({ output }: { output: IOutput }) {
    const [text, setText] = useState<string>("");

    useEffect(() => {
        if (output.file instanceof File) {
            output.file.text().then(setText);
        } else {
            const fetchText = async () => {
                try {
                    const response = await fetch(`/api/text-proxy?url=${encodeURIComponent(output.url)}`);
                    if (!response.ok) {
                        throw new Error(`Failed to fetch text: ${response.status}`);
                    }
                    const textData = await response.text();
                    setText(textData);
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
                } catch (e: any) {
                    setText("");
                }
            };

            fetchText();
        }
    }, [output.file, output.url]);

    const outputName = output.file instanceof S3FilesData ? output.file.filename : output.file.name;

    return (
        <div className="pt-4 w-full">
            <Textarea id={outputName} value={text} readOnly className="w-full" rows={5} />
        </div>
    )
}

export function FileOutput({ output }: { output: IOutput }) {
    const outputName = output.file instanceof S3FilesData ? output.file.filename : output.file.name;

    return (
        <div
            key={output.url}
            className="flex w-full items-center justify-center"
        >
            <Button onClick={() => {
                const link = document.createElement('a');
                link.href = output.url;
                link.download = outputName;
                link.click();
            }}>
                <Download className="h-4 w-4 mr-2" />
                {outputName}
            </Button>
        </div>
    )
}


function OutputRenderer({
    output,
    textOutputEnabled,
    showOutputFileName }:
    {
        output: IOutput,
        textOutputEnabled: boolean,
        showOutputFileName: boolean,
    }) {

    const getOutputComponent = () => {
        const contentType = output.file instanceof S3FilesData ? output.file.contentType : output.file.type;

        if (contentType.startsWith('image/') && contentType !== "image/vnd.adobe.photoshop") {
            return (
                <SelectableImage imageUrl={output.url}>
                    <ImageDialog output={output} showOutputFileName={showOutputFileName} />
                </SelectableImage>
            );
        } else if (contentType.startsWith('video/')) {
            return <VideoDialog output={output} />
        } else if (contentType.startsWith('audio/')) {
            return <AudioDialog output={output} />
        } else if (contentType.startsWith('text/')) {
            return null;
        } else {
            return <FileOutput output={output} />;
        }
    }

    const outputComponent = getOutputComponent();

    return (
        <>
            {outputComponent && (
                <div
                    key={output.url}
                    className="flex items-center justify-center sm:w-[calc(50%-2rem)] lg:w-[calc(33.333%-2rem)]"
                >
                    <BlurFade key={output.url} delay={0.25} inView className="flex items-center justify-center w-full h-full">
                        {outputComponent}
                    </BlurFade>
                </div>
            )}
            {
                ((output.file instanceof S3FilesData ? output.file.contentType : output.file.type).startsWith('text/') && textOutputEnabled) && (
                    <BlurFade key={`${output.url}-text`} delay={0.25} inView className="flex items-center justify-center w-full h-full">
                        <TextOutput output={output} />
                    </BlurFade>
                )
            }
        </>
    )
}


export function ImageCompareDialog({ image1, image2, onClose, isOpen }: { image1: string, image2: string, onClose: () => void, isOpen: boolean }) {
    const handleOpenChange = (open: boolean) => {
        if (!open) {
            onClose();
        }
    };
    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogContent className="max-w-fit max-h-[90vh] border-0 p-0 bg-transparent [&>button]:bg-background [&>button]:border [&>button]:border-border [&>button]:rounded-full [&>button]:p-1 [&>button]:shadow-md">
                <div className="inline-block">
                    <ImgComparisonSlider>
                        <img slot="first" alt="first image" src={image1} className="max-h-[85vh] w-auto object-contain" />
                        <img slot="second" alt="second image" src={image2} className="max-h-[85vh] w-auto object-contain" />
                    </ImgComparisonSlider>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function parseFileName(filename: string): string {

    if (filename.startsWith("__")) {
        return filename.substring(2,
            filename.lastIndexOf("__")
        );
    } else {
        return filename;
    }
}

const Generating = (props: {
    runningWorkflows: IWorkflowHistoryModel[],
    loading: boolean,
    queueInfo?: { reachable: boolean, queue: number, running: number, position: number } | null,
    onCancel: () => Promise<void> | void,
}) => {
    const { currentLog } = useSocket();
    const { runningWorkflows, loading, onCancel, queueInfo } = props;
    const isRunningState = queueInfo && (queueInfo.state === "running" || (queueInfo.running > 0 && queueInfo.queue === 0));

    if (runningWorkflows.length > 0) {
        return runningWorkflows.map((w) => (
            (<div key={w.promptId} className="flex flex-col gap-4 w-full">
                <div className="flex flex-wrap w-full gap-4 pt-4">
                    <div key={`loading-placeholder`} className="flex items-center justify-center sm:w-[calc(50%-2rem)] lg:w-[calc(33.333%-2rem)]">
                        <BlurFade delay={0.25} inView className="flex items-center justify-center w-full h-full">
                            <div className="w-full h-64 rounded-md bg-muted animate-pulse flex items-center justify-center">
                                <div className="flex flex-col items-center gap-2">
                                    <div className="w-8 h-8 rounded-full bg-muted-foreground/20 animate-pulse"></div>
                                    <span className="text-sm text-muted-foreground animate-pulse">
                                        {isRunningState ? "执行中" : "排队中"}
                                    </span>
                                    {queueInfo && (
                                        <span className="text-xs text-muted-foreground">
                                            {queueInfo.reachable
                                                ? (isRunningState
                                                    ? `任务执行中（#${queueInfo.position || 1}），请稍候`
                                                    : (queueInfo.queue > 0
                                                        ? `前方有 ${queueInfo.queue} 个任务，当前排队 #${queueInfo.position}`
                                                        : `任务排队中，当前排队 #${queueInfo.position}`))
                                                : `无法连接 ComfyUI，等待服务恢复…`}
                                            {queueInfo.promptId && (
                                                <>
                                                    <br />
                                                    id: {queueInfo.promptId.slice(0, 8)}…
                                                </>
                                            )}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </BlurFade>
                    </div>
                </div>
                <div className="flex flex-col gap-2">
                    <div className="text-xs text-muted-foreground">
                        {currentLog && currentLog[w.promptId] && (
                            currentLog[w.promptId]
                        )}
                        {(!currentLog || !currentLog[w.promptId]) && (
                            "Prompt Scheduled"
                        )}
                    </div>
                    <div>
                        <Button variant="outline" size="sm" onClick={() => onCancel()}>
                            Cancel
                        </Button>
                    </div>
                </div>
                <hr className="w-full py-4 border-gray-300" />
            </div>)
        ))
    } else if (loading) {
        return (<div className="flex flex-col gap-4 w-full">
            <div className="flex flex-wrap w-full gap-4 pt-4">
                <div key={`loading-placeholder`} className="flex items-center justify-center sm:w-[calc(50%-2rem)] lg:w-[calc(33.333%-2rem)]">
                    <BlurFade delay={0.25} inView className="flex items-center justify-center w-full h-full">
                        <div className="w-full h-64 rounded-md bg-muted animate-pulse flex items-center justify-center">
                            <div className="flex flex-col items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-muted-foreground/20 animate-pulse"></div>
                                <span className="text-sm text-muted-foreground animate-pulse">
                                    {isRunningState ? "执行中" : "排队中"}
                                </span>
                                {queueInfo && (
                                    <span className="text-xs text-muted-foreground">
                                        {queueInfo.reachable
                                            ? (isRunningState
                                                ? `任务执行中（#${queueInfo.position || 1}），请稍候`
                                                : (queueInfo.queue > 0
                                                    ? `前方有 ${queueInfo.queue} 个任务，当前排队 #${queueInfo.position}`
                                                    : `任务排队中，当前排队 #${queueInfo.position}`))
                                            : `无法连接 ComfyUI，等待服务恢复…`}
                                        {queueInfo.promptId && (
                                            <>
                                                <br />
                                                id: {queueInfo.promptId.slice(0, 8)}…
                                            </>
                                        )}
                                    </span>
                                )}
                            </div>
                        </div>
                    </BlurFade>
                </div>
            </div>
            <div>
                <Button variant="outline" size="sm" onClick={() => onCancel()}>
                    Cancel
                </Button>
            </div>
            <hr className="w-full py-4 border-gray-300" />
        </div>)
    } else {
        return null
    }
}

const GenerationError = (params: {
    generation: IGeneration,
    promptId: string,
    onShowErrorDialog: (error: string) => void,
}) => {
    const { generation, promptId, onShowErrorDialog } = params;

    const getErrorMessage = (gen: IGeneration): string => {
        return gen.errorData || "Something went wrong running your workflow";
    }

    return (
        <div key={promptId} className="flex flex-col gap-4 w-full">
            <div className="flex flex-wrap w-full gap-4 pt-4">
                <div key={`${promptId}-loading-placeholder`} className="flex items-center justify-center sm:w-[calc(50%-2rem)] lg:w-[calc(33.333%-2rem)]">
                    <BlurFade delay={0.25} inView className="flex items-center justify-center w-full h-full">
                        <div className="w-full h-64 rounded-md bg-muted flex items-center justify-center">
                            <div className="flex flex-col items-center gap-2">
                                {/* <div className="w-8 h-8 rounded-full bg-muted-foreground/20"></div> */}
                                <CircleX color="#ff0000" />

                                <span className="text-sm text-muted-foreground">
                                    <Button
                                        variant={"outline"}
                                        onClick={() => onShowErrorDialog(getErrorMessage(generation))}>
                                        Show Error
                                    </Button>
                                </span>
                            </div>
                        </div>
                    </BlurFade>
                </div>
            </div>
            {/* <hr className="w-full py-4 border-gray-300" /> */}
        </div>
    )
}
