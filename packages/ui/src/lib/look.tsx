"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { LIGHT, setGlassTempo } from "../liquid-glass/engine";

// The kit's settings, set here beside the kit's own imports so they reach the one engine every
// glass uses. Motion at Emil Kowalski's timings, as the rest of the app moves (Motion rules).
setGlassTempo("quick");
// No press light on surfaces: over a large pane (a dialog, a menu) a soft white light where each
// click lands, fading out after it, reads as flicker. Buttons keep their own press flash.
LIGHT.on = false;

/**
 * The app's look, as the shared components see it: `glass` draws controls and raised surfaces
 * with the Liquid Glass kit (`../liquid-glass`, WebGL2), `classic` with plain CSS. The app's
 * DesignProvider feeds it; without one (tests, stories) everything is classic.
 */
export type Look = "glass" | "classic";

const LookContext = createContext<Look>("classic");

/** Renderers that draw WebGL on the CPU: the kit's glass there starves the page (each glass
 * repaints its picture of the page in software), so it is not drawn at all. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

let hardware: boolean | undefined;
/** Whether WebGL2 runs on a GPU here. Asked once; the test context is let go at once. */
function hasHardwareGl(): boolean {
	if (hardware !== undefined) return hardware;
	const gl = document.createElement("canvas").getContext("webgl2");
	const info = gl?.getExtension("WEBGL_debug_renderer_info");
	const renderer = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
	gl?.getExtension("WEBGL_lose_context")?.loseContext();
	hardware = !!gl && !SOFTWARE.test(renderer);
	return hardware;
}

export const LookProvider = LookContext.Provider;

const never = () => () => {};

/**
 * The look for this component. Liquid Glass draws with the kit only where WebGL2 runs on a GPU;
 * elsewhere (no WebGL2, or a software renderer such as a headless browser's) it keeps its CSS
 * glass, as the kit itself does without WebGL2. Each component asks for itself: it hydrates with
 * the server's answer (a GPU) and React re-renders it alone right after. A shared context that
 * changed after hydration would reach parts of the page still waiting to hydrate, whose server
 * HTML would then no longer match.
 */
export function useLook(): Look {
	const look = useContext(LookContext);
	const gpu = useSyncExternalStore(never, hasHardwareGl, () => true);
	return look === "glass" && gpu ? "glass" : "classic";
}
