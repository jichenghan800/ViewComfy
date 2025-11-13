import { useEffect, useRef } from 'react';
import { IViewComfyState, IViewComfyDraft, IViewComfy } from '@/app/providers/view-comfy-provider';

const STORAGE_KEY = 'viewcomfy_editor_state';
const STORAGE_VERSION = '1.0.0';

interface PersistedState {
  version: string;
  timestamp: number;
  appTitle?: string;
  appImg?: string;
  viewComfys: Array<{
    viewComfyJSON: any;
    workflowApiJSON?: any;
    // Note: File objects cannot be serialized, so we'll exclude them
  }>;
  viewComfyDraft?: {
    viewComfyJSON: any;
    workflowApiJSON?: any;
  };
  currentViewComfy?: {
    viewComfyJSON: any;
    workflowApiJSON?: any;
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

    const stateToSave: PersistedState = {
      version: STORAGE_VERSION,
      timestamp: Date.now(),
      appTitle: state.appTitle,
      appImg: state.appImg,
      viewComfys: state.viewComfys.map(vc => ({
        viewComfyJSON: vc.viewComfyJSON,
        workflowApiJSON: vc.workflowApiJSON,
        // Exclude file objects as they can't be serialized
      })),
      viewComfyDraft: state.viewComfyDraft ? {
        viewComfyJSON: state.viewComfyDraft.viewComfyJSON,
        workflowApiJSON: state.viewComfyDraft.workflowApiJSON,
      } : undefined,
      currentViewComfy: state.currentViewComfy ? {
        viewComfyJSON: state.currentViewComfy.viewComfyJSON,
        workflowApiJSON: state.currentViewComfy.workflowApiJSON,
      } : undefined,
    };

    const serializedState = JSON.stringify(stateToSave);

    // Only save if state has actually changed
    if (serializedState !== lastSavedStateRef.current) {
      try {
        localStorage.setItem(STORAGE_KEY, serializedState);
        lastSavedStateRef.current = serializedState;
        console.debug('ViewComfy: State persisted to localStorage');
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
    return null;
  }

  try {
    const storedState = localStorage.getItem(STORAGE_KEY);
    if (!storedState) {
      return null;
    }

    const parsedState: PersistedState = JSON.parse(storedState);

    // Validate version compatibility
    if (parsedState.version !== STORAGE_VERSION) {
      console.warn('ViewComfy: Stored state version mismatch, ignoring');
      return null;
    }

    // Check if state is not too old (e.g., older than 7 days)
    const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds
    if (Date.now() - parsedState.timestamp > maxAge) {
      console.warn('ViewComfy: Stored state is too old, ignoring');
      clearPersistedState();
      return null;
    }

    console.debug('ViewComfy: Loaded persisted state from localStorage');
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
      // File objects are lost, but this is acceptable for persistence
    })) as IViewComfy[],
    viewComfyDraft: persistedState.viewComfyDraft ? {
      viewComfyJSON: persistedState.viewComfyDraft.viewComfyJSON,
      workflowApiJSON: persistedState.viewComfyDraft.workflowApiJSON,
    } as IViewComfyDraft : undefined,
    currentViewComfy: persistedState.currentViewComfy ? {
      viewComfyJSON: persistedState.currentViewComfy.viewComfyJSON,
      workflowApiJSON: persistedState.currentViewComfy.workflowApiJSON,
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