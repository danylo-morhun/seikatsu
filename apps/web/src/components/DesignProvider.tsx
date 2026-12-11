"use client";

import { LookProvider } from "@seikatsu/ui";
import { LIGHT, setGlassTempo } from "@seikatsu/ui/liquid-glass/engine";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { DESIGN_COOKIE, type Design } from "@/lib/design";

// The kit's motion at Emil Kowalski's timings, as the rest of the app moves (Motion rules).
setGlassTempo("quick");
// No press light on surfaces: over a large pane (a dialog, a menu) a soft white light where each
// click lands, fading out after it, reads as flicker. Buttons keep their own press flash.
LIGHT.on = false;

const DesignContext = createContext<{ design: Design; setDesign: (design: Design) => void }>({
	design: "glass",
	setDesign: () => {},
});

/**
 * The look for components that render differently, not just restyle (header tabs, the phone
 * tab bar, the sidebar). Seeded from the cookie on the server, so it never changes after mount
 * unless the user switches it.
 */
export function DesignProvider({
	initial,
	children,
}: {
	initial: Design;
	children: React.ReactNode;
}) {
	const [design, setState] = useState(initial);
	const setDesign = useCallback((next: Design) => {
		document.cookie = `${DESIGN_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
		document.documentElement.dataset.design = next;
		setState(next);
	}, []);
	const value = useMemo(() => ({ design, setDesign }), [design, setDesign]);
	return (
		<DesignContext.Provider value={value}>
			{/* The shared components (@seikatsu/ui) draw glass or classic from this. */}
			<LookProvider value={design}>{children}</LookProvider>
		</DesignContext.Provider>
	);
}

export function useDesign() {
	return useContext(DesignContext);
}
