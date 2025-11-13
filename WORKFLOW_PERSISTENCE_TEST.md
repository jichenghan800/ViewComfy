/**
 * ViewComfy Workflow Persistence Test Documentation
 *
 * This document outlines how to test the new workflow persistence feature.
 */

# ViewComfy Workflow Persistence Feature

## Overview

Added automatic localStorage-based persistence for workflow state in the ViewComfy editor. Workflows are now automatically saved and restored across browser sessions.

## Features Implemented

### 1. **Automatic State Persistence**
- **Location**: `hooks/use-view-comfy-persistence.tsx`
- **Function**: Automatically saves workflow state to localStorage whenever it changes
- **Storage Key**: `viewcomfy_editor_state`
- **Version Control**: Includes version checking to handle format changes
- **Expiration**: Auto-expires after 7 days to prevent stale data

### 2. **State Restoration**
- **Location**: `app/providers/view-comfy-provider.tsx`
- **Function**: Automatically loads persisted state on app startup
- **Behavior**: Seamlessly restores workflows, app title, and configuration

### 3. **User Notification**
- **Location**: `components/ui/restored-workflow-notification.tsx`
- **Function**: Shows a friendly notification when workflows are restored
- **Features**: Auto-dismisses after 10 seconds, shows workflow count

### 4. **Utility Functions**
- **clearPersistedWorkflows()**: Manually clear all saved data
- **hasPersistedWorkflows()**: Check if saved data exists
- **wasRestoredFromPersistence**: Flag to track restoration events

## Testing Instructions

### **Test 1: Basic Workflow Persistence**

1. **Start the dev server**: `npm run dev` (running on http://localhost:3006)
2. **Open the editor**: Navigate to the ViewComfy editor page
3. **Upload a workflow**: Drag and drop a `workflow_api.json` file
4. **Configure the workflow**: Set up inputs, title, etc.
5. **Refresh the page**: Press F5 or refresh browser
6. **Verify restoration**:
   - Workflow should be automatically restored
   - Blue notification should appear in top-right corner
   - All configuration should be preserved

### **Test 2: Multiple Workflows**

1. **Upload first workflow**: Add and configure workflow A
2. **Add second workflow**: Upload and configure workflow B
3. **Switch between workflows**: Test workflow switcher
4. **Refresh page**: All workflows should be restored
5. **Verify notification**: Should show correct count (e.g., "2 workflows restored")

### **Test 3: App Configuration**

1. **Set app title**: Enter custom app title
2. **Set app image**: Add app image URL
3. **Refresh page**: Title and image should be preserved

### **Test 4: Data Expiration**

1. **Simulate old data**: Manually edit localStorage to set old timestamp
2. **Refresh page**: Old data should be ignored and cleared

### **Test 5: Error Handling**

1. **Corrupt localStorage**: Manually corrupt the JSON data
2. **Refresh page**: Should gracefully handle errors and start fresh

## Browser Developer Tools Testing

Open browser DevTools and check:

### Console Logs
- `ViewComfy: State persisted to localStorage` - when saving
- `ViewComfy: Loaded persisted state from localStorage` - when loading
- `ViewComfy: Restored workflow state from previous session` - when restoring

### Local Storage
- Key: `viewcomfy_editor_state`
- Value: JSON object with version, timestamp, and workflow data

### Example localStorage Data
```json
{
  "version": "1.0.0",
  "timestamp": 1699123456789,
  "appTitle": "My Custom App",
  "appImg": "https://example.com/logo.png",
  "viewComfys": [
    {
      "viewComfyJSON": { "id": "abc123", "title": "My Workflow" },
      "workflowApiJSON": { /* ComfyUI workflow data */ }
    }
  ],
  "viewComfyDraft": { /* current editing state */ },
  "currentViewComfy": { /* active workflow */ }
}
```

## File Changes Made

### New Files
- `hooks/use-view-comfy-persistence.tsx` - Persistence logic
- `components/ui/restored-workflow-notification.tsx` - User notification

### Modified Files
- `app/providers/view-comfy-provider.tsx` - Integration with persistence
- `components/pages/view-comfy/view-comfy-page.tsx` - Notification display

## Technical Details

### Limitations
- **File objects cannot be persisted**: Original uploaded files are lost on refresh (this is acceptable)
- **Single-user**: Persistence is per browser/user, not shared
- **localStorage limits**: Subject to browser storage quotas (~5-10MB typically)

### Benefits
- **Zero configuration**: Works automatically for users
- **Non-intrusive**: Doesn't interfere with existing download/export workflow
- **Reliable**: Handles errors gracefully, auto-expires old data
- **User-friendly**: Clear notifications and utility functions

## Future Enhancements

Potential improvements for future versions:

1. **Cloud Sync**: Integrate with ViewComfy Cloud for cross-device sync
2. **Draft Management**: Multiple named drafts/branches
3. **Export/Import**: Backup/restore to files
4. **Version History**: Track changes over time
5. **Collaborative Editing**: Multi-user support

## Impact

This feature solves the critical issue where users lost their work when accidentally refreshing the page. It makes the editor much more robust and user-friendly while maintaining backward compatibility with existing workflows.