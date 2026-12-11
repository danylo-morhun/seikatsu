"use client";

import { createContext, useContext } from "react";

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
