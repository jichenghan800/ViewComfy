import { Settings as SettingsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useMemo } from "react";
import { useViewComfy, ActionType, type IViewComfy } from "@/app/providers/view-comfy-provider";

export enum TabValue {
    Playground = "playground",
    Settings = "settings",
}

interface SidebarProps {
    currentTab: TabValue;
    onTabChange: (tab: TabValue) => void;
}

const WorkflowEntry = ({
    wf,
    active,
    onClick,
    isSmallScreen,
}: {
    wf: IViewComfy;
    active: boolean;
    onClick: () => void;
    isSmallScreen: boolean;
}) => {
    return (
        <Button
            variant={active ? "secondary" : "ghost"}
            className="w-full justify-between"
            onClick={onClick}
        >
            <span className="truncate">{wf.viewComfyJSON.title}</span>
            {!isSmallScreen && (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <span>{wf.source === "server" ? "Server" : "Local"}</span>
                    {wf.viewComfyJSON.hidden && <span>• Hidden</span>}
                </span>
            )}
        </Button>
    );
};

export function Sidebar({ currentTab, onTabChange }: SidebarProps) {
    const isSmallScreen = useMediaQuery("(max-width: 1024px)");
    const { viewComfyState, viewComfyStateDispatcher } = useViewComfy();

    const sorted = useMemo(
        () =>
            [...viewComfyState.viewComfys]
                .filter((wf) => !wf.viewComfyJSON.hidden)
                .sort((a, b) =>
                (a.viewComfyJSON.title || "").localeCompare(b.viewComfyJSON.title || "")
            ),
        [viewComfyState.viewComfys]
    );

    const handleSelect = (wf: IViewComfy) => {
        viewComfyStateDispatcher({
            type: ActionType.UPDATE_CURRENT_VIEW_COMFY,
            payload: wf,
        });
        onTabChange(TabValue.Playground);
    };

    return (
        <aside
            className={`flex flex-col h-full overflow-y-auto border-r bg-background transition-all duration-300 ${
                isSmallScreen ? "w-14" : "w-56"
            }`}
        >
            <nav className="flex-grow space-y-2 p-2">
                {sorted.length === 0 ? (
                    <p className="text-xs text-muted-foreground px-1">No workflows</p>
                ) : (
                    sorted.map((wf) => (
                        <WorkflowEntry
                            key={wf.viewComfyJSON.id}
                            wf={wf}
                            active={viewComfyState.currentViewComfy?.viewComfyJSON.id === wf.viewComfyJSON.id}
                            onClick={() => handleSelect(wf)}
                            isSmallScreen={isSmallScreen}
                        />
                    ))
                )}
            </nav>
            <nav className="sticky bottom-0 p-2 bg-background border-t">
                {isSmallScreen ? (
                    <TooltipButton
                        icon={<SettingsIcon className="size-5" />}
                        label="Settings"
                        tooltipContent="Settings"
                        variant="outline"
                        onClick={() => onTabChange(TabValue.Settings)}
                    />
                ) : (
                    <Button
                        variant="outline"
                        className="w-full justify-start"
                        onClick={() => onTabChange(TabValue.Settings)}
                    >
                        <SettingsIcon className="size-5 mr-2" />
                        Settings
                    </Button>
                )}
            </nav>
        </aside>
    );
}
