import type { Formatted } from '@omd/math-core'

/** Native MathML from the engine, which escapes every identifier it emits. */
export function MathView({ value }: { value: Formatted }) {
  return (
    <span
      className="math"
      aria-label={value.text}
      role="math"
      dangerouslySetInnerHTML={{ __html: `<math aria-hidden="true">${value.mathml}</math>` }}
    />
  )
}
