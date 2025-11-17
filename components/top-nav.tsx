import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "./toggle";
import { useViewComfy } from "@/app/providers/view-comfy-provider";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton"
import Image from "next/image";
import { SignedIn, UserButton } from "@clerk/nextjs";

export function TopNav() {
    const userManagementEnabled = process.env.NEXT_PUBLIC_USER_MANAGEMENT === "true";
    const { viewComfyState } = useViewComfy();
    const [appTitle, setAppTitle] = useState("ViewComfy");
    const [appImg, setAppImg] = useState<string | undefined>(undefined);

    useEffect(() => {
        setAppTitle(viewComfyState.appTitle || "ViewComfy");
    }, [viewComfyState.appTitle]);

    useEffect(() => {
        setAppImg(viewComfyState.appImg);
    }, [viewComfyState.appImg]);

    // Pending indicator from localStorage
    const [hasPending, setHasPending] = useState<boolean>(false);
    useEffect(() => {
        const read = () => {
            try {
                if (typeof window !== "undefined") {
                    const rid = window.localStorage.getItem("vc:pendingRunId");
                    setHasPending(!!rid);
                }
            } catch { /* ignore */ }
        };
        read();
        const onStorage = (e: StorageEvent) => {
            if (e.key === "vc:pendingRunId") read();
        };
        window.addEventListener("storage", onStorage);
        const t = setInterval(read, 1500);
        return () => {
            window.removeEventListener("storage", onStorage);
            clearInterval(t);
        };
    }, []);

    return (
        <nav className="flex items-center justify-between px-4 py-2 bg-background border-b gap-2">

            {!false ? (<div className="flex items-center">
                <ViewComfyIconButton appTitle={appTitle} appImg={appImg} />
                <span className="ml-2 text-lg font-semibold">{appTitle}</span>
            </div>) : (
                <div className="flex items-center gap-2">
                    <Skeleton className="w-[34px] h-[34px]" />
                    <Skeleton className="w-[200px] h-[24px]" />
                </div>
            )}
            <div className="flex items-center gap-2">
                {hasPending && (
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
                                    setHasPending(false);
                                }
                            } catch { /* ignore */ }
                        }}
                    >
                        Cancel
                    </Button>
                )}
                <ModeToggle />
                {userManagementEnabled && (
                    // <UserNav />
                    <SignedIn>
                        <UserButton />
                    </SignedIn>
                )}
            </div>
        </nav>
    )
}

function ViewComfyIconButton({ appTitle, appImg }: { appTitle?: string, appImg?: string }) {
    const src = appImg || "http://8.222.230.244:9188/_next/image?url=https%3A%2F%2Fwww.cotticoffee.com%2Fstatic%2Fstatic_logo-black.png&w=256&q=75";
    return (
        <Button variant="ghost" size="icon" aria-label="Home" className="p-0 overflow-hidden" style={{ width: 'auto', maxWidth: '120px', height: '48px' }}>
            <Link href="https://viewcomfy.com" target="_blank" rel="noopener noreferrer" className="flex items-center justify-center w-full h-full">
                <Image
                    src={src}
                    alt={appTitle || ""}
                    className="object-contain"
                    width={120}
                    height={34}
                />
            </Link>
        </Button>
    )
}
