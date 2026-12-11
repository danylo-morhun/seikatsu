// "Later"'s inputs, shared by the actions and the offline replay (pwa/lib/registry).

import { z } from "zod";

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A queue key: `app:…`, short. */
const key = z
	.string()
	.min(3)
	.max(200)
	.regex(/^[a-z]+:[^\s]+$/);

export const snoozeSchema = z.object({ key, until: daySchema });
export const unsnoozeSchema = z.object({ key });
