# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ViewComfy is a Next.js application that converts ComfyUI workflows into user-friendly web applications. It provides two main interfaces:
- **Form Editor**: Parse ComfyUI workflow_api.json files and configure which inputs to expose
- **Playground**: A simplified UI for running workflows, deployable as standalone web apps

The app can connect to:
- Local ComfyUI installations via WebSocket
- ViewComfy Cloud serverless infrastructure via API endpoints

## Core Architecture

### Application Modes

The app operates in different modes controlled by environment variables:

- **View Mode** (`NEXT_PUBLIC_VIEW_MODE="true"`): Runs as a standalone web app using a `view_comfy.json` file
- **Editor Mode** (default): Full editor with form builder and playground
- **User Management** (`NEXT_PUBLIC_USER_MANAGEMENT="true"`): Enables Clerk authentication (typically used with View Mode)

### Key Directories

- `app/` - Next.js App Router structure
  - `api/` - API routes for ComfyUI and ViewComfy Cloud integration
  - `services/` - Core services (ComfyUIService, ViewComfyService, ComfyUIAPIService)
  - `models/` - Data models (ComfyWorkflow, errors)
  - `interfaces/` - TypeScript interfaces
  - `providers/` - React context providers (ViewComfyProvider, SocketProvider)
  - `helpers/` - Utility functions (ComfyErrorHandler)
- `components/` - React components
  - `pages/` - Page-level components (playground, view-comfy form editor)
  - `ui/` - shadcn/ui components
  - `view-comfy/` - ViewComfy-specific UI components
- `comfy/` - Runtime storage for ComfyUI workflows and inputs
  - `inputs/` - Uploaded input files (images, masks, etc.)
  - `workflows/` - Generated workflow JSON files during execution
- `hooks/` - Custom React hooks
- `lib/` - Utility libraries
  - `workflow-api-parser.ts` - Parses ComfyUI workflow_api.json into ViewComfy format

### Data Flow

1. **Workflow Processing**:
   - User uploads `workflow_api.json` → `workflowAPItoViewComfy()` parses it
   - Creates `view_comfy.json` with input configuration
   - ViewComfyProvider manages state via React Context

2. **Execution**:
   - User submits form → API route (`/api/comfy` or `/api/viewcomfy`) receives request
   - ComfyUIService creates ComfyWorkflow instance
   - ComfyWorkflow writes files to `comfy/inputs/` and `comfy/workflows/`
   - ComfyUIAPIService communicates with ComfyUI (local or cloud)
   - Results stream back as binary data (images/videos)

3. **ViewComfy Cloud Integration**:
   - Uses `VIEWCOMFY_CLIENT_ID` and `VIEWCOMFY_CLIENT_SECRET` for authentication
   - ViewComfyService fetches app configurations from cloud API
   - Supports user management with Clerk integration

### view_comfy.json Structure

**CRITICAL**: When editing `view_comfy.json` files:
- **NEVER modify `workflowApiJSON`** - this is the ComfyUI workflow definition
- **ONLY edit `viewComfyJSON`** - this defines the UI configuration
- Structure:
  - `inputs[]` - Main form inputs (always visible)
  - `advancedInputs[]` - Collapsible advanced options
  - Each input has `workflowPath` array mapping to `workflowApiJSON` nodes
  - Supported `valueType`: string, number, float, boolean, image, video, audio, long-text, seed, select, slider, image-mask

### ComfyUI Integration

The app communicates with ComfyUI through:
- **WebSocket** (local): Real-time progress updates during generation
- **HTTP API**: Queue prompts, upload files, fetch results
- **File I/O**: Workflow files written to `comfy/workflows/`, input files to `comfy/inputs/`

Key services:
- `ComfyUIAPIService`: Low-level ComfyUI API client
- `ComfyUIService`: High-level orchestration, streaming results
- `ComfyWorkflow`: Workflow manipulation (set inputs, upload files)

### Error Handling

- Custom error classes in `app/models/errors.ts`: `ComfyError`, `ComfyWorkflowError`, `ErrorBase`
- `ComfyErrorHandler`: Parses ComfyUI error responses
- `ErrorResponseFactory`: Converts errors to API responses

## Development Commands

### Development Server
```bash
npm run dev
```
Starts Next.js dev server on port 9188 with Node.js inspector enabled for debugging.

### Build
```bash
npm run build
```
Creates production build. Required before `npm start`.

### Production Server
```bash
npm run start
```
Runs production build.

### Linting
```bash
npm run lint
```
Runs Next.js ESLint checks.

## Testing Workflows Locally

1. Start ComfyUI locally (default: http://localhost:8188)
2. Configure `.env`:
   ```bash
   COMFYUI_API_URL="localhost:8188"
   COMFYUI_SECURE="false"
   ```
3. Export workflow from ComfyUI as `workflow_api.json` (not workflow.json)
4. Run `npm run dev` and drag workflow into Form Editor
5. Configure inputs and test in Playground

## Environment Variables

### ComfyUI Connection
- `COMFYUI_API_URL`: ComfyUI server address (e.g., "localhost:8188")
- `COMFYUI_SECURE`: Use HTTPS/WSS ("true"/"false")
- `COMFY_OUTPUT_DIR`: Override ComfyUI output directory path

### ViewComfy Cloud
- `VIEWCOMFY_CLIENT_ID`: Cloud API authentication
- `VIEWCOMFY_CLIENT_SECRET`: Cloud API authentication
- `VIEWCOMFY_CLOUD_API_URL`: Cloud API endpoint URL

### Application Mode
- `NEXT_PUBLIC_VIEW_MODE`: Enable standalone app mode
- `VIEW_COMFY_FILE_NAME`: Custom view_comfy.json filename (default: "view_comfy.json")
- `NEXT_PUBLIC_USER_MANAGEMENT`: Enable Clerk authentication
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk public key
- `CLERK_SECRET_KEY`: Clerk secret key

## UI Component Guidelines

This project uses:
- **shadcn/ui**: Base component library built on Radix UI primitives
- **TailwindCSS**: Styling with CSS variables for theming
- **Framer Motion**: Animations
- **React Hook Form + Zod**: Form handling and validation

### Component Patterns (from cursor rules)
- Use `forwardRef` for interactive components
- Implement TypeScript interfaces for all props
- Use CVA (class-variance-authority) for variant management
- Follow shadcn/ui conventions and naming
- Support dark mode through CSS variables (e.g., `hsl(var(--primary))`)
- Implement proper ARIA labels and keyboard navigation
- Use composition over prop drilling

### Code Style
- Use early returns for readability
- Use Tailwind classes exclusively (no inline CSS)
- Name event handlers with "handle" prefix (e.g., `handleClick`)
- Use `const` for functions: `const functionName = () => {}`
- Define TypeScript types for all functions

## Key Workflows to Understand

### Adding Support for New ComfyUI Node Types

To support a new ComfyUI node type in the form editor:

1. Edit `lib/workflow-api-parser.ts` in the `workflowAPItoViewComfy()` function
2. Add a new `case` in the switch statement for the node's `class_type`
3. Parse the node's inputs and map them to IInputField objects
4. Assign appropriate `valueType` (e.g., "string", "select", "image")
5. Decide if it should go in `basicInputs` or `advancedInputs`

### Handling Custom Input Types

When adding support for new input types:

1. Define the type in `IInputField.valueType` in `lib/workflow-api-parser.ts`
2. Handle file uploads in `ComfyWorkflow.setViewComfy()` (app/models/comfy-workflow.ts)
3. Add UI component support in the playground form components
4. Update `parseInputField()` function to recognize the new type

## Docker Deployment

Build with environment variables as build args:
```bash
docker build \
  --build-arg NEXT_PUBLIC_VIEW_MODE="true" \
  --build-arg NEXT_PUBLIC_USER_MANAGEMENT="true" \
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="your-key" \
  -t viewcomfy .
```

Run:
```bash
docker run -it --name viewcomfy-container -p 9188:9188 viewcomfy
```

## Important Notes

- The app uses TypeScript strict mode - all types must be properly defined
- Sentry is configured for error monitoring (configured in next.config.mjs)
- Socket.io is used for real-time WebSocket communication with ComfyUI
- Images are configured to allow remote patterns from any hostname (for flexibility with various storage solutions)
- The build output is set to "standalone" for optimal containerization
