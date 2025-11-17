import { Settings as SettingsIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TooltipButton } from "@/components/ui/tooltip-button"
import { useMediaQuery } from "@/hooks/use-media-query"
import { useViewComfy, ActionType, type IViewComfy } from "@/app/providers/view-comfy-provider";
import { useMemo } from "react";

export enum TabValue {
    Playground = 'playground',
    Models = 'models',
    API = 'api',
    Documentation = 'documentation',
    Settings = 'settings',
    Help = 'help',
    Account = 'account',
}
