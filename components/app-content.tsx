"use client"
import { Sidebar, TabValue } from "@/components/sidebar";
import { TopNav } from "@/components/top-nav"
import { Suspense, useState, useEffect } from "react"
import PlaygroundPage from "@/components/pages/playground/playground-page";
import ViewComfyPage from "@/components/pages/view-comfy/view-comfy-page";
import { ViewComfyProvider } from "@/app/providers/view-comfy-provider";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DeployDialog } from "@/components/deploy/deploy-dialog";
import { ImageComparisonProvider } from "@/components/comparison/image-comparison-provider";

export default function AppContent() {
    const viewMode = process.env.NEXT_PUBLIC_VIEW_MODE === "true";
    const editorEnabled = process.env.NEXT_PUBLIC_EDITOR_ENABLED !== "false";
    const [currentTab, setCurrentTab] = useState((viewMode || !editorEnabled) ? TabValue.Playground : TabValue.WorkflowApi);
    const [deployWindow, setDeployWindow] = useState<boolean>(false);

    // If a JSON file is dropped globally, switch to the editor tab so it can parse it.
    // The payload is stashed in sessionStorage by GlobalDndGuard.
    // This ensures drops on Playground won't open a new tab or get ignored.
    useEffect(() => {
        const handler = () => {
            if (editorEnabled) {
                setCurrentTab(TabValue.WorkflowApi);
            }
        };
        if (typeof window !== "undefined") {
            window.addEventListener("vc:pending-json", handler as EventListener);
        }
        return () => {
            if (typeof window !== "undefined") {
                window.removeEventListener("vc:pending-json", handler as EventListener);
            }
        };
    }, [editorEnabled]);

    return (
        <TooltipProvider>
            <ViewComfyProvider>
                <div className="flex flex-col h-screen w-full overflow-x-auto overflow-y-hidden">
                    <TopNav />
                    <div className="flex flex-1 overflow-x-auto overflow-y-hidden">
                        {(!viewMode && editorEnabled) && <Sidebar currentTab={currentTab} onTabChange={setCurrentTab} deployWindow={deployWindow} onDeployWindow={setDeployWindow} />}
                        <main className="flex-1 overflow-x-auto overflow-y-hidden">
                            <ImageComparisonProvider>
                            {currentTab === TabValue.Playground && <Suspense><PlaygroundPage /></Suspense>}
                            {(currentTab === TabValue.WorkflowApi && editorEnabled) && <ViewComfyPage />}
                            </ImageComparisonProvider>
                        </main>
                    </div>
                </div>
                <DeployDialog open={deployWindow} setOpen={setDeployWindow} />
                <Toaster />
            </ViewComfyProvider>
        </TooltipProvider>
    );
}
