/**
 * The springs from globals.css (`--ease-spring`, `--ease-spring-snap`) for motion driven from
 * JS: dnd-kit's sort transitions and drop (WAAPI takes no `var()`). `motion.test.ts` keeps these
 * equal to the CSS tokens.
 */

/** Damping 0.62, ~8% past and back: things that open or land under the pointer. Use ~600 ms. */
export const SPRING =
	"linear(0, 0.039, 0.138, 0.27, 0.415, 0.559, 0.691, 0.805, 0.898, 0.97, 1.021, 1.056, 1.075, 1.083, 1.082, 1.076, 1.065, 1.054, 1.041, 1.03, 1.02, 1.011, 1.005, 1, 0.996, 0.994, 0.993, 0.993, 0.993, 0.994, 0.995, 0.996, 0.997, 0.998, 0.999, 1)";

/** Response 0.35 s, damping 0.78, 2% past: menus, thumbs, rows sliding into place. Use ~400 ms. */
export const SPRING_SNAP =
	"linear(0, 0.046, 0.154, 0.289, 0.43, 0.563, 0.679, 0.775, 0.852, 0.91, 0.952, 0.982, 1.001, 1.012, 1.018, 1.02, 1.019, 1.017, 1.015, 1.012, 1.009, 1.007, 1.005, 1.003, 1)";

/** Neighbours making room while a row or card is dragged (dnd-kit `useSortable`). */
export const SORT_TRANSITION = { duration: 320, easing: SPRING_SNAP };
