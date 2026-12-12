// A want's photos (its own and each link's), copied from the shops into our file store:
// shop links rot. Not a "use server" module — runs inside actions (often in `after()`).

import { db, eq, type HoshiiLink, hoshiiItems } from "@seikatsu/db";
import { fetchImage, publicUrl } from "@/features/hoshii/lib/fetch-web";
import { fileKey, isStoredFile } from "@/lib/file-keys";
import { deleteFiles, putFile } from "@/lib/files";

type Photos = { imageUrl: string | null; links: HoshiiLink[] };

export const isStoredPhoto = (url: string | null) => isStoredFile(url);

/** Ours to delete: a copy or upload in this workspace's folder. */
export function isOwnPhoto(url: string | null, workspaceId: string): url is string {
	return fileKey(url)?.startsWith(`hoshii/${workspaceId}/`) ?? false;
}

/** Every photo a want shows: its own and its links'. */
export function photosOf(item: Photos): Set<string> {
	const urls = [item.imageUrl, ...item.links.map((l) => l.imageUrl)];
	return new Set(urls.filter((u): u is string => u != null));
}

async function copy(itemId: string, workspaceId: string, imageUrl: string) {
	const url = publicUrl(imageUrl);
	if (!url) return null;
	try {
		const { bytes, ext } = await fetchImage(url);
		return await putFile(`hoshii/${workspaceId}/${itemId}.${ext}`, Buffer.from(bytes), {
			randomSuffix: true,
		});
	} catch (error) {
		console.warn("[hoshii] photo not copied", error);
		return null;
	}
}

/** Copies the shops' photos and points the want at the copies. Failures keep the shop's link. */
export async function keepPhotos(itemId: string, workspaceId: string, item: Photos) {
	const shop = [...photosOf(item)].filter((u) => !isStoredPhoto(u));
	if (shop.length === 0) return;
	const copies = new Map<string, string>();
	await Promise.all(
		shop.map(async (u) => {
			const stored = await copy(itemId, workspaceId, u);
			if (stored) copies.set(u, stored);
		}),
	);
	if (copies.size === 0) return;

	// Swap in what's still there (an edit may have changed it meanwhile).
	const [row] = await db
		.select({ imageUrl: hoshiiItems.imageUrl, links: hoshiiItems.links })
		.from(hoshiiItems)
		.where(eq(hoshiiItems.id, itemId))
		.limit(1);
	const swap = (u: string | null) => (u && copies.get(u)) || u;
	const swapped = row && {
		imageUrl: swap(row.imageUrl),
		links: row.links.map((l) => ({ ...l, imageUrl: swap(l.imageUrl) })),
	};
	if (swapped) await db.update(hoshiiItems).set(swapped).where(eq(hoshiiItems.id, itemId));
	const used = swapped ? photosOf(swapped) : new Set<string>();
	const unused = [...copies.values()].filter((c) => !used.has(c));
	if (unused.length > 0) await deleteFiles(unused).catch(() => {});
}

/** The copies an edit or delete left behind. */
export async function dropPhotos(before: Photos, after: Photos | null, workspaceId: string) {
	const kept = after ? photosOf(after) : new Set<string>();
	const gone = [...photosOf(before)].filter((u) => !kept.has(u) && isOwnPhoto(u, workspaceId));
	if (gone.length === 0) return;
	try {
		await deleteFiles(gone);
	} catch (error) {
		console.warn("[hoshii] photos not deleted", error);
	}
}
