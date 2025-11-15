import { type NextRequest, NextResponse } from 'next/server';
import path from 'node:path';
import fs from 'node:fs/promises';
import { missingViewComfyFileError, viewComfyFileName } from '@/app/constants';
import { ErrorBase, ErrorResponseFactory, ErrorTypes } from '@/app/models/errors';
import { auth } from '@clerk/nextjs/server'
import { SettingsService } from '@/app/services/settings-service';
import { ViewComfyService } from '@/app/services/viewcomfy-service';

const errorResponseFactory = new ErrorResponseFactory();

const settingsService = new SettingsService();
const viewComfyService = new ViewComfyService();

export async function GET(request: NextRequest) {

    if (settingsService.isUserManagementEnabled()) {
        const { userId, getToken } = await auth();

        if (!userId) {
            return new Response('Unauthorized', { status: 401 })
        }

        const token = await getToken({ template: "long_token" });
        if (!token) {
            return new Response('Unauthorized: Token is missing', { status: 401 })
        }

        const appId = request.nextUrl.searchParams.get('appId');

        if (!appId) {
            const err = new ErrorBase({
                message: "App ID is required",
                errorType: ErrorTypes.VIEW_MODE_MISSING_APP_ID,
                errors: ["You're missing the App ID in the URL, make sure to copy it from the ViewComfy Dashboard",
                    "If you're a new user you need to get access to the ViewComfy Apps"
                ]
            });
            const responseError = errorResponseFactory.getErrorResponse(err);
            return NextResponse.json(responseError, {
                status: 422,
            });
        }

        try {
            const viewComfyApp = await viewComfyService.getViewComfyApp(appId, token);
            return NextResponse.json({ viewComfyJSON: viewComfyApp.viewComfyJson });
        } catch (error) {
            const responseError = errorResponseFactory.getErrorResponse(error);
            return NextResponse.json(responseError, {
                status: 500,
            });
        }

    } else {
        // Prefer server-managed active workflow, then fall back to root view_comfy.json
        const baseDir = process.cwd();
        const activePath = path.join(baseDir, "server_workflows", "active", "view_comfy.json");
        const archiveDir = path.join(baseDir, "server_workflows", "archive");
        const viewComfyPath = path.join(baseDir, viewComfyFileName);
        try {
            if (await fileExists(activePath)) {
                const fileContent = await fs.readFile(activePath, 'utf8');
                return NextResponse.json({ viewComfyJSON: JSON.parse(fileContent) });
            } else if (await fileExists(viewComfyPath)) {
                const fileContent = await fs.readFile(viewComfyPath, 'utf8');
                return NextResponse.json({ viewComfyJSON: JSON.parse(fileContent) });
            } else {
                // Fallback: pick most recent from archive if available
                try {
                    const entries = await fs.readdir(archiveDir, { withFileTypes: true });
                    const files = entries
                        .filter(e => e.isFile() && e.name.toLowerCase().endsWith(".json"))
                        .map(e => path.join(archiveDir, e.name));
                    // Sort by mtime desc
                    const withTimes = await Promise.all(files.map(async f => ({ f, t: (await fs.stat(f)).mtimeMs })));
                    withTimes.sort((a, b) => b.t - a.t);
                    if (withTimes.length > 0) {
                        const latest = withTimes[0].f;
                        const fileContent = await fs.readFile(latest, "utf8");
                        return NextResponse.json({ viewComfyJSON: JSON.parse(fileContent) });
                    }
                } catch {
                    // ignore archive fallback failures
                }
                // Graceful default to avoid build/runtime errors: return empty config
                return NextResponse.json({ viewComfyJSON: { file_type: "view_comfy", file_version: "1.0.0", version: "0.0.1", appTitle: "", appImg: "", workflows: [] } }, { status: 200 });
            }
        } catch (error) {
            console.error("Files not found");
            console.error(error);

            const missingFiles: string[] = [];
            if (!await fileExists(activePath)) {
                missingFiles.push(`The server-managed active workflow is missing: ${activePath}`);
            }
            if (!await fileExists(viewComfyPath)) {
                missingFiles.push(missingViewComfyFileError);
            }
            try {
                const archExists = await fs.stat(archiveDir).then(() => true).catch(() => false);
                if (!archExists) {
                    missingFiles.push(`No archive directory found at ${archiveDir}`);
                }
            } catch { /* ignore */ }

            // Do not error: return an empty config response so client can proceed without hard-failing
            return NextResponse.json({ viewComfyJSON: { file_type: "view_comfy", file_version: "1.0.0", version: "0.0.1", appTitle: "", appImg: "", workflows: [] }, missing: missingFiles }, { status: 200 });
        }
    }
}

// Helper function to check if a file exists
async function fileExists(filePath: string): Promise<boolean> {
    try {
        await fs.access(filePath);
        return true;
    } catch {
        return false;
    }
}
