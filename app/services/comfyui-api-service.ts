import { ComfyWorkflowError } from '@/app/models/errors';
import { ComfyUIConnRefusedError } from '@/app/constants';

type ComfyUIWSEventType = "status" | "executing" | "execution_cached" | "progress" | "executed" | "execution_error" | "execution_success";

interface IComfyUIWSEventData {
    type: ComfyUIWSEventType;
    data: { [key: string]: unknown };
}

export interface IComfyUINodeError {
    type: string;
    message: string;
}

export interface IComfyUIError {
    message: string;
    node_errors: { [key: number]: IComfyUINodeError[] }
}

export class ComfyImageOutputFile {
    public fileName: string;
    public subFolder: string;
    public outputType: string;

    constructor({ fileName, subFolder, outputType }: { fileName: string, subFolder: string, outputType: string }) {
        this.fileName = fileName;
        this.subFolder = subFolder;
        this.outputType = outputType;
    }
}

export class ComfyUIAPIService {
    private baseUrl: string;
    private ws: WebSocket;
    private clientId: string;
    private promptId: string | undefined = undefined;
    private isPromptRunning: boolean;
    private workflowStatus: ComfyUIWSEventType | undefined;
    private secure: boolean;
    private httpBaseUrl: string;
    private wsBaseUrl: string;
    private outputFiles: Array<{ [key: string]: string }>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private comfyExecutionError: { [key: string]: any } | undefined;

    constructor(clientId: string) {
        this.secure = process.env.COMFYUI_SECURE === "true";
        this.httpBaseUrl = this.secure ? "https://" : "http://";
        this.wsBaseUrl = this.secure ? "wss://" : "ws://";
        this.baseUrl = process.env.COMFYUI_API_URL || "127.0.0.1:8188";
        this.clientId = clientId;
        this.comfyExecutionError = undefined;
        try {
            this.ws = new WebSocket(`${this.getUrl("ws")}/ws?clientId=${this.clientId}`);
            this.connect();
        } catch (error) {
            console.error(error);
            throw error;
        }
        this.isPromptRunning = false;
        this.workflowStatus = undefined;
        this.outputFiles = [];
    }

    private getUrl(protocol: "http" | "ws") {
        if (protocol === "http") {
            return `${this.httpBaseUrl}${this.baseUrl}`;
        }
        return `${this.wsBaseUrl}${this.baseUrl}`;
    }

    private async connect() {
        try {
            this.ws.onopen = () => {
                console.log("WebSocket connection opened");
            };

            this.ws.onmessage = (event) => {
                // console.log("WebSocket message received:", event.data);
                this.comfyEventDataHandler(event.data);
            };
        } catch (error) {
            console.error(error);
            throw new Error("WebSocket connection error");
        }
    }

    private comfyEventDataHandler(eventData: string) {
        let event: IComfyUIWSEventData | undefined;
        try {
            event = JSON.parse(eventData) as IComfyUIWSEventData;
        } catch {
            // Skip non-JSON data (HTML, binary, or plain text from ComfyUI nodes)
            // This is normal for certain node types that output text or HTML
            console.log("Skipping non-JSON WebSocket message (likely HTML/text output from ComfyUI node)");
            // Only log first 200 chars to avoid flooding logs
            if (typeof eventData === 'string' && eventData.length > 0) {
                console.log("Preview:", eventData.substring(0, 200));
            }
            return;
        }

        const data = event.data as object;
        // Skip any messages that aren't about our prompt
        if ("prompt_id" in data && data.prompt_id !== this.promptId) {
            return true;
        }

        switch (event.type) {
            case "status":
                // console.log("Status:", event.data);
                this.workflowStatus = event.type;
                break;
            case "executing":
                // console.log("Executing:", event.data);
                this.workflowStatus = event.type;
                break;
            case "execution_cached":
                // console.log("Execution cached:", event.data);
                this.workflowStatus = event.type;
                break;
            case "progress":
                // console.log("Progress:", event.data);
                this.workflowStatus = event.type;
                break;
            case "executed":
                console.log("Executed:", event.data);
                this.parseOutputFiles(event.data);
                this.workflowStatus = event.type;
                break;
            case "execution_error":
                // data error shape
                // data = {
                //     exception_message: "",
                //     exception_type: "",
                //     node_type: "",
                //     prompt_id: ""
                // }
                // console.log("Execution error:", event.data);
                this.isPromptRunning = false;
                this.workflowStatus = event.type;
                this.comfyExecutionError = event.data;
                break;
            case "execution_success":
                // console.log("Execution success:", event.data);
                this.isPromptRunning = false;
                this.workflowStatus = event.type;
                break;
            default:
                // console.log("Unknown event type:", event.type);
                this.workflowStatus = event.type;
                break;
        }
    }

    public async queuePrompt(workflow: object, opts?: { onPromptId?: (promptId: string) => void | Promise<void> }) {
        const data = {
            "prompt": workflow,
            "client_id": this.clientId,
        }
        try {
            // Some ComfyUI builds can reject a prompt if the same client_id is considered "busy".
            // Be resilient: if we detect that specific error, wait briefly and retry once.
            const maxBusyRetries = 1;
            let attempt = 0;
            let response: Response | undefined = undefined;

            // Busy-detection regexes seen in the wild
            const busyRegex = /(already\s+running|still\s+running|prompt\s+is\s+running|client[_\s-]?id.*running)/i;

            while (true) {
                response = await fetch(`${this.getUrl("http")}/prompt`, {
                    method: 'POST',
                    body: JSON.stringify(data),
                    headers: {
                        "Content-Type": "application/json",
                    },
                });
                if (response.ok) break;

                // Try to parse error body to decide whether to retry
                let resError: IComfyUIError | string;
                try {
                    const responseError = await response.json();
                    if (responseError.error?.message) {
                        resError = {
                            message: responseError.error.message,
                            node_errors: responseError.node_errors || [],
                        }
                    } else {
                        resError = responseError;
                    }
                } catch (error) {
                    console.error("cannot parse response", error);
                    throw error;
                }

                // If it's the "busy" case and we still have retries, wait and retry once
                const msg = typeof resError === "string" ? resError : (resError.message || "");
                if (busyRegex.test(msg) && attempt < maxBusyRetries) {
                    attempt++;
                    await new Promise((r) => setTimeout(r, 1500));
                    continue;
                }

                console.error(resError);
                throw resError;
            }

            if (!response.body) {
                throw new Error("No response body");
            }

            const responseData = await response.json();

            if (responseData.hasOwnProperty("node_errors") && Object.keys(responseData.node_errors).length > 0) {
                const resError: IComfyUIError = {
                    message: "Something went wrong executing your workflow",
                    node_errors: responseData.node_errors,
                }
                throw resError;
            }


            this.promptId = responseData.prompt_id;

            if (this.promptId === undefined) {
                throw new Error("Prompt ID is undefined");
            }

            // Expose promptId as early as possible so callers can persist it
            if (opts?.onPromptId) {
                await opts.onPromptId(this.promptId);
            }

            this.isPromptRunning = true;

            while (this.isPromptRunning) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            if (this.workflowStatus === "execution_error") {
                let errorMsg = this.comfyExecutionError?.exception_message || "Something went wrong while your workflow was executing";
                if (this.comfyExecutionError?.node_type) {
                    errorMsg = `${this.comfyExecutionError?.node_type}: ${errorMsg}`;
                }
                throw new ComfyWorkflowError({
                    message: "ComfyUI workflow execution error",
                    errors: [errorMsg]
                });
            }
            return { outputFiles: this.outputFiles, promptId: this.promptId };

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } catch (error: any) {
            console.error(error);
            if (error?.cause?.code === "ECONNREFUSED") {
                throw new ComfyWorkflowError({
                    message: "Cannot connect to ComfyUI",
                    errors: [ComfyUIConnRefusedError(this.getUrl("http"))]
                });
            }
            throw error;
        }
    }

    public async getOutputFiles({ file }: { file: { [key: string]: string } }) {

        const data = new URLSearchParams({ ...file }).toString();

        try {
            const response = await fetch(`${this.getUrl("http")}/view?${encodeURI(data)}`);
            if (!response.ok) {
                if (response.status === 404) {
                    const fileName = file.filename || "";
                    throw new ComfyWorkflowError({
                        message: "File not found",
                        errors: [`The file ${fileName} was not found in the ComfyUI output directory`]
                    });
                }
                const responseError = await response.json();
                throw responseError;
            }

            const blob = await response.blob();
            // Create File-like object for server compatibility
            return Object.assign(blob, {
                name: file.filename,
                lastModified: Date.now(),
                webkitRelativePath: ""
            }) as File;

            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } catch (error: any) {
            console.error(error);
            if (error?.cause?.code === "ECONNREFUSED") {
                throw new ComfyWorkflowError({
                    message: "Cannot connect to ComfyUI",
                    errors: [ComfyUIConnRefusedError(this.getUrl("http"))]
                });
            }
            throw error;
        }
    }

    private parseOutputFiles(data: { [key: string]: unknown }) {
        if (!data.output) {
            return
        }

        const output = data.output as { [key: string]: unknown } | undefined;
        for (const key in output) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            for (const dict of output[key] as any[]) {
                // Be permissive: if there's a filename, try to retrieve it.
                // Some deployments report 'type' as 'temp' for previews, but /view can still serve them.
                if (dict && typeof dict === "object") {
                    const hasFilename = !!dict.filename;
                    if (!hasFilename) {
                        continue;
                    }
                    const saveOutput = dict.save_output;
                    if (typeof saveOutput === "boolean" && saveOutput === false) {
                        continue;
                    }
                    if (typeof saveOutput === "string" && saveOutput.toLowerCase() === "false") {
                        continue;
                    }
                    this.outputFiles.push(dict);
                }
            }
        }
    }

    public async uploadMask(params: {
        maskFile: File,
        maskFileName: string,
        originalFileRef: string,
    }) {
        const { maskFile, maskFileName, originalFileRef } = params;
        const formData = new FormData()
        formData.append('image', maskFile, maskFileName)
        formData.append(
            'original_ref',
            JSON.stringify({
                "filename": originalFileRef,
                "subfolder": "clipspace",
                "type": "input",
            })
        )
        formData.append('type', 'input')
        formData.append('subfolder', 'clipspace')
        const response = await fetch(`${this.getUrl("http")}/upload/mask`, {
            method: 'POST',
            body: formData,
        });
        if (!response.ok) {

            let resError: IComfyUIError | string;
            try {
                const responseError = await response.json();
                if (responseError.error?.message) {
                    resError = {
                        message: responseError.error.message,
                        node_errors: responseError.node_errors || [],
                    }
                } else {
                    resError = responseError;
                }
            } catch (error) {
                console.error("cannot parse response", error);
                throw error;
            }
            console.error(resError);
            throw resError;

        }

        if (!response.body) {
            throw new Error("No response body");
        }

        return await response.json();

    }

    public async uploadImage(params: {
        imageFile: File,
        imageFileName: string,
        originalFileRef: string,
    }) {
        const { imageFile, imageFileName, originalFileRef } = params;
        const formData = new FormData()
        formData.append('image', imageFile, imageFileName)
        formData.append(
            'original_ref',
            JSON.stringify({
                "filename": originalFileRef,
                "subfolder": "",
                "type": "input",
            })
        )
        formData.append('type', 'input')
        formData.append('subfolder', 'clipspace')
        const response = await fetch(`${this.getUrl("http")}/upload/image`, {
            method: 'POST',
            body: formData,
        });
        if (!response.ok) {

            let resError: IComfyUIError | string;
            try {
                const responseError = await response.json();
                if (responseError.error?.message) {
                    resError = {
                        message: responseError.error.message,
                        node_errors: responseError.node_errors || [],
                    }
                } else {
                    resError = responseError;
                }
            } catch (error) {
                console.error("cannot parse response", error);
                throw error;
            }
            console.error(resError);
            throw resError;

        }

        if (!response.body) {
            throw new Error("No response body");
        }

        return await response.json();

    }

}
