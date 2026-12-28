/**
 * Every allowed value of every choice in a drone spec, as runtime lists. The file loaders validate
 * against these, the docs tables are generated from them, and the type checks at the bottom fail
 * the build if a type in types.ts gains a value that is missing here.
 */
import type { ArmStyle, BodyShape, CameraStyle, Finish, GearStyle, GuardStyle, Pattern, TailStyle, Livery } from './types'

export const BODY_SHAPES = ['capsule', 'box', 'pod', 'tube', 'wedge', 'shell', 'blade', 'hex', 'stack'] as const satisfies readonly BodyShape[]
/** Shapes that only exist on multirotors (open FPV frames). On other airframes they are drawn as a box. */
export const RING_ONLY_SHAPES: readonly BodyShape[] = ['blade', 'stack']
export const GEAR_STYLES = ['skids', 'legs', 'rails', 'none', 'floats', 'tripod'] as const satisfies readonly GearStyle[]
export const TAIL_STYLES = ['conventional', 't_tail', 'v_tail', 'none'] as const satisfies readonly TailStyle[]
export const ARM_STYLES = ['round', 'square', 'plate', 'folding'] as const satisfies readonly ArmStyle[]
export const GUARD_STYLES = ['none', 'guards', 'ducts'] as const satisfies readonly GuardStyle[]
export const CAMERA_STYLES = ['gimbal', 'fpv', 'dual', 'cinema'] as const satisfies readonly CameraStyle[]
export const FINISHES = ['matte', 'satin', 'gloss', 'metallic', 'chrome'] as const satisfies readonly Finish[]
export const PATTERNS = ['solid', 'split', 'stripe', 'digital', 'hazard', 'carbon', 'camo', 'chevron', 'racing', 'tiger', 'checker', 'fade'] as const satisfies readonly Pattern[]
export const PROP_COLOURS = ['black', 'accent', 'white', 'clear'] as const satisfies readonly NonNullable<Livery['props']>[]

// Compile-time completeness: each line errors if the type has a value the list above lacks.
type Covers<T, L extends readonly unknown[]> = [Exclude<T, L[number]>] extends [never] ? true : false
export const COMPLETE: [
  Covers<BodyShape, typeof BODY_SHAPES>, Covers<GearStyle, typeof GEAR_STYLES>, Covers<TailStyle, typeof TAIL_STYLES>,
  Covers<ArmStyle, typeof ARM_STYLES>, Covers<GuardStyle, typeof GUARD_STYLES>, Covers<CameraStyle, typeof CAMERA_STYLES>,
  Covers<Finish, typeof FINISHES>, Covers<Pattern, typeof PATTERNS>, Covers<NonNullable<Livery['props']>, typeof PROP_COLOURS>,
] = [true, true, true, true, true, true, true, true, true]
