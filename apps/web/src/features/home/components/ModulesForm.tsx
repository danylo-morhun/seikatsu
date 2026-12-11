"use client";

import { Checkbox, Label } from "@seikatsu/ui";
import { useId, useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setModuleOn } from "@/features/home/actions/apps";
import { APPS_CONFIG } from "@/lib/app-themes";
import { APP_HREFS, type ModuleHref, modulesOn } from "@/lib/modules";

const ROWS = APP_HREFS.map((href) => ({
	href,
	kanji: APPS_CONFIG[href].kanji,
	name: `${APPS_CONFIG[href].name} · ${APPS_CONFIG[href].label}`,
	detail: APPS_CONFIG[href].pitch,
}));

/** Which apps are on. Saves as you go; off hides one everywhere, its data kept. */
export function ModulesForm({ off: saved }: { off: string[] }) {
	const id = useId();
	const [, startTransition] = useTransition();
	const [off, setOff] = useOptimistic(saved, (list, p: { href: ModuleHref; on: boolean }) =>
		p.on ? list.filter((h) => h !== p.href) : [...list, p.href],
	);
	const on = modulesOn(off);

	function toggle(href: ModuleHref, next: boolean) {
		startTransition(async () => {
			setOff({ href, on: next });
			const result = await setModuleOn(href, next).catch(() => ({
				error: "Couldn't save. Check your connection.",
			}));
			if ("error" in result) toast.error(result.error);
		});
	}

	return (
		<ul className="inset-group">
			{ROWS.map((row) => (
				<li key={row.href} className="flex items-start gap-3 py-3">
					<Checkbox
						id={`${id}-${row.href}`}
						checked={on.includes(row.href)}
						onCheckedChange={(checked) => toggle(row.href, checked === true)}
						className="mt-0.5"
					/>
					<div className="min-w-0 flex-1">
						<Label htmlFor={`${id}-${row.href}`} className="text-sm font-normal">
							<span aria-hidden className="mr-1.5 text-muted-foreground">
								{row.kanji}
							</span>
							{row.name}
						</Label>
						<p className="mt-0.5 text-sm text-muted-foreground">{row.detail}</p>
					</div>
				</li>
			))}
		</ul>
	);
}
