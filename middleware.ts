import { NextResponse, type NextRequest } from "next/server";

export default async function middleware(request: NextRequest) {
    const userManagementEnabled = process.env.NEXT_PUBLIC_USER_MANAGEMENT === "true";
    if (!userManagementEnabled) {
        // No user management: no-op middleware
        return NextResponse.next();
    }
    // Dynamically import Clerk only when needed to avoid requiring keys in disabled mode
    const { clerkMiddleware, createRouteMatcher } = await import("@clerk/nextjs/server");
    const isPublicRoute = createRouteMatcher(["/login(.*)"]);
    const handler = clerkMiddleware(async (auth, req) => {
        const { userId, redirectToSignIn } = await auth();
        if (!userId && !isPublicRoute(req)) {
            return redirectToSignIn();
        }
        return NextResponse.next();
    });
    // Call the generated middleware
    // @ts-expect-error Clerk types expect NextFetchEvent but it's optional here
    return handler(request);
}

export const config = {
    matcher: [
        // Skip Next.js internals and all static files, unless found in search params
        "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
        // Always run for API routes
        "/(api|trpc)(.*)",
    ],
};
