import type { IMultiValueInput } from '@/lib/workflow-api-parser';
import React, { createContext, useContext, useReducer, useState, type ReactNode, type Dispatch } from 'react';
import {
  useViewComfyPersistence,
  loadPersistedState,
  convertPersistedStateToViewComfyState,
  clearPersistedState,
  hasPersistedState
} from '@/hooks/use-view-comfy-persistence';

export interface IViewComfyBase {
    title: string;
    description: string;
    textOutputEnabled?: boolean;
    viewcomfyEndpoint?: string;
    showOutputFileName?: boolean;
    hidden?: boolean;
    previewImages: string[];
    inputs: IMultiValueInput[];
    advancedInputs: IMultiValueInput[];
}

export interface IViewComfyDraft {
    viewComfyJSON: IViewComfyBase;
    workflowApiJSON?: object | undefined;
    file?: File | undefined;
    source?: ViewComfySource;
}

export interface IViewComfyWorkflow extends IViewComfyBase {
    id: string;
}

export interface IViewComfyJSON {
    appTitle?: string;
    appImg?: string;
    file_type?: string;
    file_version?: string;
    version?: string;
    workflows: IViewComfy[];
}

export type ViewComfySource = "local" | "server";

export interface IViewComfy {
    viewComfyJSON: IViewComfyWorkflow;
    workflowApiJSON?: object | undefined;
    file?: File | undefined;
    source?: ViewComfySource;
}

export interface IViewComfyState {
    appTitle?: string;
    appImg?: string;
    viewComfys: IViewComfy[];
    viewComfyDraft: IViewComfyDraft | undefined;
    currentViewComfy: IViewComfy | undefined;
}

// Define action types as an enum
export enum ActionType {
    ADD_VIEW_COMFY = "ADD_VIEW_COMFY",
    UPDATE_VIEW_COMFY = "UPDATE_VIEW_COMFY",
    REMOVE_VIEW_COMFY = "REMOVE_VIEW_COMFY",
    SET_VIEW_COMFY_DRAFT = "SET_VIEW_COMFY_DRAFT",
    UPDATE_CURRENT_VIEW_COMFY = "UPDATE_CURRENT_VIEW_COMFY",
    RESET_CURRENT_AND_DRAFT_VIEW_COMFY = "RESET_CURRENT_AND_DRAFT_VIEW_COMFY",
    INIT_VIEW_COMFY = "INIT_VIEW_COMFY",
    SET_APP_TITLE = "SET_APP_TITLE",
    SET_APP_IMG = "SET_APP_IMG",
    RESTORE_FROM_PERSISTENCE = "RESTORE_FROM_PERSISTENCE"
}

// Update the Action type to use the enum
export type Action =
    | { type: ActionType.ADD_VIEW_COMFY; payload: IViewComfy }
    | { type: ActionType.SET_VIEW_COMFY_DRAFT; payload: IViewComfyDraft | undefined }
    | { type: ActionType.UPDATE_VIEW_COMFY; payload: { viewComfy: IViewComfy, id: string } }
    | { type: ActionType.REMOVE_VIEW_COMFY; payload: IViewComfy }
    | { type: ActionType.UPDATE_CURRENT_VIEW_COMFY; payload: IViewComfy }
    | { type: ActionType.RESET_CURRENT_AND_DRAFT_VIEW_COMFY; payload: undefined }
    | { type: ActionType.INIT_VIEW_COMFY; payload: IViewComfyJSON }
    | { type: ActionType.SET_APP_TITLE; payload: string }
    | { type: ActionType.SET_APP_IMG; payload: string }
    | { type: ActionType.RESTORE_FROM_PERSISTENCE; payload: Partial<IViewComfyState> }

function viewComfyReducer(state: IViewComfyState, action: Action): IViewComfyState {
    switch (action.type) {
        case ActionType.ADD_VIEW_COMFY: {
            const newItem: IViewComfy = {
                ...action.payload,
                source: action.payload.source ?? "local"
            };
            const data = {
                ...state,
                viewComfys: [...state.viewComfys, newItem],
                currentViewComfy: {
                    ...newItem
                },
                viewComfyDraft: {
                    ...newItem
                }
            };

            return data;
        }
        case ActionType.SET_VIEW_COMFY_DRAFT:

            if (action.payload) {
                action.payload.viewComfyJSON.viewcomfyEndpoint = ""
            }
            return {
                ...state,
                viewComfyDraft: action.payload ? { ...action.payload } : undefined
            };
        case ActionType.UPDATE_VIEW_COMFY:
            return {
                ...state,
                viewComfys: state.viewComfys.map((item) =>
                    item.viewComfyJSON.id === action.payload.id
                        ? {
                            ...action.payload.viewComfy,
                            source: action.payload.viewComfy.source ?? item.source ?? "local"
                        }
                        : item
                ),
                currentViewComfy: state.currentViewComfy && state.currentViewComfy.viewComfyJSON.id === action.payload.id
                    ? {
                        ...action.payload.viewComfy,
                        source: action.payload.viewComfy.source ?? state.currentViewComfy?.source ?? "local"
                    }
                    : state.currentViewComfy,
                viewComfyDraft: state.viewComfyDraft && state.viewComfyDraft.viewComfyJSON.id === action.payload.id
                    ? {
                        ...action.payload.viewComfy,
                        source: action.payload.viewComfy.source ?? state.viewComfyDraft?.source ?? "local"
                    }
                    : state.viewComfyDraft
            };
        case ActionType.REMOVE_VIEW_COMFY: {
            const data = {
                ...state,
                viewComfys: state.viewComfys.filter((item) => item.viewComfyJSON.id !== action.payload.viewComfyJSON.id)
            };

            if (data.viewComfys.length > 0) {
                data.currentViewComfy = data.viewComfys[0];
                data.viewComfyDraft = {
                    viewComfyJSON: data.viewComfys[0].viewComfyJSON,
                    workflowApiJSON: data.viewComfys[0].workflowApiJSON,
                    file: data.viewComfys[0].file
                };
            } else {
                data.currentViewComfy = undefined;
                data.viewComfyDraft = undefined;
            }

            return data;
        }
        case ActionType.UPDATE_CURRENT_VIEW_COMFY:
            return {
                ...state,
                currentViewComfy: {
                    ...action.payload,
                    source: action.payload.source ?? "local"
                },
                viewComfyDraft: {
                    ...action.payload,
                    source: action.payload.source ?? "local"
                }
            }
        case ActionType.RESET_CURRENT_AND_DRAFT_VIEW_COMFY:
            return {
                ...state,
                currentViewComfy: undefined,
                viewComfyDraft: undefined
            }
        case ActionType.INIT_VIEW_COMFY: {
            if (action.payload.workflows.length === 0) {
                return state;
            }
            return {
                appTitle: action.payload.appTitle ?? "ViewComfy",
                appImg: action.payload.appImg ?? "",
                viewComfys: [...action.payload.workflows.map((workflow) => ({
                    viewComfyJSON: workflow.viewComfyJSON,
                    workflowApiJSON: workflow.workflowApiJSON,
                    source: workflow.source ?? "local"
                }))],
                currentViewComfy: {
                    viewComfyJSON: action.payload.workflows[0].viewComfyJSON,
                    workflowApiJSON: action.payload.workflows[0].workflowApiJSON,
                    source: action.payload.workflows[0].source ?? "local"
                },
                viewComfyDraft: {
                    viewComfyJSON: action.payload.workflows[0].viewComfyJSON,
                    workflowApiJSON: action.payload.workflows[0].workflowApiJSON,
                    source: action.payload.workflows[0].source ?? "local"
                },
            };
        }
        case ActionType.SET_APP_TITLE:
            return {
                ...state,
                appTitle: action.payload || "ViewComfy"
            };
        case ActionType.SET_APP_IMG:
            return {
                ...state,
                appImg: action.payload
            };
        case ActionType.RESTORE_FROM_PERSISTENCE:
            return {
                ...state,
                ...action.payload
            };
        default:
            return state;
    }
}

interface ViewComfyContextType {
    viewComfyState: IViewComfyState;
    viewComfyStateDispatcher: Dispatch<Action>;
    suppressPersistence: boolean;
    setSuppressPersistence: (value: boolean) => void;
    // Utility functions for managing persistence
    clearPersistedWorkflows: () => void;
    hasPersistedWorkflows: () => boolean;
    // Flag to track if state was restored from persistence
    wasRestoredFromPersistence: boolean;
    setWasRestoredFromPersistence: (value: boolean) => void;
}

const ViewComfyContext = createContext<ViewComfyContextType | undefined>(undefined);

const defaultViewComfyState: IViewComfyState = {
    viewComfys: [],
    viewComfyDraft: undefined,
    currentViewComfy: undefined,
    appTitle: undefined,
    appImg: undefined,
};

export function ViewComfyProvider({ children }: { children: ReactNode }) {
    const viewMode = process.env.NEXT_PUBLIC_VIEW_MODE === "true";
    const editorEnabled = process.env.NEXT_PUBLIC_EDITOR_ENABLED !== "false";
    const isEditor = !viewMode && editorEnabled;

    const filterHiddenForEndUsers = (state: IViewComfyState): IViewComfyState => {
        if (isEditor) return state;
        const visible = state.viewComfys.filter((wf) => !wf.viewComfyJSON.hidden);
        const nextCurrent = visible[0];
        return {
            ...state,
            viewComfys: visible,
            currentViewComfy: nextCurrent,
            viewComfyDraft: nextCurrent
                ? {
                    viewComfyJSON: nextCurrent.viewComfyJSON,
                    workflowApiJSON: nextCurrent.workflowApiJSON,
                    source: nextCurrent.source
                }
                : undefined,
        };
    };

    const createInitialState = () => {
        if (typeof window === "undefined") {
            return { state: { ...defaultViewComfyState }, restored: false };
        }
        const persistedState = loadPersistedState();
        if (persistedState) {
            const converted = convertPersistedStateToViewComfyState(persistedState);
            const state: IViewComfyState = {
                ...defaultViewComfyState,
                ...converted,
                viewComfys: converted.viewComfys || [],
            };
            return {
                state: filterHiddenForEndUsers(state),
                restored: true
            };
        }
        return { state: filterHiddenForEndUsers({ ...defaultViewComfyState }), restored: false };
    };

    const [{ state: initialState, restored }] = useState(createInitialState);
    const [viewComfyState, dispatch] = useReducer(viewComfyReducer, initialState);
    const [wasRestoredFromPersistence, setWasRestoredFromPersistence] = useState(restored);
    const [isInitialized] = useState(true);
    const [suppressPersistence, setSuppressPersistence] = useState(false);

    // Auto-save state to localStorage whenever it changes (but not on initial load)
    useViewComfyPersistence(viewComfyState, isInitialized && !suppressPersistence);

    const clearPersistedWorkflows = () => {
        clearPersistedState();
        dispatch({
            type: ActionType.RESET_CURRENT_AND_DRAFT_VIEW_COMFY,
            payload: undefined
        });
        setWasRestoredFromPersistence(false);
        console.info('ViewComfy: Cleared persisted workflow state');
    };

    const hasPersistedWorkflows = () => {
        return hasPersistedState();
    };

    return (
        <ViewComfyContext.Provider
            value={{
                viewComfyState,
                viewComfyStateDispatcher: dispatch,
                suppressPersistence,
                setSuppressPersistence,
                clearPersistedWorkflows,
                hasPersistedWorkflows,
                wasRestoredFromPersistence,
                setWasRestoredFromPersistence
            }}
        >
            {children}
        </ViewComfyContext.Provider>
    );
}

export function useViewComfy() {
    const context = useContext(ViewComfyContext);
    if (context === undefined) {
        throw new Error('useViewComfy must be used within a ViewComfyProvider');
    }
    return context;
}
