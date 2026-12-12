// Uploaded and copied files (covers, photos, resumes, avatars) live on the server's disk under
// FILES_DIR and are served by app/files/[...path]/route.ts. A link is absolute (AUTH_URL), so
// it works in forms that want a URL and outside the app. Server only.

import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileKey, fileUrl, withSuffix } from "@/lib/file-keys";

const root = () => path.resolve(process.env.FILES_DIR ?? ".files");
const origin = () => (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");

/** The file's place on disk, or null for a key that would leave the folder. */
function onDisk(key: string): string | null {
	const base = root();
	const full = path.resolve(base, key);
	return full.startsWith(base + path.sep) ? full : null;
}

/**
 * Keeps a file and returns its link. `randomSuffix` gives every write its own name, so a
 * link can't be guessed and a second upload never replaces the first.
 */
export async function putFile(
	key: string,
	body: Blob | Buffer | Uint8Array,
	{ randomSuffix = false }: { randomSuffix?: boolean } = {},
): Promise<string> {
	const name = randomSuffix ? withSuffix(key, randomBytes(9).toString("base64url")) : key;
	const full = onDisk(name);
	if (!full) throw new Error(`bad file key: ${key}`);
	const bytes = body instanceof Blob ? new Uint8Array(await body.arrayBuffer()) : body;
	await mkdir(path.dirname(full), { recursive: true });
	await writeFile(full, bytes);
	return fileUrl(origin(), name);
}

/** Removes stored files by link; links to anything else are skipped. */
export async function deleteFiles(urls: string | string[]): Promise<void> {
	const list = Array.isArray(urls) ? urls : [urls];
	await Promise.all(
		list.map((url) => {
			const key = fileKey(url);
			const full = key && onDisk(key);
			return full ? rm(full, { force: true }) : undefined;
		}),
	);
}

/** A stored file's bytes, or null when it isn't there. */
export async function readStoredFile(key: string): Promise<Buffer | null> {
	const full = onDisk(key);
	return full ? readFile(full).catch(() => null) : null;
}
