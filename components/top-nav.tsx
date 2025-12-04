import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "./toggle";
import { useViewComfy } from "@/app/providers/view-comfy-provider";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton"
import Image from "next/image";
import { SignedIn, UserButton } from "@clerk/nextjs";
import { Trash2 } from "lucide-react";

export function TopNav() {
    const userManagementEnabled = process.env.NEXT_PUBLIC_USER_MANAGEMENT === "true";
    const { viewComfyState } = useViewComfy();
    const [appTitle, setAppTitle] = useState("ViewComfy");
    const [appImg, setAppImg] = useState<string | undefined>(undefined);
    const [hasOutputs, setHasOutputs] = useState(false);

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

    useEffect(() => {
        if (typeof window === "undefined") return;
        const handler = (e: Event) => {
            const ce = e as CustomEvent<{ count?: number }>;
            setHasOutputs((ce.detail?.count ?? 0) > 0);
        };
        window.addEventListener("vc:outputs-count", handler as EventListener);
        return () => window.removeEventListener("vc:outputs-count", handler as EventListener);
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
                {hasPending && null}
                <Button
                    variant="outline"
                    size="icon"
                    aria-label="清空所有生成结果"
                    disabled={!hasOutputs}
                    onClick={() => {
                        if (typeof window !== "undefined") {
                            window.dispatchEvent(new Event("vc:clear-outputs"));
                        }
                    }}
                >
                    <Trash2 className="h-[1.2rem] w-[1.2rem]" />
                </Button>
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
                    className="object-contain h-auto w-auto"
                    width={120}
                    height={34}
                />
            </Link>
        </Button>
    )
}
