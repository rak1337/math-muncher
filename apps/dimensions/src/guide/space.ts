// Worlds about shape and counting: higher dimensions, linear maps, surfaces, whole numbers and chance.
import { type Entry, n2, num } from './types.ts'

export const SPACE: Record<string, Entry> = {
  hyperspace: {
    about: 'Shapes in four to eight dimensions, turned and projected down to the screen, or sliced by a moving hyperplane.',
    act: 'Pick a family and a dimension. Spin turns the shape through planes we cannot see; slice cuts it.',
    topics: {
      _: {
        name: 'Higher dimensions',
        see: 'A shadow. Just as a cube drawn on paper looks like two squares joined at the corners, a tesseract drawn in 3D looks like two cubes joined.',
        how: ['Each new dimension adds a direction at right angles to all the others. You cannot point to it, but the coordinates do not care.', 'In 4D, rotation happens in a plane rather than around an axis. A rotation in the xw plane leaves y and z alone, so parts of the shape seem to turn inside out as they pass through each other.', 'A slice of a shape by a hyperplane is one dimension lower: slicing a tesseract corner first gives a tetrahedron that grows, becomes an octahedron, and shrinks again.'],
        try: ['Slice a cube family at dimension 4 and sweep the cut.', 'Compare the vertex counts: cubes have 2ⁿ, simplices n + 1, cross-polytopes 2n.'],
        real: ['Data with many measurements per item lives in high dimensions; machine learning works there routinely.', 'Error-correcting codes place messages at the corners of high-dimensional cubes.'],
      },
      cube: { name: 'Hypercubes', cases: [['Vertices', '2ⁿ'], ['Edges', 'n · 2ⁿ⁻¹'], ['Facets', '2n cubes of one dimension lower']] },
      simplex: { name: 'Simplices', cases: [['Vertices', 'n + 1, every pair joined'], ['Edges', 'n(n + 1)/2'], ['Facets', 'n + 1 simplices of one dimension lower']] },
      cross: { name: 'Cross-polytopes', cases: [['Vertices', '2n, a pair on each axis'], ['Edges', '2n(n − 1)'], ['Dual', 'Swap vertices and facets and you get the hypercube']] },
    },
    read: ({ topic, state }) => {
      const n = num(state.dim)
      if (!Number.isFinite(n)) return null
      const v = topic === 'cube' ? 2 ** n : topic === 'simplex' ? n + 1 : 2 * n
      const e = topic === 'cube' ? n * 2 ** (n - 1) : topic === 'simplex' ? (n * (n + 1)) / 2 : 2 * n * (n - 1)
      return { title: `${state.name ?? `${n}-dimensional ${topic}`}`, lines: [`${v} vertices and ${e} edges in ${n} dimensions.`, state.slicing ? 'Slicing: the shape you see is the cross-section, one dimension lower.' : ''], kind: 'exact' }
    },
  },

  matrices: {
    about: 'A 2 × 2 matrix as a machine that moves every point of the plane. Straight lines stay straight and the origin stays put.',
    act: 'Drag the two arrow tips, which are the matrix’s columns, or pick a preset.',
    topics: {
      _: {
        name: 'Linear maps',
        see: 'The grid after the map. The two arrows show where the unit steps along x and y land; everything else follows from them.',
        eq: ['[a b; c d] sends (1, 0) to (a, c) and (0, 1) to (b, d)', 'det = ad − bc', 'eigenvector: A v = λ v'],
        how: ['The determinant is the factor by which areas grow. Negative means the plane has been flipped, like a mirror. Zero means everything has been squashed onto a line or a point.', 'Eigenvectors are directions the map only stretches, by their eigenvalue, without turning. A rotation has none in the real plane, so its eigenvalues are complex.', 'Trace and determinant together decide the eigenvalues: λ² − (trace) λ + det = 0.'],
        try: ['Drag one arrow onto the other’s line: the determinant hits zero and the grid collapses.', 'Fibonacci has eigenvalue 1.618…, the golden ratio.'],
        real: ['Every 2D and 3D graphics transform is a matrix.', 'Google’s first ranking of the web came from the main eigenvector of one enormous matrix.'],
      },
    },
    read: ({ state }) => {
      const [a, b, c, d] = [state.a, state.b, state.c, state.d].map(num)
      if (![a, b, c, d].every(Number.isFinite)) return null
      const det = a * d - b * c, tr = a + d, disc = tr * tr - 4 * det
      const lines = [
        Math.abs(det) < 1e-9 ? 'det = 0: the plane is crushed onto a line or a point, and the map cannot be undone.' : `det = ${n2(det, 3)}: areas are scaled by ${n2(Math.abs(det), 3)}${det < 0 ? ', and the plane is flipped over' : ''}.`,
        disc < -1e-12 ? `No real eigenvectors: the map turns every direction. Eigenvalues ${n2(tr / 2, 3)} ± ${n2(Math.sqrt(-disc) / 2, 3)}i.` : `Eigenvalues ${n2((tr + Math.sqrt(Math.max(0, disc))) / 2, 3)} and ${n2((tr - Math.sqrt(Math.max(0, disc))) / 2, 3)}: along those directions the map only stretches.`,
      ]
      return { title: `[${n2(a)} ${n2(b)}; ${n2(c)} ${n2(d)}]`, lines, kind: 'numerical' }
    },
  },

  topology: {
    about: 'Surfaces told apart by what stretching cannot change: holes, twists and whether they have two sides.',
    act: 'Tap a surface to look at it closely. Turn on the height function to count its critical points.',
    topics: {
      _: {
        name: 'Surfaces',
        see: 'Spheres, tori with one, two or three holes, and the one-sided surfaces: the Möbius band, the Klein bottle and the projective plane.',
        eq: ['χ = V − E + F', 'χ = minima − saddles + maxima', 'χ = 2 − 2g for an orientable surface with g holes'],
        how: ['The Euler characteristic χ does not change however you stretch a surface. A sphere has χ = 2, a torus 0, each extra hole subtracts 2.', 'Morse theory: count the points where a height function is flat. Pits and peaks add one; saddles subtract one. The total is always χ, whatever the height function.', 'A surface is non-orientable if an ant can walk round it and come back mirrored. The Klein bottle has no inside; in 3D it must pass through itself, in 4D it need not.'],
        try: ['Compare the torus and the Klein bottle: both have χ = 0, so χ alone cannot tell them apart. Orientability does.'],
        real: ['Topology classifies proteins by how they knot, and the shape of the universe by how it closes up.', 'Topological insulators conduct only at their edges because of an invariant like χ.'],
      },
      sphere: { cases: [['χ', '2: one minimum, one maximum'], ['Orientable', 'Yes']] },
      torus: { cases: [['χ', '0: one minimum, two saddles, one maximum'], ['Orientable', 'Yes, genus 1']] },
      'double-torus': { cases: [['χ', '−2: four saddles'], ['Orientable', 'Yes, genus 2']] },
      'triple-torus': { cases: [['χ', '−4'], ['Orientable', 'Yes, genus 3']] },
      klein: { cases: [['χ', '0'], ['Orientable', 'No. It has one side and no boundary']] },
      'figure-8-klein': { cases: [['χ', '0'], ['Orientable', 'No: another way of immersing the Klein bottle']] },
      boy: { cases: [['χ', '1'], ['Orientable', 'No: the projective plane, a sphere with opposite points glued']] },
      'cross-cap': { cases: [['χ', '1'], ['Orientable', 'No: the projective plane again, drawn differently']] },
      mobius: { cases: [['χ', '0'], ['Orientable', 'No. It has one side and one edge']] },
    },
    read: ({ state }) => {
      if (!state.focus) return null
      const chi = num(state.chi)
      return { title: String(state.name ?? state.focus), lines: [Number.isFinite(chi) ? `χ = ${chi}.${state.orientable === false ? ' One-sided.' : state.orientable === true ? ' Two-sided.' : ''}` : '', 'Count pits and peaks, subtract saddles: you always get χ.'], kind: 'exact' }
    },
  },

  numbers: {
    about: 'Whole numbers and their structure: primes, common divisors, remainders, and factoring.',
    act: 'Choose a view. Point at numbers on the spiral; type numbers into the others.',
    topics: {
      spiral: {
        name: 'Prime spiral',
        see: 'Whole numbers laid out on a spiral with the primes lit. They cluster along diagonals.',
        how: ['A prime has no divisors but 1 and itself. They thin out, roughly one in ln n near n, but never end.', 'The diagonals are values of quadratics like 4n² + 2n + 41. Some quadratics avoid small prime factors and so hit primes unusually often.'],
        try: ['Switch to the Sacks spiral, where squares lie on one ray: the prime curves become clearer.'],
        real: ['Every secure web connection relies on primes hundreds of digits long.'],
      },
      euclid: {
        name: 'Euclid’s algorithm',
        see: 'Each step replaces the larger number by its remainder after dividing by the smaller. The last non-zero remainder is the greatest common divisor.',
        eq: ['gcd(a, b) = gcd(b, a mod b)', 'a·x + b·y = gcd(a, b)'],
        how: ['Any number that divides a and b also divides their remainder, so the gcd never changes as the numbers shrink.', 'Running the steps backwards gives Bézout’s identity: whole numbers x and y with ax + by = gcd. That is how computers find inverses mod n.'],
        try: ['Try two neighbouring Fibonacci numbers: they take the most steps for their size.'],
        real: ['RSA uses exactly this to compute its private key.'],
      },
      clocks: {
        name: 'Clock arithmetic',
        see: 'Several clocks with different numbers of hours. The Chinese remainder theorem finds the one time that shows every reading at once.',
        how: ['If the clock sizes share no common factor, any combination of readings happens exactly once per cycle of their product.'],
        try: ['Pick clocks of 4 and 6 hours: they share a factor 2, so some combinations never happen.'],
        real: ['Fast arithmetic on huge numbers splits them into remainders and recombines them this way.'],
      },
      factor: {
        name: 'Factoring',
        see: 'Every whole number above 1 splits into primes in exactly one way.',
        how: ['Multiplying primes is easy; finding them from the product is hard. The best known methods for big numbers still take impossibly long.'],
        real: ['RSA’s security rests on that difficulty. A large quantum computer would break it.'],
      },
    },
    read: ({ topic, state, moment }) => {
      if (topic === 'spiral' && moment?.kind === 'number') {
        const n = moment.v.n
        return { title: String(n), lines: [moment.v.prime ? 'Prime: its only divisors are 1 and itself.' : `Composite: ${moment.v.factors}.`], kind: 'exact' }
      }
      if (topic === 'euclid' && state.gcd != null) return { title: `gcd(${state.a}, ${state.b}) = ${state.gcd}`, lines: [`${state.steps} division steps.`, state.gcd === 1 ? 'Coprime: they share no factor, so each has an inverse modulo the other.' : `Both are multiples of ${state.gcd}.`], kind: 'exact' }
      if (topic === 'factor' && state.factors) return { title: String(state.big), lines: [`= ${state.factors}`], kind: 'exact' }
      return null
    },
  },

  chance: {
    about: 'Randomness that becomes predictable in bulk: bouncing balls, wandering walkers, and averages that turn into bell curves.',
    act: 'Choose a view and drop more. The bars show what happened; the curve shows what theory expects.',
    topics: {
      galton: {
        name: 'Galton board',
        see: 'Each ball bounces left or right at every row. The heap at the bottom takes the shape of the binomial distribution.',
        eq: ['P(k rights in n rows) = C(n, k) pᵏ (1 − p)ⁿ⁻ᵏ'],
        how: ['There is only one path to an edge bin but many to the middle, so the middle fills fastest. The number of paths is a binomial coefficient, the entries of Pascal’s triangle.', 'With many rows the shape approaches a bell curve with mean np and spread √(np(1 − p)).'],
        try: ['Tilt p away from ½ and watch the peak slide.'],
        real: ['Quality control, polling margins and A/B tests all reason with this distribution.'],
      },
      walk: {
        name: 'Random walks',
        see: 'Walkers take random steps. Their average position stays at zero but their typical distance grows like the square root of time.',
        how: ['After n steps the spread is √n: four times as long goes only twice as far.', 'In one and two dimensions a walker returns home with certainty; in three it may wander off for ever.'],
        real: ['Diffusion of molecules, stock price models, and the path of light out of the Sun’s core.'],
      },
      clt: {
        name: 'Central limit theorem',
        see: 'Averages of n random draws, from whichever distribution you choose. As n grows, the histogram of averages becomes a bell curve.',
        eq: ['spread of the mean = σ / √n'],
        how: ['The theorem needs only a finite variance. The starting shape, lopsided or flat, is forgotten.', 'It has conditions: a distribution with no finite variance, such as the Cauchy, has averages that never settle.'],
        try: ['Choose exponential with n = 1, then raise n: the lopsided shape straightens into a bell.', 'Coin with n = 1 is just two bars; by n = 30 it is a bell.'],
        real: ['It is why measurement errors look Gaussian, and why averaging many readings helps.'],
      },
    },
    read: ({ topic, state }) => {
      if (topic === 'galton') {
        const r = num(state.rows), p = num(state.p)
        return Number.isFinite(r) ? { title: `${r} rows, p = ${n2(p)}`, lines: [`Expected bin ${n2(r * p, 2)}, spread ${n2(Math.sqrt(r * p * (1 - p)), 2)}.`, `${state.balls} dropped so far: more balls bring the bars closer to the curve.`], kind: 'sampled' } : null
      }
      if (topic === 'clt') return { title: `Means of ${state.n} draws`, lines: [`The spread of the averages shrinks like 1/√${state.n}.`, num(state.n) < 5 && state.dist !== 'uniform' ? 'With so few draws the original shape still shows. Raise n.' : 'Already close to a bell curve, whatever the starting shape.'], kind: 'sampled' }
      if (topic === 'walk') return { title: `${state.walkers} walkers`, lines: ['Their average stays near zero while their spread grows like √t.'], kind: 'sampled' }
      return null
    },
  },
}
