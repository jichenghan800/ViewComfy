import { type NextRequest, NextResponse } from "next/server";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { ComfyUIAPIService } from "@/app/services/comfyui-api-service";
import type { IViewComfy } from "@/app/interfaces/comfy-input";
import { ComfyWorkflow } from "@/app/models/comfy-workflow";
import { viewComfyFileName } from "@/app/constants";

type RunStatus = "running" | "completed" | "error";
interface RunMeta {
  runId: string;
  status: RunStatus;
  createdAt: number;
  promptId?: string;
  clientId?: string;
  error?: string;
  outputs?: Array<{ filename: string; contentType: string; size: number }>;
}

const RUNS_DIR = path.join(process.cwd(), "runs");

async function ensureDir(dir: string) {
  try {
    await fs.mkdir(dir, { recursive: true });
  } catch {
    // ignore
  }
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  // Parse workflow
  let workflow: Record<string, unknown> | undefined = undefined;
  if (formData.get("workflow") && formData.get("workflow") !== "undefined") {
    workflow = JSON.parse(formData.get("workflow") as string);
  }
  // Parse viewComfy
  let viewComfy: IViewComfy = { inputs: [], textOutputEnabled: false };
  if (formData.get("viewComfy") && formData.get("viewComfy") !== "undefined") {
    viewComfy = JSON.parse(formData.get("viewComfy") as string);
  }
  // Collect files from formData
  for (const [key, value] of Array.from(formData.entries())) {
    if (key !== "workflow") {
      // Check if it's a File-like object
      if (value && typeof value === "object" && "name" in value && "type" in value && "size" in value) {
        viewComfy.inputs.push({ key, value: value as File });
      }
    }
  }

  const runId = crypto.randomUUID();
  const runDir = path.join(RUNS_DIR, runId);
  const filesDir = path.join(runDir, "files");
  const metaPath = path.join(runDir, "meta.json");

  await ensureDir(filesDir);
  const clientId = crypto.randomUUID();
  const meta: RunMeta = { runId, status: "running", createdAt: Date.now(), clientId };
  await fs.writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");

  // Start background processing (do not await)
  (async () => {
    const updateMeta = async (m: Partial<RunMeta>) => {
      const current = JSON.parse(await fs.readFile(metaPath, "utf8")) as RunMeta;
      if (current.status === "error" && current.error === "cancelled") {
        return;
      }
      const next = { ...current, ...m };
      await fs.writeFile(metaPath, JSON.stringify(next, null, 2), "utf8");
    };
    let timer: NodeJS.Timeout | undefined;
    try {
      // Timeout guard to avoid stuck "running"
      const timeoutMs = Number(process.env.COMFY_RUN_TIMEOUT_MS || 300000);
      timer = setTimeout(async () => {
        try {
          await updateMeta({ status: "error", error: "timeout" });
        } catch { /* ignore */ }
      }, timeoutMs);
      // Prepare comfy service and workflow
      // Prepare workflow JSON
      let wf = workflow;
      if (!wf) {
        // Read from local view_comfy.json and extract workflowApiJSON
        const vcPath = path.join(process.cwd(), viewComfyFileName);
        const fileContent = await fs.readFile(vcPath, "utf8");
        const json = JSON.parse(fileContent);
        if (!json?.workflows || !Array.isArray(json.workflows)) {
          throw new Error("Invalid view_comfy.json (missing workflows)");
        }
        let found: Record<string, unknown> | undefined = undefined;
        for (const w of json.workflows as { [key: string]: object }[]) {
          for (const key in w) {
            if (key === "workflowApiJSON") {
              found = w[key] as Record<string, unknown>;
              break;
            }
          }
          if (found) break;
        }
        if (!found) {
          throw new Error("Failed to find workflowApiJSON in view_comfy.json");
        }
        wf = found;
      }
      const comfyWorkflow = new ComfyWorkflow(wf as object);
      const apiSvc = new ComfyUIAPIService(clientId);
      await comfyWorkflow.setViewComfy(viewComfy.inputs, apiSvc);

      // Queue prompt via underlying API service
      const promptData = await apiSvc.queuePrompt(wf, {
        onPromptId: async (pid: string) => {
          try {
            await updateMeta({ promptId: pid });
          } catch { /* ignore */ }
        }
      });
      const outputFiles = promptData.outputFiles as Array<unknown>;
      if (!outputFiles || outputFiles.length === 0) {
        await updateMeta({ status: "error", error: "No output files found", outputs: [] });
        return;
      }

      const savedOutputs: Array<{ filename: string; contentType: string; size: number }> = [];
      for (const file of outputFiles) {
        try {
          let nodeFile: File | null = null;
          if (typeof file === "string") {
            // May be text or JSON. Skip text; try JSON parse for type=output (rare path).
            try {
              const dict = JSON.parse(file);
              if (typeof dict === "object" && dict?.type === "output" && dict?.filename) {
                // Attempt to fetch via Comfy /view API
                nodeFile = await apiSvc.getOutputFiles({
                  file: {
                    filename: dict.filename,
                    type: "output",
                    subfolder: dict.subfolder || "",
                  },
                });
              } else {
                // text output: skip
                nodeFile = null;
              }
            } catch {
              // plain text output: skip
              nodeFile = null;
            }
          } else if (file && typeof file === "object") {
            // Expect Comfy output dict: {filename, type, subfolder, save_output?}
            const dict = file as { [key: string]: string | boolean };
            const saveOutput = dict.save_output;
            if (typeof saveOutput === "boolean" && saveOutput === false) {
              continue;
            }
            if (typeof saveOutput === "string" && saveOutput.toLowerCase() === "false") {
              continue;
            }
            nodeFile = await apiSvc.getOutputFiles({ file: dict as { [key: string]: string } });
          }
          if (!nodeFile) {
            continue;
          }
          const ab = await nodeFile.arrayBuffer();
          const fname = nodeFile.name || "output.bin";
          const fpath = path.join(filesDir, fname);
          await fs.writeFile(fpath, Buffer.from(ab));
          savedOutputs.push({
            filename: fname,
            contentType: nodeFile.type || "application/octet-stream",
            size: (ab as ArrayBuffer).byteLength || 0,
          });
        } catch (e) {
          // Skip problematic file, continue others
          // eslint-disable-next-line no-console
          console.error("Failed saving output:", e);
        }
      }
      if (savedOutputs.length === 0) {
        await updateMeta({
          status: "error",
          outputs: [],
          error:
            "No downloadable output files found. Ensure your workflow saves files (e.g., Save Image/Video) or that /view can serve temp outputs.",
        });
        if (timer) clearTimeout(timer);
        return;
      }
      await updateMeta({ status: "completed", outputs: savedOutputs });
      if (timer) clearTimeout(timer);
    } catch (e: unknown) {
      // eslint-disable-next-line no-console
      console.error("Async run error:", e);
      if (timer) clearTimeout(timer);
      try {
        const current = JSON.parse(await fs.readFile(metaPath, "utf8")) as RunMeta;
        if (current.status === "error" && current.error === "cancelled") {
          return;
        }
      } catch { /* ignore */ }
      const fallback: RunMeta = {
        runId,
        status: "error",
        createdAt: Date.now(),
        error: e instanceof Error ? e.message : String(e),
        outputs: [],
        clientId,
      };
      await fs.writeFile(metaPath, JSON.stringify(fallback, null, 2), "utf8");
    }
  })();

  return NextResponse.json({ runId }, { status: 202 });
}
/* eslint-disable @typescript-eslint/no-explicit-any */
