// Links to stored files (lib/files.ts): `<origin>/files/<key>`. Pure, so it's safe anywhere.

const PREFIX = "/files/";

export function fileUrl(origin: string, key: string): string {
	return `${origin}${PREFIX}${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** The key of a stored file's link (any origin: dev reads prod's rows), or null. */
export function fileKey(url: string | null | undefined): string | null {
	if (!url) return null;
	try {
		const { pathname } = new URL(url);
		if (!pathname.startsWith(PREFIX)) return null;
		const key = pathname.slice(PREFIX.length).split("/").map(decodeURIComponent).join("/");
		return key.split("/").some((part) => part === "" || part === "." || part === "..") ? null : key;
	} catch {
		return null;
	}
}

export const isStoredFile = (url: string | null | undefined) => fileKey(url) != null;

/** `a/b.jpg` → `a/b-<suffix>.jpg`. */
export function withSuffix(key: string, suffix: string): string {
	const dot = key.lastIndexOf(".");
	return dot > key.lastIndexOf("/")
		? `${key.slice(0, dot)}-${suffix}${key.slice(dot)}`
		: `${key}-${suffix}`;
}

const TYPES: Record<string, string> = {
	avif: "image/avif",
	gif: "image/gif",
	heic: "image/heic",
	heif: "image/heif",
	jpeg: "image/jpeg",
	jpg: "image/jpeg",
	png: "image/png",
	webp: "image/webp",
	pdf: "application/pdf",
	doc: "application/msword",
	docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** What a stored file is served as. Anything else (SVG included) downloads, never runs. */
export function fileType(key: string): string {
	const ext = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
	return TYPES[ext] ?? "application/octet-stream";
}
