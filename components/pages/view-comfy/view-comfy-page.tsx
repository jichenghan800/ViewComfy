import { Header } from '@/components/header';
import { Button } from '@/components/ui/button';
import { Dropzone } from '@/components/ui/dropzone';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import ViewComfyFormEditor from '@/components/pages/view-comfy/view-comfy-form-editor';
import { workflowAPItoViewComfy } from '@/lib/workflow-api-parser';
import { Trash2 } from 'lucide-react';
import React, { useState, useEffect } from 'react';
import JsonView from 'react18-json-view'
import 'react18-json-view/src/style.css'
import { ActionType, type IViewComfy, type IViewComfyBase, type IViewComfyJSON, useViewComfy } from '@/app/providers/view-comfy-provider';
import { Label } from '@/components/ui/label';
import { ErrorAlertDialog } from '@/components/ui/error-alert-dialog';
import WorkflowSwitcher from '@/components/workflow-switchter';
import { Input } from '@/components/ui/input';
import { RestoredWorkflowNotification } from '@/components/ui/restored-workflow-notification';

// Removed filename/type gating: accept any JSON and try to parse as view_comfy or workflow API.



export default function ViewComfyPage() {

    const [file, setFile] = useState<File | null>(null);
    const [skipPendingDrop, setSkipPendingDrop] = useState(false);
    const { viewComfyState, viewComfyStateDispatcher, wasRestoredFromPersistence, setWasRestoredFromPersistence, setSuppressPersistence } = useViewComfy();
    const [errorDialog, setErrorDialog] = useState<{ open: boolean, error: Error | undefined }>({ open: false, error: undefined });
    const [viewJSON] = useState<boolean>(false);
    const [showRestoredNotification, setShowRestoredNotification] = useState<boolean>(false);

    const [appTitle, setAppTitle] = useState<string>(viewComfyState.appTitle || "");
    const [appImg, setAppImg] = useState<string>(viewComfyState.appImg || "");
    const [appImgError, setAppImgError] = useState<string | undefined>(undefined);

    const handleOnBlur = (inputBlur: "appTitle" | "appImg") => {
        if (inputBlur === "appTitle") {
            viewComfyStateDispatcher({ type: ActionType.SET_APP_TITLE, payload: appTitle });
        } else if (inputBlur === "appImg") {
            setAppImgError(undefined);
            if (!appImg) {
                viewComfyStateDispatcher({ type: ActionType.SET_APP_IMG, payload: "" });
            } else {
                try {
                    new URL(appImg);
                    viewComfyStateDispatcher({ type: ActionType.SET_APP_IMG, payload: appImg });
                } catch (error) {
                    console.error('Error parsing image URL:', error);
                    setAppImgError("Invalid image URL");
                }
            }
        }
    }

    useEffect(() => {
        setAppTitle(viewComfyState.appTitle || "");
    }, [viewComfyState.appTitle]);

    useEffect(() => {
        setAppImg(viewComfyState.appImg || "");
    }, [viewComfyState.appImg]);

    // Show notification when workflows are restored from persistence
    useEffect(() => {
        if (wasRestoredFromPersistence && viewComfyState.viewComfys.length > 0) {
            setShowRestoredNotification(true);
            // Reset the flag so notification doesn't show again
            setWasRestoredFromPersistence(false);
        }
    }, [wasRestoredFromPersistence, viewComfyState.viewComfys.length, setWasRestoredFromPersistence]); // Depend on restoration flag

    // Prevent browser default navigation on file drop anywhere,
    // and accept any *.json by piping to local setFile
    useEffect(() => {
        const onDragOver = (e: DragEvent) => {
            if (!e.dataTransfer) return;
            const hasFiles = Array.from(e.dataTransfer.types || []).includes("Files");
            if (!hasFiles) return;
            // Only block default navigation for JSON so other dropzones (e.g., image uploads) keep working
            const first = e.dataTransfer.files?.[0];
            const isJson = first && (first.type === "application/json" || first.name.toLowerCase().endsWith(".json"));
            if (isJson) {
                e.preventDefault();
            }
        };
        const onDrop = (e: DragEvent) => {
            if (skipPendingDrop || !e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) {
                return;
            }
            const f = e.dataTransfer.files[0];
            const isJson = f && (f.type === "application/json" || f.name.toLowerCase().endsWith(".json"));
            if (!isJson) {
                // Let non-JSON drops reach nested dropzones (e.g., image upload) without interruption
                return;
            }
            e.preventDefault();
            setFile(f);
        };
        window.addEventListener("dragover", onDragOver, { capture: true });
        window.addEventListener("drop", onDrop, { capture: true });
        document.addEventListener("dragover", onDragOver, { capture: true });
        document.addEventListener("drop", onDrop, { capture: true });
        return () => {
            window.removeEventListener("dragover", onDragOver, { capture: true } as EventListenerOptions);
            window.removeEventListener("drop", onDrop, { capture: true } as EventListenerOptions);
            document.removeEventListener("dragover", onDragOver, { capture: true } as EventListenerOptions);
            document.removeEventListener("drop", onDrop, { capture: true } as EventListenerOptions);
        };
    }, [skipPendingDrop]);

    // Pick up globally dropped JSON (stashed in sessionStorage by GlobalDndGuard)
    useEffect(() => {
        try {
            if (typeof window !== "undefined") {
                const pending = sessionStorage.getItem("vc:pendingJSON");
                const name = sessionStorage.getItem("vc:pendingJSONName") || "workflow.json";
                if (pending && !skipPendingDrop) {
                    const f = new File([pending], name, { type: "application/json", lastModified: Date.now() });
                    setFile(f);
                    sessionStorage.removeItem("vc:pendingJSON");
                    sessionStorage.removeItem("vc:pendingJSONName");
                } else if (pending && skipPendingDrop) {
                    sessionStorage.removeItem("vc:pendingJSON");
                    sessionStorage.removeItem("vc:pendingJSONName");
                }
            }
        } catch { /* ignore */ }
        const onPend = (e: Event) => {
            try {
                if (skipPendingDrop) return;
                const anyEv = e as CustomEvent<{ name: string, text: string }>;
                const text = anyEv?.detail?.text;
                const name = anyEv?.detail?.name || "workflow.json";
                if (text) {
                    const f = new File([text], name, { type: "application/json", lastModified: Date.now() });
                    setFile(f);
                }
            } catch { /* ignore */ }
        };
        if (typeof window !== "undefined") {
            window.addEventListener("vc:pending-json", onPend as EventListener);
        }
        return () => {
            if (typeof window !== "undefined") {
                window.removeEventListener("vc:pending-json", onPend as EventListener);
            }
        };
    }, [skipPendingDrop]);

    // reset skip flag shortly after Add Workflow to allow real drops
    useEffect(() => {
        if (!skipPendingDrop) return;
        const t = setTimeout(() => {
            setSkipPendingDrop(false);
            setSuppressPersistence(false);
        }, 800);
        return () => clearTimeout(t);
    }, [skipPendingDrop, setSuppressPersistence]);

    useEffect(() => {
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const content = e.target?.result as string;
                    const parsed = JSON.parse(content);
                    if (parsed.file_type === "view_comfy") {
                        const payload = {
                            ...(parsed as IViewComfyJSON),
                            workflows: (parsed as IViewComfyJSON).workflows.map(workflow => ({
                                ...workflow,
                                source: "local"
                            }))
                        };
                        viewComfyStateDispatcher({
                            type: ActionType.INIT_VIEW_COMFY,
                            payload
                        });
                    } else {
                        viewComfyStateDispatcher({
                            type: ActionType.SET_VIEW_COMFY_DRAFT,
                            payload: { viewComfyJSON: workflowAPItoViewComfy(parsed), workflowApiJSON: parsed, file, source: "local" }
                        });
                    }
                    setSuppressPersistence(false);
                } catch (error) {
                    console.error('Error parsing JSON:', error);
                    setErrorDialog({ open: true, error: error as Error });
                    viewComfyStateDispatcher({
                        type: ActionType.SET_VIEW_COMFY_DRAFT,
                        payload: undefined
                    });
                    setSuppressPersistence(false);
                } finally {
                    setFile(null);
                }
            };
            reader.readAsText(file);
        }
    }, [file, viewComfyStateDispatcher, setSuppressPersistence]);


    const getDropZoneText = () => {
        if (viewComfyState.viewComfyDraft?.viewComfyJSON) {
            return <div className="text-muted-foreground text-lg">
                Drag and drop your <b>JSON</b> to start
            </div>
        }
        return <div className="text-muted-foreground text-lg">
            Drag and drop your <b>JSON</b> to start
        </div>
    }

    const showDeleteWorkflowButton = () => {
        return viewComfyState.currentViewComfy;
    }

    const deleteViewComfyJSON = () => {
        if (viewComfyState.currentViewComfy) {
            viewComfyStateDispatcher({
                type: ActionType.REMOVE_VIEW_COMFY,
                payload: viewComfyState.currentViewComfy,
            });
            setSuppressPersistence(false);
        }
    }

    const showDropZone = () => {
        return !viewComfyState.viewComfyDraft
    }

    const getOnSubmit = (data: IViewComfyBase) => {
        if (viewComfyState.currentViewComfy) {
            viewComfyStateDispatcher({
                type: ActionType.UPDATE_VIEW_COMFY,
                payload: {
                    id: viewComfyState.currentViewComfy.viewComfyJSON
                        .id,
                    viewComfy: {
                        viewComfyJSON: {
                            ...data,
                            id: viewComfyState.currentViewComfy
                                .viewComfyJSON.id,
                        },
                        file: viewComfyState.viewComfyDraft?.file,
                        workflowApiJSON:
                            viewComfyState.viewComfyDraft
                                ?.workflowApiJSON,
                    },
                },
            });
        } else {
            if (data.title === "") {
                data.title = `My Awesome Workflow ${viewComfyState.viewComfys.length + 1}`;
            }

            viewComfyStateDispatcher({
                type: ActionType.ADD_VIEW_COMFY,
                payload: { viewComfyJSON: { ...data, id: Math.random().toString(16).slice(2) }, file: viewComfyState.viewComfyDraft?.file, workflowApiJSON: viewComfyState.viewComfyDraft?.workflowApiJSON }
            });
        }
    }

    const onSelectChange = (data: IViewComfy) => {
        return viewComfyStateDispatcher({
            type: ActionType.UPDATE_CURRENT_VIEW_COMFY,
            payload: { ...data }
        });
    }

    const addWorkflowOnClick = () => {
        setSuppressPersistence(true);
        setSkipPendingDrop(true);
        setFile(null);
        sessionStorage.removeItem("vc:pendingJSON");
        sessionStorage.removeItem("vc:pendingJSONName");
        return viewComfyStateDispatcher({
            type: ActionType.RESET_CURRENT_AND_DRAFT_VIEW_COMFY,
            payload: undefined
        });
    }

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <Header title="Editor">
            </Header>
            <main className="flex-1 overflow-hidden p-2">
                {showDropZone() && (
                    <div className="flex flex-col w-full h-full overflow-hidden">
                        <div className="w-full mt-10 sm:w-1/2 sm:h-1/2 mx-auto">
                            <Dropzone
                                onChange={setFile}
                                fileExtensions={[".json", "application/json"]}
                                className="custom-dropzone w-full h-full"
                                inputPlaceholder={getDropZoneText()}
                            />
                        </div>
                    </div>
                )}

                {!showDropZone() && (
                    <>
                        {viewComfyState.viewComfyDraft?.viewComfyJSON && (
                            <div className="flex flex-col w-full h-full overflow-hidden">
                                {(viewComfyState.viewComfys.length > 0 && viewComfyState.currentViewComfy) && (
                                    <div className="w-full flex flex-wrap items-center gap-4 mb-4 pl-1">
                                        <div className="w-1/2 flex">
                                            <div className="w-full flex gap-4">
                                                <div className="grid w-1/2 items-center gap-1.5">
                                                    <Label htmlFor="appTitle">App Title</Label>
                                                    <Input id="appTitle" placeholder="ViewComfy" value={appTitle} onBlur={() => handleOnBlur("appTitle")} onChange={(e) => setAppTitle(e.target.value)} />
                                                </div>

                                                <div className="grid w-full items-center gap-1.5 pr-4">
                                                    <Label htmlFor="appImg">App Image URL</Label>
                                                    <Input id="appImg" placeholder="https://example.com/image.png" value={appImg} onBlur={() => handleOnBlur("appImg")} onChange={(e) => setAppImg(e.target.value)} />
                                                </div>
                                            </div>
                                            {appImgError && (
                                                <p className="text-sm font-medium text-red-500 mt-1">
                                                    {appImgError}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )}
                                <div className="w-full flex flex-wrap items-center gap-4 mb-4 ml-1">
                                    {(viewComfyState.viewComfys.length > 0 && viewComfyState.currentViewComfy) && (
                                        <div className="flex">
                                            <WorkflowSwitcher viewComfys={viewComfyState.viewComfys} currentViewComfy={viewComfyState.currentViewComfy} onSelectChange={onSelectChange} />
                                        </div>
                                    )}
                                    {showDeleteWorkflowButton() && (
                                        <div className="flex gap-2">
                                            <Button
                                                variant="destructive"
                                                onClick={deleteViewComfyJSON}
                                            >
                                                Delete Workflow
                                            </Button>
                                            <Button onClick={addWorkflowOnClick}>
                                                Add Workflow
                                            </Button>
                                        </div>
                                    )}
                                </div>
                                <div className="flex-1 overflow-hidden">
                                    <ViewComfyFormEditor onSubmit={getOnSubmit} viewComfyJSON={viewComfyState.viewComfyDraft?.viewComfyJSON} />
                                </div>
                            </div>
                        )}
                        {(viewJSON) && (
                            <div className="flex flex-col h-full overflow-hidden">
                                <JSONPreview />
                            </div>
                        )}
                    </>
                )}
            </main>
            <ErrorAlertDialog
                open={errorDialog.open}
                errorDescription={getErrorText(errorDialog.error)}
                onClose={() => setErrorDialog({ open: false, error: undefined })} />
            <RestoredWorkflowNotification
                show={showRestoredNotification}
                onDismiss={() => setShowRestoredNotification(false)}
                workflowCount={viewComfyState.viewComfys.length}
            />
        </div>
    )
}

function getErrorText(error: Error | undefined) {
    if (!error) {
        return <> </>
    }
    return <> An error occurred while parsing the JSON. Make sure the JSON is valid and matches either a ComfyUI API workflow or a ViewComfy JSON. <br /> <b> error details: </b> <br /> {error.message} </>

}


function JSONPreview() {
    const { viewComfyState, viewComfyStateDispatcher } = useViewComfy();
    const getFileInfo = () => {
        if (viewComfyState.viewComfyDraft?.file) {
            const fileSizeInKB = Math.round(viewComfyState.viewComfyDraft.file.size / 1024);
            return `Uploaded file: ${viewComfyState.viewComfyDraft.file.name} (${fileSizeInKB} KB)`;
        }
        return undefined;
    }

    const removeFileOnClick = () => {
        viewComfyStateDispatcher({
            type: ActionType.SET_VIEW_COMFY_DRAFT,
            payload: undefined
        });
    }



    return (
        <>
            {!viewComfyState.currentViewComfy && (
                <Button
                    variant="secondary"
                    className="border-2 border-dashed text-muted-foreground mb-4"
                    onClick={removeFileOnClick}
                >
                    <p className="text-muted-foreground mr-2">{getFileInfo()}</p>
                    <Trash2 className="size-5" />
                </Button>
            )}
            <div className="h-full hidden md:block">
                <Label className="mb-2">Workflow API JSON</Label>
                <ScrollArea className="flex-1 rounded-md border">
                    <JsonView src={viewComfyState.viewComfyDraft?.workflowApiJSON} collapsed={3} displaySize={3} editable={false} />
                    <ScrollBar orientation="horizontal" />
                </ScrollArea>
            </div>
        </>
    )
}
