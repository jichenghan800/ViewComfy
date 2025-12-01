"use client"
import { TabValue } from "@/components/sidebar";
import { Sidebar } from "@/components/sidebar";
import { TopNav } from "@/components/top-nav"
import { Suspense, useState, useEffect } from "react"
import PlaygroundPage from "@/components/pages/playground/playground-page";
import ViewComfyPage from "@/components/pages/view-comfy/view-comfy-page";
import { ViewComfyProvider, useViewComfy } from "@/app/providers/view-comfy-provider";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ImageComparisonProvider } from "@/components/comparison/image-comparison-provider";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useCallback } from "react";

export default function AppContent() {
    const viewMode = process.env.NEXT_PUBLIC_VIEW_MODE === "true";
    const editorEnabled = process.env.NEXT_PUBLIC_EDITOR_ENABLED !== "false";
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        setHydrated(true);
    }, []);

    // Avoid SSR/CSR mismatch when persisted state differs
    if (!hydrated) {
        return null;
    }

    return (
        <TooltipProvider>
            <ViewComfyProvider>
                <AppLayout viewMode={viewMode} editorEnabled={editorEnabled} />
            </ViewComfyProvider>
        </TooltipProvider>
    );
}

function AppLayout({ viewMode, editorEnabled }: { viewMode: boolean; editorEnabled: boolean }) {
    const [currentTab, setCurrentTab] = useState(TabValue.Playground);
    const [settingsUnlocked, setSettingsUnlocked] = useState(false);
    const [settingsAuthRequired, setSettingsAuthRequired] = useState(false);
    const [authDialogOpen, setAuthDialogOpen] = useState(false);
    const [authPassword, setAuthPassword] = useState("");
    const [authError, setAuthError] = useState("");

    useEffect(() => {
        if (typeof window === "undefined") return;
        try {
            const cached = window.localStorage.getItem("vc:settingsUnlocked") === "true";
            setSettingsUnlocked(cached);
        } catch { /* ignore */ }
    }, []);

    useEffect(() => {
        const checkRequirement = async () => {
            try {
                const res = await fetch("/api/settings-auth", { cache: "no-store" });
                if (!res.ok) return;
                const js = await res.json();
                setSettingsAuthRequired(Boolean(js?.enabled));
                if (!js?.enabled) {
                    setSettingsUnlocked(true);
                }
            } catch { /* ignore */ }
        };
        void checkRequirement();
    }, []);

    // If a JSON file is dropped globally, switch to the settings tab so it can parse it.
    useEffect(() => {
        if (!editorEnabled) return;
        const handler = () => {
            handleTabChange(TabValue.Settings);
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

    const handleTabChange = useCallback((tab: TabValue) => {
        if (tab === TabValue.Settings) {
            if (settingsAuthRequired && !settingsUnlocked) {
                setAuthDialogOpen(true);
                return;
            }
        }
        setCurrentTab(tab);
    }, [settingsAuthRequired, settingsUnlocked]);

    const handleAuthSubmit = useCallback(async () => {
        setAuthError("");
        try {
            const res = await fetch("/api/settings-auth", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password: authPassword })
            });
            if (!res.ok) {
                setAuthError("密码错误，请重试");
                return;
            }
            setSettingsUnlocked(true);
            if (typeof window !== "undefined") {
                try {
                    window.localStorage.setItem("vc:settingsUnlocked", "true");
                } catch { /* ignore */ }
            }
            setAuthDialogOpen(false);
            setCurrentTab(TabValue.Settings);
        } catch {
            setAuthError("验证失败，请稍后再试");
        }
    }, [authPassword]);

    return (
        <>
            <div className="flex flex-col h-screen w-full overflow-x-auto overflow-y-hidden">
                <TopNav />
                <div className="flex flex-1 overflow-x-auto overflow-y-hidden">
                    {(!viewMode && editorEnabled) && <Sidebar currentTab={currentTab} onTabChange={handleTabChange} />}
                    <main className="flex-1 overflow-x-auto overflow-y-hidden">
                        <ImageComparisonProvider>
                            <div className={currentTab === TabValue.Playground ? "h-full" : "hidden h-full"}>
                                <Suspense>
                                    <PlaygroundPage editorEnabled={editorEnabled} onEdit={() => handleTabChange(TabValue.Settings)} />
                                </Suspense>
                            </div>
                            {editorEnabled && (
                                <div className={currentTab === TabValue.Settings ? "h-full" : "hidden h-full"}>
                                    <ViewComfyPage />
                                </div>
                            )}
                        </ImageComparisonProvider>
                    </main>
                </div>
            </div>
            <Toaster />
            <Dialog open={authDialogOpen} onOpenChange={setAuthDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>输入密码解锁 Settings</DialogTitle>
                        <DialogDescription>
                            请输入设置的访问密码以编辑工作流。
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-3">
                        <Label htmlFor="settings-password">密码</Label>
                        <Input
                            id="settings-password"
                            type="password"
                            value={authPassword}
                            onChange={(e) => setAuthPassword(e.target.value)}
                            autoFocus
                        />
                        {authError && <p className="text-sm text-red-500">{authError}</p>}
                    </div>
                    <DialogFooter className="mt-2">
                        <Button variant="ghost" onClick={() => setAuthDialogOpen(false)}>取消</Button>
                        <Button onClick={handleAuthSubmit} disabled={!authPassword}>确认</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
