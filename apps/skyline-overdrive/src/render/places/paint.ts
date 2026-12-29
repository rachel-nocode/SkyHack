/** The paint pots shared by everything that is built on, over and beside a road. */
export const STRUCTURE_COLORS = ['#a39c94', '#24282f', '#8d959e', '#f0a92b', '#c23a2c', '#ffd9a0', '#e9eef2', '#59d0ff'] as const

export const CONCRETE = 0
/** On things that stand along the road in many copies, the same pot holds whatever colour each copy brings along. */
export const TINTED = 0
export const DARK_STEEL = 1
export const STEEL = 2
export const AMBER = 3
export const RED = 4
export const WARM_LAMP = 5
export const WHITE = 6
export const COOL_LAMP = 7

/** What a steel mill is painted with, under all the rust. Its lamps are cold and white, so they stand out from the fires. */
export const MILL_COLORS = ['#8d6148', '#5d5552', '#a3968a', '#eba52f', '#a04630', '#cfe6ff', '#ff6a1c', '#ff3a26'] as const

export const MILL = { rust: 0, iron: 1, soot: 2, hazard: 3, oxide: 4, lamp: 5, hot: 6, warning: 7 } as const
