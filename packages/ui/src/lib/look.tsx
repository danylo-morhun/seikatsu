"use client";

import { createContext, useContext } from "react";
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

export const LookProvider = LookContext.Provider;

export function useLook(): Look {
	return useContext(LookContext);
}
