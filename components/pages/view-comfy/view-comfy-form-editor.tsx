import React, { useEffect, useState } from 'react';
import 'react18-json-view/src/style.css'
import { ActionType, IViewComfyJSON, useViewComfy, type IViewComfyBase } from "@/app/providers/view-comfy-provider";
import { useForm, useFieldArray } from 'react-hook-form';
import { ViewComfyForm } from '@/components/view-comfy/view-comfy-form';
import { ToastAction } from "@/components/ui/toast"
import { useToast } from '@/hooks/use-toast';
import { CheckIcon } from 'lucide-react';
import { Button } from "@/components/ui/button";

interface ViewComfyFormEditorProps {
    onSubmit: (data: IViewComfyBase) => void;
    viewComfyJSON: IViewComfyBase;
}


export default function ViewComfyFormEditor({ onSubmit, viewComfyJSON }: ViewComfyFormEditorProps) {

    const { viewComfyState, viewComfyStateDispatcher } = useViewComfy();
    const { toast } = useToast();

    const [downloadJson, setDownloadJson] = useState<boolean>(false);

    const defaultValues: IViewComfyBase = {
        title: viewComfyJSON.title,
        description: viewComfyJSON.description,
        textOutputEnabled: viewComfyJSON.textOutputEnabled,
        viewcomfyEndpoint: viewComfyJSON.viewcomfyEndpoint,
        showOutputFileName: viewComfyJSON.showOutputFileName,
        hidden: viewComfyJSON.hidden ?? false,
        previewImages: viewComfyJSON.previewImages,
        inputs: viewComfyJSON.inputs,
        advancedInputs: viewComfyJSON.advancedInputs,
    }

    const form = useForm<IViewComfyBase>({
        defaultValues
    });

    const inputFieldArray = useFieldArray({
        control: form.control,
        name: "inputs"
    });

    const advancedFieldArray = useFieldArray({
        control: form.control,
        name: "advancedInputs"
    });

    useEffect(() => {
        if (viewComfyJSON) {
            form.reset({
                title: viewComfyJSON.title,
                description: viewComfyJSON.description,
                textOutputEnabled: viewComfyJSON.textOutputEnabled,
                viewcomfyEndpoint: viewComfyJSON.viewcomfyEndpoint,
                showOutputFileName: viewComfyJSON.showOutputFileName,
                hidden: viewComfyJSON.hidden ?? false,
                previewImages: viewComfyJSON.previewImages,
                inputs: viewComfyJSON.inputs,
                advancedInputs: viewComfyJSON.advancedInputs,
            });
        }
    }, [viewComfyJSON, form]);


    async function submitOnCLick(data: IViewComfyBase) {
        onSubmit(data);
        toast({
            title: "Saved to Local",
            description: "Workflow stored only on this device. Use 'Save To Server' to share with others.",
            duration: 3000,
            action: (
                <ToastAction altText="ok">
                    <CheckIcon className="size-5 text-green-500" />
                </ToastAction>
            ),
        });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    function downloadViewComfyJSON(data: any) {
        onSubmit(data);
        setDownloadJson(true);
    }

    // Save the entire app state as server-managed active view_comfy.json
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async function saveServerViewComfyJSON(data: any) {
        try {
            const normalizedTitle = (data.title && data.title.trim() !== "")
                ? data.title
                : (viewComfyState.currentViewComfy?.viewComfyJSON.title || `My Awesome Workflow ${viewComfyState.viewComfys.length + 1}`);
            const currentId = viewComfyState.currentViewComfy?.viewComfyJSON.id
                ?? viewComfyState.viewComfyDraft?.viewComfyJSON.id
                ?? Math.random().toString(16).slice(2);

            const submittedWorkflow = {
                viewComfyJSON: {
                    ...data,
                    title: normalizedTitle,
                    id: currentId
                },
                workflowApiJSON: viewComfyState.viewComfyDraft?.workflowApiJSON ?? viewComfyState.currentViewComfy?.workflowApiJSON,
                file: viewComfyState.viewComfyDraft?.file ?? viewComfyState.currentViewComfy?.file,
                source: "server" as const
            };

            // Keep local state in sync before hitting the server to avoid flicker
            if (viewComfyState.currentViewComfy) {
                viewComfyStateDispatcher({
                    type: ActionType.UPDATE_VIEW_COMFY,
                    payload: {
                        id: viewComfyState.currentViewComfy.viewComfyJSON.id,
                        viewComfy: submittedWorkflow
                    }
                });
            } else {
                viewComfyStateDispatcher({
                    type: ActionType.ADD_VIEW_COMFY,
                    payload: submittedWorkflow
                });
            }

            const workflows = [
                submittedWorkflow,
                ...viewComfyState.viewComfys
                    .filter(w => w.viewComfyJSON.id !== currentId)
                    .map(w => ({
                        viewComfyJSON: { ...w.viewComfyJSON },
                        workflowApiJSON: w.workflowApiJSON ? { ...w.workflowApiJSON } : undefined,
                        source: "server" as const
                    }))
            ];

            const payload: IViewComfyJSON = {
                "file_type": "view_comfy",
                "file_version": "1.0.0",
                "version": "0.0.1",
                "appTitle": viewComfyState.appTitle || "",
                "appImg": viewComfyState.appImg || "",
                workflows: workflows.map(({ viewComfyJSON, workflowApiJSON }) => ({
                    viewComfyJSON,
                    workflowApiJSON,
                    source: "server"
                }))
            };

            const res = await fetch("/api/admin/workflows/save", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ viewComfyJSON: payload })
            });
            if (!res.ok) {
                const js = await res.json().catch(() => ({}));
                throw new Error(js?.error || `Server responded ${res.status}`);
            }
            // After successful save, hydrate local state from the same payload and mark as server
            viewComfyStateDispatcher({
                type: ActionType.INIT_VIEW_COMFY,
                payload
            });
            toast({
                title: "Saved to Server",
                description: "Server version synced locally and set as active.",
                duration: 3000,
                action: (
                    <ToastAction altText="ok">
                        <CheckIcon className="size-5 text-green-500" />
                    </ToastAction>
                ),
            });
        } catch (e) {
            console.error("Save to server failed:", e);
            toast({
                title: "Save Failed",
                description: e instanceof Error ? e.message : "Unknown error",
                duration: 4000,
            });
        }
    }

    useEffect(() => {
        if (downloadJson) {
            const workflows = viewComfyState.viewComfys.map((item) => {
                return {
                    viewComfyJSON: { ...item.viewComfyJSON },
                    workflowApiJSON: item.workflowApiJSON ? { ...item.workflowApiJSON } : undefined
                }
            });

            const viewComfyJSON: IViewComfyJSON = {
                "file_type": "view_comfy",
                "file_version": "1.0.0",
                "version": "0.0.1",
                "appTitle": viewComfyState.appTitle || "",
                "appImg": viewComfyState.appImg || "",
                workflows
            };

            const jsonString = JSON.stringify(viewComfyJSON, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = 'view_comfy.json';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            setDownloadJson(false);
        }
    }, [downloadJson, viewComfyState.viewComfys, viewComfyState.appTitle, viewComfyState.appImg]);

    return (
        <div className="flex flex-col h-full overflow-hidden">
            <ViewComfyForm
                form={form}
                onSubmit={submitOnCLick}
                inputFieldArray={inputFieldArray}
                advancedFieldArray={advancedFieldArray}
                editMode={true}
                downloadViewComfyJSON={downloadViewComfyJSON}
            >
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" className="flex-1 min-w-[140px]">
                        Save To Local
                    </Button>
                    <Button type="button" onClick={form.handleSubmit(saveServerViewComfyJSON)} className="flex-1 min-w-[140px]">
                        Save To Server
                    </Button>
                </div>
            </ViewComfyForm>
        </div>
    )
}

export function parseWorkflowApiTypeToInputHtmlType(type: string): HTMLInputElement["type"] {

    switch (type) {
        case "string":
            return "text";
        case "number":
            return "number";
        case "bigint":
            return "number";
        case "boolean":
            return "checkbox";
        case "float":
            return "number";
        case "long-text":
            return "text";
        default:
            return "text";
    }
}
