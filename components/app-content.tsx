"use client"
import { Sidebar, TabValue } from "@/components/sidebar";
import { TopNav } from "@/components/top-nav"
import { Suspense, useState, useEffect, useRef } from "react"
import PlaygroundPage from "@/components/pages/playground/playground-page";
import ViewComfyPage from "@/components/pages/view-comfy/view-comfy-page";
import { ViewComfyProvider, useViewComfy } from "@/app/providers/view-comfy-provider";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ImageComparisonProvider } from "@/components/comparison/image-comparison-provider";

export default function AppContent() {
    const viewMode = process.env.NEXT_PUBLIC_VIEW_MODE === "true";
    const editorEnabled = process.env.NEXT_PUBLIC_EDITOR_ENABLED !== "false";

    return (
        <TooltipProvider>
            <ViewComfyProvider>
                <AppLayout viewMode={viewMode} editorEnabled={editorEnabled} />
            </ViewComfyProvider>
        </TooltipProvider>
    );
}

function AppLayout({ viewMode, editorEnabled }: { viewMode: boolean; editorEnabled: boolean }) {
    const { viewComfyState } = useViewComfy();
    const [currentTab, setCurrentTab] = useState(viewMode || !editorEnabled ? TabValue.Playground : TabValue.Playground);
    const fallbackForced = useRef(false);

    // Auto-open settings if there are no workflows yet (initial onboarding)
    useEffect(() => {
        if (!editorEnabled || viewMode) {
            if (currentTab !== TabValue.Playground) {
                setCurrentTab(TabValue.Playground);
            }
            return;
        }
        if (viewComfyState.viewComfys.length === 0 && currentTab === TabValue.Playground) {
            fallbackForced.current = true;
            setCurrentTab(TabValue.Settings);
        } else if (viewComfyState.viewComfys.length > 0 && fallbackForced.current && currentTab === TabValue.Settings) {
            fallbackForced.current = false;
            setCurrentTab(TabValue.Playground);
        }
    }, [currentTab, editorEnabled, viewMode, viewComfyState.viewComfys.length]);

    // If a JSON file is dropped globally, switch to the settings tab so it can parse it.
    useEffect(() => {
        if (!editorEnabled) return;
        const handler = () => {
            setCurrentTab(TabValue.Settings);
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
        <>
            <div className="flex flex-col h-screen w-full overflow-x-auto overflow-y-hidden">
                <TopNav />
                <div className="flex flex-1 overflow-x-auto overflow-y-hidden">
                    {(!viewMode && editorEnabled) && <Sidebar currentTab={currentTab} onTabChange={setCurrentTab} />}
                    <main className="flex-1 overflow-x-auto overflow-y-hidden">
                        <ImageComparisonProvider>
                            {currentTab === TabValue.Playground && <Suspense><PlaygroundPage /></Suspense>}
                            {(currentTab === TabValue.Settings && editorEnabled) && <ViewComfyPage />}
                        </ImageComparisonProvider>
                    </main>
                </div>
            </div>
            <Toaster />
        </>
    );
}
