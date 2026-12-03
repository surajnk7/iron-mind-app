export function htmlToRoute(relPath: string): string | null;
export function manifestToRoutes(manifest: unknown): string[];
export function collectRoutes(input: { htmlRoutes?: readonly (string | null)[]; manifestRoutes?: readonly string[]; devOnly?: readonly string[] }): string[];
export function versionOf(buildId: string, assets: readonly string[], routes: readonly string[], workerSource?: string): string;
export function renderServiceWorker(template: string, input: { version: string; assets: readonly string[]; routes: readonly string[] }): string;
