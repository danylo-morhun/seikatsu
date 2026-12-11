import { revalidatePath } from "next/cache";
import { pushToGoogleSoon } from "@/features/calendar/google/push";

/**
 * The shell's pages read every app: the calendar (`/`) and Apps. Any write an app makes that
 * one of them shows calls this beside its own revalidation, so neither goes stale (and the
 * Google calendar, when connected, gets the change).
 */
export function revalidateShell(
	/** Given by a write that seikatsu mirrors to Google (events, cards, booked calls): the
	 * change is sent there once the response is out. */
	workspaceId?: string,
) {
	revalidatePath("/");
	revalidatePath("/apps");
	if (workspaceId) pushToGoogleSoon(workspaceId);
}
