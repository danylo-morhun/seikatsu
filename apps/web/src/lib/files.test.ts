import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fileKey } from "./file-keys";
import { deleteFiles, putFile, readStoredFile } from "./files";

let dir: string;
beforeAll(async () => {
	dir = await mkdtemp(path.join(tmpdir(), "files-"));
	process.env.FILES_DIR = dir;
	process.env.AUTH_URL = "https://app.test/";
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe("file store", () => {
	it("keeps, serves and deletes a file", async () => {
		const url = await putFile("a/b c.pdf", Buffer.from("%PDF-1"));
		expect(url).toBe("https://app.test/files/a/b%20c.pdf");
		expect((await readStoredFile("a/b c.pdf"))?.toString()).toBe("%PDF-1");
		await deleteFiles(url);
		expect(await readStoredFile("a/b c.pdf")).toBeNull();
	});

	it("gives every random-suffixed write its own name", async () => {
		const one = await putFile("h/p.jpg", Buffer.from("1"), { randomSuffix: true });
		const two = await putFile("h/p.jpg", Buffer.from("2"), { randomSuffix: true });
		expect(one).not.toBe(two);
		expect((await readStoredFile(fileKey(one) ?? ""))?.toString()).toBe("1");
	});

	it("never leaves its folder", async () => {
		await expect(putFile("../x.txt", Buffer.from("x"))).rejects.toThrow();
		expect(await readStoredFile("../../etc/passwd")).toBeNull();
	});
});
