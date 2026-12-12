"use server";

import { requireWorkspace } from "@/features/tsundoku/actions/guard";
import { uploadPrefix } from "@/features/tsundoku/lib/cover-store";
import { putFile } from "@/lib/files";

// The covers the resizer (sharp) reads everywhere; HEIC isn't one of them on the server.
const COVER_TYPES: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
	"image/avif": "avif",
	"image/gif": "gif",
};
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * A cover from the device, stored at once; the form puts its URL in the cover field, and saving
 * the book resizes it like any other cover.
 */
export async function uploadCover(
	formData: FormData,
): Promise<{ error: string } | { success: true; data: { url: string } }> {
	const workspace = await requireWorkspace();
	const file = formData.get("cover");
	if (!(file instanceof File) || file.size === 0) return { error: "Pick an image" };
	const ext = COVER_TYPES[file.type];
	if (!ext) return { error: "Use a JPEG, PNG, WebP, AVIF or GIF image." };
	if (file.size > MAX_BYTES) return { error: "The image must be under 4 MB." };
	try {
		const url = await putFile(`${uploadPrefix(workspace.id)}cover.${ext}`, file, {
			randomSuffix: true,
		});
		return { success: true, data: { url } };
	} catch {
		return { error: "Couldn't upload the cover. Try again in a moment." };
	}
}
