import { describe, expect, it } from "vitest";
import { fileKey, fileType, fileUrl, isStoredFile, withSuffix } from "./file-keys";

describe("file links", () => {
	it("round-trips a key with spaces", () => {
		const url = fileUrl("https://app.test", "kyuu-resumes/u1/1-My CV.pdf");
		expect(url).toBe("https://app.test/files/kyuu-resumes/u1/1-My%20CV.pdf");
		expect(fileKey(url)).toBe("kyuu-resumes/u1/1-My CV.pdf");
	});

	it("reads links from any origin, nothing else", () => {
		expect(fileKey("http://localhost:3000/files/a/b.webp")).toBe("a/b.webp");
		expect(isStoredFile("https://shop.test/a.jpg")).toBe(false);
		expect(isStoredFile("not a url")).toBe(false);
		expect(isStoredFile(null)).toBe(false);
	});

	it("refuses keys that leave the folder", () => {
		expect(fileKey("https://app.test/files/a/..%2Fb")).toBeNull();
		expect(fileKey("https://app.test/files/a//b")).toBeNull();
	});

	it("puts the suffix before the extension", () => {
		expect(withSuffix("h/w/1.jpg", "x")).toBe("h/w/1-x.jpg");
		expect(withSuffix("h.d/file", "x")).toBe("h.d/file-x");
	});

	it("never serves an SVG as an image", () => {
		expect(fileType("a/b.PNG")).toBe("image/png");
		expect(fileType("a/b.svg")).toBe("application/octet-stream");
	});
});
