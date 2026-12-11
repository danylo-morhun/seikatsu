"use client";

import { GlassLayer, type GlassMaterial } from "../liquid-glass/glass-layer";
import { useLook } from "./look";

/**
 * The kit's glass for a host of your own (a toolbar capsule, a round icon button): put it as
 * the host's first child and mark the host `data-glass-host`. Liquid Glass only; Classic draws
 * nothing, so the host keeps its CSS look. Still glass (no pull): the host holds controls.
 */
export function GlassFill({ material = "clear" }: { material?: GlassMaterial }) {
	return useLook() === "glass" ? <GlassLayer material={material} pull={false} /> : null;
}
