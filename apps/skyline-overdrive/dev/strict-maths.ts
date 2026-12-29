/**
 * Makes a computer's graphics as strict as a phone's. Some sums have no answer, like raising a number below
 * zero to a power. Computers quietly make one up. Phones say "not a number", and draw a black dot.
 */

interface Sum {
  name: string
  takes: readonly string[]
  /** When it has no answer, written for the graphics card. */
  hopeless(...given: string[]): string
}

const SUMS: readonly Sum[] = [
  { name: 'pow', takes: ['a', 'b'], hopeless: (a, b) => `${a} < 0.0 || (${a} == 0.0 && ${b} <= 0.0)` },
  { name: 'sqrt', takes: ['a'], hopeless: (a) => `${a} < 0.0` },
  { name: 'inversesqrt', takes: ['a'], hopeless: (a) => `${a} <= 0.0` },
  { name: 'log', takes: ['a'], hopeless: (a) => `${a} <= 0.0` },
  { name: 'log2', takes: ['a'], hopeless: (a) => `${a} <= 0.0` },
  { name: 'acos', takes: ['a'], hopeless: (a) => `abs(${a}) > 1.0` },
  { name: 'asin', takes: ['a'], hopeless: (a) => `abs(${a}) > 1.0` },
]
const PARTS = { float: [''], vec2: ['.x', '.y'], vec3: ['.x', '.y', '.z'], vec4: ['.x', '.y', '.z', '.w'] }
const NOT_A_NUMBER = 'uintBitsToFloat(0x7fc00000u)'

const strict = ({ name, takes, hopeless }: Sum) => Object.entries(PARTS).map(([type, parts]) => {
  const answers = parts.map((part) => {
    const given = takes.map((letter) => letter + part)
    return `(${hopeless(...given)}) ? ${NOT_A_NUMBER} : ${name}(${given.join(', ')})`
  })
  return `${type} strict_${name}(${takes.map((letter) => `${type} ${letter}`).join(', ')}) { return ${type}(${answers.join(', ')}); }`
})

/** Something with no length points nowhere. */
const strictNormalize = ['vec2', 'vec3', 'vec4'].map((type) =>
  `${type} strict_normalize(${type} a) { float square = dot(a, a); return square > 1.2e-38 ? a / sqrt(square) : ${type}(${NOT_A_NUMBER}); }`)

const PROLOGUE = [
  ...SUMS.flatMap(strict), ...strictNormalize,
  ...[...SUMS.map(({ name }) => name), 'normalize'].map((name) => `#define ${name} strict_${name}`),
].join('\n')

/** Call this before anything is drawn. Every shader made afterwards gets the strict sums. */
export function beStrict(): void {
  const { shaderSource } = WebGL2RenderingContext.prototype
  WebGL2RenderingContext.prototype.shaderSource = function strictSource(shader, source) {
    const lines = source.split('\n')
    const last = lines.findLastIndex((line) => /^\s*precision\s/.test(line))
    if (last >= 0) lines.splice(last + 1, 0, PROLOGUE)
    shaderSource.call(this, shader, lines.join('\n'))
  }
}
