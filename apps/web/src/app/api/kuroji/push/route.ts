import { revalidatePath } from "next/cache";
import { after, type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PUSH_BANKS } from "@/features/kuroji/lib/bank-push";
import { workspaceOfCaptureKey } from "@/features/kuroji/lib/capture-intake";
import { formatCurrency } from "@/features/kuroji/lib/format";
import { recordPush } from "@/features/kuroji/lib/push-intake";
import { sendToWorkspace } from "@/features/pwa/lib/push";
import { revalidateShell } from "@/lib/revalidate";

// An iPhone Shortcut (Settings → Kuroji → Banks & import → Bank notifications) posts the text
// of each bank notification here, with the same key as Apple Pay. A payment books itself: a
// payee seen before into its category, a new one into Uncategorized. Only one with no figure
// to book by waits in the inbox and sends a push.

const bodySchema = z.object({
	bank: z.enum(PUSH_BANKS.map((b) => b.id)),
	text: z.string().max(2_000),
});

export async function POST(req: NextRequest) {
	const key = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
	const owner = key ? await workspaceOfCaptureKey(key) : null;
	if (!owner) return NextResponse.json({ error: "Unknown key" }, { status: 401 });

	const parsed = bodySchema.safeParse(await req.json().catch(() => null));
	if (!parsed.success) return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

	const result = await recordPush(owner, parsed.data.bank, parsed.data.text);
	if (result.status === "unread" || result.status === "off") {
		return NextResponse.json({ status: result.status });
	}
	if (!("capture" in result)) return NextResponse.json({ status: "ok" });

	const { capture, status } = result;
	after(async () => {
		revalidatePath("/kuroji", "layout");
		revalidateShell();
		if (status !== "waiting") return;
		await sendToWorkspace(owner.id, {
			title: `${formatCurrency(Number(capture.amount), capture.currency)} · ${capture.merchant}`,
			body: "Tap to add it to Kuroji",
			url: `/kuroji?capture=${capture.id}`,
			tag: `capture:${capture.id}`,
		});
	});
	return NextResponse.json({ status: "ok" }, { status: 201 });
}
