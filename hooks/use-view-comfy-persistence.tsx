import { useEffect, useRef } from 'react';
import { IViewComfyState, IViewComfyDraft, IViewComfy, ViewComfySource } from '@/app/providers/view-comfy-provider';

const STORAGE_KEY = 'viewcomfy_editor_state';
const STORAGE_VERSION = '1.0.0';
const DEFAULT_MAX_DAYS = 365; // keep for 1 year by default (was 7 days)

interface PersistedState {
  version: string;
  timestamp: number;
  appTitle?: string;
  appImg?: string;
  viewComfys: Array<{
    viewComfyJSON: any;
    workflowApiJSON?: any;
    source?: ViewComfySource;
    // Note: File objects cannot be serialized, so we'll exclude them
  }>;
  viewComfyDraft?: {
    viewComfyJSON: any;
    workflowApiJSON?: any;
    source?: ViewComfySource;
  };
  currentViewComfy?: {
    viewComfyJSON: any;
    workflowApiJSON?: any;
    source?: ViewComfySource;
  };
}

/**
 * Hook to handle automatic persistence of ViewComfy state to localStorage
 * This ensures workflows are preserved across page refreshes in editor mode
 */
export const useViewComfyPersistence = (
  state: IViewComfyState,
  enabled: boolean = true
) => {
  const lastSavedStateRef = useRef<string>('');

  // Save state to localStorage whenever it changes
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    // Only persist if there's meaningful data
    if (state.viewComfys.length === 0 && !state.viewComfyDraft && !state.currentViewComfy) {
      return;
    }

    const stateToSave: PersistedState = {
      version: STORAGE_VERSION,
      timestamp: Date.now(),
      appTitle: state.appTitle,
      appImg: state.appImg,
      viewComfys: state.viewComfys.map(vc => ({
        viewComfyJSON: vc.viewComfyJSON,
        workflowApiJSON: vc.workflowApiJSON,
        source: vc.source,
        // Exclude file objects as they can't be serialized
      })),
      viewComfyDraft: state.viewComfyDraft ? {
        viewComfyJSON: state.viewComfyDraft.viewComfyJSON,
        workflowApiJSON: state.viewComfyDraft.workflowApiJSON,
        source: state.viewComfyDraft.source,
      } : undefined,
      currentViewComfy: state.currentViewComfy ? {
        viewComfyJSON: state.currentViewComfy.viewComfyJSON,
        workflowApiJSON: state.currentViewComfy.workflowApiJSON,
        source: state.currentViewComfy.source,
      } : undefined,
    };

    const serializedState = JSON.stringify(stateToSave);

    // Only save if state has actually changed
    if (serializedState !== lastSavedStateRef.current) {
      try {
        localStorage.setItem(STORAGE_KEY, serializedState);
        lastSavedStateRef.current = serializedState;
        console.log('ViewComfy: State persisted to localStorage', {
          workflowsCount: state.viewComfys.length,
          hasDraft: !!state.viewComfyDraft,
          hasCurrent: !!state.currentViewComfy
        });
      } catch (error) {
        console.warn('ViewComfy: Failed to save state to localStorage:', error);
      }
    }
  }, [state, enabled]);

  return null; // This hook doesn't return anything, it just handles side effects
};

/**
 * Load persisted state from localStorage
 * Returns null if no valid state is found
 */
export const loadPersistedState = (): PersistedState | null => {
  if (typeof window === 'undefined') {
    console.log('ViewComfy: SSR detected, skipping localStorage load');
    return null;
  }

  try {
    const storedState = localStorage.getItem(STORAGE_KEY);
    if (!storedState) {
      console.log('ViewComfy: No persisted state found in localStorage');
      return null;
    }

    console.log('ViewComfy: Found persisted state in localStorage');

    const parsedState: PersistedState = JSON.parse(storedState);

    // Version compatibility: if mismatched, log but still try to load instead of dropping
    if (parsedState.version !== STORAGE_VERSION) {
      console.warn('ViewComfy: Stored state version mismatch, attempting to load anyway', {
        stored: parsedState.version,
        expected: STORAGE_VERSION
      });
    }

    // Check staleness with configurable max days (default 365). Do NOT clear automatically.
    const maxDays = Number(process.env.NEXT_PUBLIC_PERSIST_MAX_DAYS || DEFAULT_MAX_DAYS);
    const maxAge = maxDays * 24 * 60 * 60 * 1000;
    if (Date.now() - parsedState.timestamp > maxAge) {
      console.warn('ViewComfy: Stored state is older than allowed, but keeping for compatibility', {
        age: Date.now() - parsedState.timestamp,
        maxAge,
        maxDays
      });
      // We intentionally keep and return the state instead of clearing it.
    }

    console.log('ViewComfy: Successfully loaded persisted state', {
      workflowsCount: parsedState.viewComfys.length,
      hasDraft: !!parsedState.viewComfyDraft,
      hasCurrent: !!parsedState.currentViewComfy,
      age: Date.now() - parsedState.timestamp
    });

    return parsedState;
  } catch (error) {
    console.warn('ViewComfy: Failed to load persisted state:', error);
    clearPersistedState();
    return null;
  }
};

/**
 * Convert persisted state back to ViewComfy state format
 */
export const convertPersistedStateToViewComfyState = (persistedState: PersistedState): Partial<IViewComfyState> => {
  return {
    appTitle: persistedState.appTitle,
    appImg: persistedState.appImg,
    viewComfys: persistedState.viewComfys.map(vc => ({
      viewComfyJSON: vc.viewComfyJSON,
      workflowApiJSON: vc.workflowApiJSON,
      source: vc.source ?? "local",
      // File objects are lost, but this is acceptable for persistence
    })) as IViewComfy[],
    viewComfyDraft: persistedState.viewComfyDraft ? {
      viewComfyJSON: persistedState.viewComfyDraft.viewComfyJSON,
      workflowApiJSON: persistedState.viewComfyDraft.workflowApiJSON,
      source: persistedState.viewComfyDraft.source ?? "local",
    } as IViewComfyDraft : undefined,
    currentViewComfy: persistedState.currentViewComfy ? {
      viewComfyJSON: persistedState.currentViewComfy.viewComfyJSON,
      workflowApiJSON: persistedState.currentViewComfy.workflowApiJSON,
      source: persistedState.currentViewComfy.source ?? "local",
    } as IViewComfy : undefined,
  };
};

/**
 * Clear persisted state from localStorage
 */
export const clearPersistedState = () => {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEY);
    console.debug('ViewComfy: Cleared persisted state from localStorage');
  }
};

/**
 * Check if there is persisted state available
 */
export const hasPersistedState = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }

  const storedState = localStorage.getItem(STORAGE_KEY);
  return !!storedState;
};
