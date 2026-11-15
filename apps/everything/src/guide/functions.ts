// Worlds about functions: graphs, series, identities, level sets, surfaces, the complex plane,
// fractals and epicycles.
import { type Entry, n2, num } from './types.ts'

export const FUNCTIONS: Record<string, Entry> = {
  curves: {
    about: 'A function y = f(x) drawn as a curve, with its slope, roots, peaks and the area beneath it.',
    act: 'Point at the curve to read its value and slope. Points near a root or a peak snap to it.',
    topics: {
      _: {
        name: 'Graph of a function',
        see: 'The curve, its derivative as a second fainter curve, and the special points the engine found: roots where it crosses zero, and the highs and lows where its slope is zero.',
        eq: ['f′(x) = lim (f(x + h) − f(x)) / h as h → 0'],
        how: ['The derivative is the slope of the curve at each point. Where f′ is positive the curve rises; where it is negative it falls; where it is zero the curve is momentarily flat, at a peak, a trough or a pause.', 'The engine differentiates the formula symbolically, so the slope is exact, not a guess from nearby points.', 'Parameters like a are sliders: the curve is a whole family, and moving a walks through it.'],
        try: ['Slide a and watch the roots and peaks move.', 'Try x * sin(1/x): it wiggles infinitely often near 0, yet is squeezed to 0 there.', 'Try tan(x / a) and see how the engine breaks the curve at its poles instead of joining them.'],
        real: ['Finding where a slope is zero is how engineers minimise cost, weight or fuel: optimisation starts here.', 'Areas under curves give distance from speed, and work from force.'],
      },
    },
    read: ({ moment }) => {
      if (!moment) return null
      const v = moment.v
      if (moment.kind === 'feature') {
        const name = String(v.name)
        const what = name === 'Root' ? 'f crosses zero here.' : name === 'Minimum' ? 'The slope is zero and turns from negative to positive: a local low.' : 'The slope is zero and turns from positive to negative: a local high.'
        return { title: `${name} at x = ${n2(v.x, 4)}`, lines: [what, `f(x) = ${n2(v.y, 4)}`], kind: 'numerical' }
      }
      const dy = num(v.dy)
      if (!Number.isFinite(num(v.y))) return { title: `x = ${n2(v.x, 3)}`, lines: ['The function is undefined here. The curve breaks rather than pretend.'] }
      return {
        title: `At x = ${n2(v.x, 3)}, f = ${n2(v.y, 4)}`,
        lines: [Number.isFinite(dy) ? (Math.abs(dy) < 1e-3 ? 'The curve is flat here: a peak, a trough or a pause.' : `The slope is ${n2(dy, 3)}: the curve ${dy > 0 ? 'rises' : 'falls'} ${Math.abs(dy) > 3 ? 'steeply' : Math.abs(dy) < 0.3 ? 'gently' : ''} as x increases.`) : ''],
        kind: 'exact',
      }
    },
  },

  circle: {
    about: 'The unit circle, where sine and cosine come from. Every angle names a point, and its coordinates are the cosine and sine of that angle.',
    act: 'Drag the point around the circle. At multiples of 15° it snaps to an exact value.',
    topics: {
      _: {
        name: 'Sine and cosine',
        see: 'A point on a circle of radius 1. Its horizontal shadow is cos θ and its vertical shadow is sin θ. Unrolled, they trace the two waves.',
        eq: ['(cos θ, sin θ) is the point at angle θ', 'cos²θ + sin²θ = 1', 'tan θ = sin θ / cos θ'],
        how: ['Angles are measured in radians: the length of arc walked around the circle. A full turn is 2π.', 'sin² + cos² = 1 is Pythagoras on the triangle under the point.', 'The tangent is where the radius, extended, hits the vertical line x = 1. It blows up at 90° where the radius is parallel to that line.'],
        cases: [['First quarter (0° to 90°)', 'Both positive.'], ['Second (90° to 180°)', 'Sine positive, cosine negative.'], ['Third (180° to 270°)', 'Both negative.'], ['Fourth (270° to 360°)', 'Cosine positive, sine negative.']],
        try: ['Stop at 30°, 45° and 60°: these have exact values with square roots.', 'Turn on tan and drag towards 90°.'],
        real: ['Anything that turns or repeats: engines, AC power, sound, tides, the seasons.', 'Every pixel rotated in a game uses these two numbers.'],
      },
    },
    read: ({ state }) => {
      const t = num(state.theta)
      if (!Number.isFinite(t)) return null
      const d = ((((t * 180) / Math.PI) % 360) + 360) % 360
      const q = d < 90 ? 'first' : d < 180 ? 'second' : d < 270 ? 'third' : 'fourth'
      return { title: `θ = ${n2(d, 1)}°, ${n2(t, 3)} rad`, lines: [`In the ${q} quarter: cos θ = ${n2(Math.cos(t), 4)}, sin θ = ${n2(Math.sin(t), 4)}.`, state.exact ? `Exactly: ${state.exact}` : ''], kind: state.exact ? 'exact' : 'numerical' }
    },
  },

  series: {
    about: 'Building functions out of simpler pieces: polynomials, sine waves, and thin rectangles.',
    act: 'Use the sliders to add pieces one at a time and watch the approximation close in.',
    topics: {
      taylor: {
        name: 'Taylor series',
        see: 'A polynomial that matches the function’s value, slope, curvature and higher derivatives at one point. Each new order hugs the curve further out.',
        eq: ['f(x) ≈ f(a) + f′(a)(x − a) + f″(a)(x − a)²/2! + …'],
        how: ['Near the centre a few terms are enough. Further away more are needed, and for some functions, like ln(1 + x) or 1/(1 − x), no number of terms works beyond the radius of convergence: the nearest point where the function breaks.'],
        try: ['Take 1/(1 − x) and raise the order: it works only for |x| < 1.', 'sin(x) needs only odd powers; watch every other order change nothing.'],
        real: ['Calculators compute sin, exp and ln with polynomial approximations like these.', 'Physics replaces sin θ with θ for small angles: the first Taylor term.'],
      },
      fourier: {
        name: 'Fourier series',
        see: 'A periodic shape rebuilt from sine waves of 1, 2, 3, … times the base frequency.',
        eq: ['f(x) = a₀/2 + Σ (aₖ cos kx + bₖ sin kx)'],
        how: ['Each coefficient measures how much of that frequency is in the shape. Smooth shapes need few; corners and jumps need many.', 'At a jump the sum overshoots by about 9% of the jump, however many terms you add. That is the Gibbs phenomenon: the ripple narrows but never shrinks.'],
        try: ['Square wave with 25 terms or more: look at the horns beside each jump.', 'The triangle converges much faster: it has corners but no jumps.'],
        real: ['MP3, JPEG and every equaliser work in frequencies. Your ear does a Fourier analysis too.'],
      },
      riemann: {
        name: 'Riemann sums',
        see: 'The area under a curve approximated by rectangles. As they thin, the total approaches the true integral.',
        eq: ['∫ f(x) dx ≈ Σ f(xᵢ) Δx'],
        how: ['Left and right sums err by an amount proportional to the width Δx. Midpoint and trapezoid errors shrink with Δx², so they converge far faster.', 'Areas below the axis count as negative.'],
        try: ['Compare Left and Mid at the same n: how many rectangles does each need for three correct digits?'],
        real: ['Every numerical integration, from a car’s odometer to a satellite’s trajectory, sums thin slices.'],
      },
    },
    read: ({ topic, state }) => {
      if (topic === 'fourier') {
        const k = num(state.terms)
        return { title: `${k} term${k === 1 ? '' : 's'}`, lines: [state.wave === 'square' || state.wave === 'saw' || state.wave === 'pulse' ? (k >= 25 ? 'Look at the jumps: the overshoot is still about 9%. It is now just narrower.' : 'The jumps need many terms. Watch the overshoot beside each one as you add more.') : 'This shape has no jumps, so the sum settles onto it smoothly.'] }
      }
      if (topic === 'riemann') {
        const s = num(state.sum), I = num(state.integral)
        if (!Number.isFinite(s)) return null
        return { title: `${state.n} rectangles, ${state.rule}`, lines: [Number.isFinite(I) ? `Sum ${n2(s, 5)} against the exact ${n2(I, 5)}: off by ${n2(Math.abs(s - I), 5)}.` : `Sum ${n2(s, 5)}.`, 'Double the count and see how much the error shrinks: by half for left or right, by a quarter for mid or trapezoid.'], kind: 'numerical' }
      }
      if (topic === 'taylor') return { title: `Order ${state.order} about x = ${n2(state.at)}`, lines: ['The polynomial agrees with the function in value and in every derivative up to this order at the centre.'], kind: 'exact' }
      return null
    },
  },

  workbench: {
    about: 'Two expressions side by side. The engine simplifies, expands and differentiates each, then decides whether they are the same function.',
    act: 'Type in either field, or pick a pair to compare.',
    topics: {
      _: {
        name: 'Are they equal?',
        see: 'Both expressions drawn together, with their simplified and expanded forms and derivatives.',
        how: ['Two expressions are equal when they give the same value wherever both are defined. The engine first tries to prove it by algebra; failing that, it tests many points and reports agreement without claiming proof.', 'Domains matter. (x² − 1)/(x − 1) equals x + 1 except at x = 1, where the left side is undefined. sqrt(x²) is |x|, not x.'],
        try: ['Compare sqrt(x^2) with x: they differ for negative x.', 'Try ln(x^3) against 3 ln(x): equal, but only for x > 0.'],
        real: ['Computer algebra systems check identities this way, and a wrong simplification in an engineering formula can break a bridge or a rocket.'],
      },
    },
    read: ({ state }) => {
      const v = state.verdict
      if (!v) return null
      const lines: Record<string, string> = {
        identical: 'Proved equal by algebra wherever both are defined.',
        different: 'They differ: the engine found a point where the values disagree.',
        agrees: 'They agree at every point tested, but that is evidence, not a proof.',
        unknown: 'The engine could not decide.',
      }
      return { title: String(v)[0].toUpperCase() + String(v).slice(1), lines: [lines[String(v)] ?? ''], kind: v === 'identical' ? 'exact' : v === 'agrees' ? 'sampled' : 'numerical' }
    },
  },

  implicit: {
    about: 'A function of two variables, f(x, y), drawn by its level sets: the curves where it takes one value, like contour lines on a map.',
    act: 'Point anywhere to read f there. The sweep moves one highlighted level through the picture.',
    topics: {
      _: {
        name: 'Level sets',
        see: 'Contour lines of f. Close together means steep; far apart means flat. A line that crosses itself marks a saddle.',
        how: ['The gradient of f points uphill and is always at right angles to the contour lines.', 'At a peak or a pit the contours shrink to a point. At a saddle two contours cross in an X.', 'Typing an equation such as a = b draws only the single curve where a − b = 0.'],
        try: ['Watch the sweep pass a saddle: the contour pinches into an X and changes shape.', 'Type x^2 + y^2 = 4 for a circle.'],
        real: ['Topographic maps, weather isobars, and the field lines of electric potential are all level sets.'],
      },
      'Two wells': { see: 'Two pits at (±1, 0) and a saddle between them at the origin. Levels below 0 are two separate loops; above 0 they merge into one.' },
      Saddle: { see: 'x² − y²: uphill along x, downhill along y. The zero level is the cross of two lines.' },
      Heart: { see: 'The zero level of this sextic is a heart curve.' },
      Folium: { see: 'Descartes’ folium: the zero level loops once and has an asymptote x + y + 1 = 0.' },
      Cassini: { see: 'Ovals of Cassini: points whose distances to two foci multiply to a constant. At the critical level they become a figure eight.' },
      Lemniscate: { see: 'Bernoulli’s lemniscate, a figure eight through the origin: the Cassini curve exactly at the critical level.' },
    },
    read: ({ moment }) => {
      if (moment?.kind !== 'value') return null
      const v = num(moment.v.v)
      return { title: `f(${n2(moment.v.x)}, ${n2(moment.v.y)})`, lines: [Number.isFinite(v) ? `= ${n2(v, 4)}. This point lies on the contour at level ${n2(v, 2)}.` : 'Undefined here.'], kind: 'exact' }
    },
  },

  surfaces: {
    about: 'The graph z = f(x, y), a surface over the plane, which can change in time t.',
    act: 'Drag to turn the surface; scroll or pinch to zoom.',
    topics: {
      _: {
        name: 'Surfaces',
        see: 'Height is drawn up from the plane and coloured from low to high.',
        how: ['Every flat spot on the surface is a peak, a pit or a saddle. Partial derivatives measure the slope in the x and y directions.', 'With t in the formula the surface is a movie: each frame is a new function of x and y.'],
        try: ['Type your own formula with t in it and press play.'],
        real: ['Terrain in games, loss landscapes in machine learning, and stress across a metal plate.'],
      },
      Ripple: { see: 'A circular wave spreading out and fading, like a stone dropped in water.' },
      Saddle: { see: 'Up in one direction, down in the other: a Pringle. The cosine flips it back and forth.' },
      Monkey: { see: 'The monkey saddle: three ways down, with room for two legs and a tail.' },
      Peaks: { see: 'A classic test function with three peaks and three pits, used to try out optimisers.' },
      Gaussian: { see: 'A bell-shaped hill whose centre circles the origin.' },
      Waves: { see: 'Two crossed travelling waves.' },
      'Egg crate': { see: 'A grid of alternating bumps and dips, breathing in time.' },
    },
  },

  complex: {
    about: 'A function of a complex number z = x + iy. Each point is coloured by the angle of f(z), so zeros and poles stand out as spots where every colour meets.',
    act: 'Tap to place a loop; tap inside it to remove it. The loop measures what lies inside.',
    topics: {
      _: {
        name: 'Domain colouring',
        see: 'Hue shows the angle of f(z), brightness its size. Around a zero the colours run once round in one direction; around a pole they run the other way.',
        eq: ['winding number = zeros inside − poles inside', '∮ f(z) dz = 2πi × (sum of residues inside)'],
        how: ['Count how many times the colours cycle as you go round a point: that is its order. A double zero cycles twice.', 'The argument principle says a loop can count zeros and poles without finding them. Cauchy’s residue theorem says the integral round a loop depends only on the poles inside.'],
        try: ['Put a loop round one point, then grow it to enclose two, and watch the winding change.', 'Try exp(1/z): an essential singularity, where every colour appears infinitely often.'],
        real: ['Engineers read stability from the poles of a transfer function: a pole on the wrong side means a circuit or a control loop will oscillate out of control.', 'Residues evaluate real integrals that defeat ordinary calculus.'],
      },
      'z^3 - 1': { see: 'Three zeros, the cube roots of 1, spaced evenly round the unit circle.' },
      'sin(z)': { see: 'Zeros at every multiple of π along the real axis. Off the axis sin grows exponentially.' },
      'exp(1/z)': { see: 'An essential singularity at 0: near it the function takes every value except zero infinitely often (Picard’s theorem).' },
      '1/(z^4 + 1)': { see: 'Four poles on the diagonals of the unit circle.' },
      'tan(z)': { see: 'Zeros at multiples of π and poles halfway between them.' },
    },
    read: ({ moment }) => {
      if (moment?.kind !== 'loop') return null
      const w = num(moment.v.winding)
      return {
        title: `Loop at (${n2(moment.v.x)}, ${n2(moment.v.y)}), radius ${n2(moment.v.r)}`,
        lines: [w === 0 ? 'Winding 0: as many zeros as poles inside, or none of either.' : `Winding ${w}: there ${Math.abs(w) === 1 ? 'is' : 'are'} ${Math.abs(w)} more ${w > 0 ? 'zero' : 'pole'}${Math.abs(w) === 1 ? '' : 's'} than ${w > 0 ? 'poles' : 'zeros'} inside, counted with order.`, `Residues inside sum to ${n2(moment.v.re, 4)} ${num(moment.v.im) < 0 ? '−' : '+'} ${n2(Math.abs(num(moment.v.im)), 4)}i.`],
        kind: 'numerical',
      }
    },
  },

  fractals: {
    about: 'Repeat z → z² + c and ask whether z stays bounded. The boundary between staying and escaping is infinitely detailed.',
    act: 'Tap to trace the orbit of that point. On the Mandelbrot set, pointing previews the Julia set for that c.',
    topics: {
      _: { eq: ['z → z^p + c'], how: ['Once |z| passes 2 it always escapes. Colour shows how many steps that took, which is why bands form near the boundary.'], try: ['Zoom into the edge: the detail never runs out.'], real: ['Fractal geometry describes coastlines, lungs, blood vessels and the antennas in phones.'] },
      mandelbrot: {
        name: 'Mandelbrot set',
        see: 'Every c whose orbit starting at 0 stays bounded. The black shape is connected, and every bulb on it has a period.',
        how: ['In the main cardioid the orbit settles on one point. In the big disc to its left it alternates between two. Each smaller bulb has its own period, and the number of spokes on its antenna tells you which.', 'Every point of the Mandelbrot set gives a connected Julia set; every point outside gives Julia dust.'],
        try: ['Tap inside the main cardioid, then inside the round bulb to its left, and compare the orbits.', 'Jump to Seahorse or Mini for self-similar copies.'],
        real: ['The set is a map of all quadratic Julia sets at once: one of the most studied objects in dynamics.'],
      },
      julia: {
        name: 'Julia set',
        see: 'For one fixed c, every starting z whose orbit stays bounded.',
        how: ['If c lies in the Mandelbrot set the Julia set is one piece; otherwise it shatters into dust.', 'Rabbit, San Marco and Dendrite are named for their shapes. Siegel holds a disc where orbits rotate forever without settling.'],
        try: ['Choose Dust and then Rabbit: one c is outside the Mandelbrot set, the other inside.'],
        real: ['Newton’s method for solving equations has Julia-set boundaries between its basins.'],
      },
    },
    read: ({ topic, state, moment }) => {
      if (moment?.kind !== 'orbit') return null
      const x = num(moment.v.x), y = num(moment.v.y)
      const esc = moment.v.escaped === true
      const steps = num(moment.v.n)
      const lines: string[] = []
      if (esc) lines.push(`The orbit escaped after ${steps} steps, so this point is outside the set.`)
      else lines.push('The orbit stayed within 2 for 400 steps, so it is drawn as inside. That is evidence, not proof: some points escape later.')
      if (topic === 'mandelbrot' && state.power === 2 && !esc) {
        const p = x - 0.25
        const q = p * p + y * y
        if (q * (q + p) <= (y * y) / 4) lines.push('This c is in the main cardioid: the orbit settles on a single fixed point.')
        else if ((x + 1) ** 2 + y * y <= 1 / 16) lines.push('This c is in the period-2 disc: the orbit ends up alternating between two points.')
        else lines.push('Outside the two largest regions: look for the period in the orbit’s spokes.')
      }
      return { title: topic === 'mandelbrot' ? `c = ${n2(x, 4)} ${y < 0 ? '−' : '+'} ${n2(Math.abs(y), 4)}i` : `z₀ = ${n2(x, 4)} ${y < 0 ? '−' : '+'} ${n2(Math.abs(y), 4)}i`, lines, kind: 'sampled' }
    },
  },

  epicycles: {
    about: 'Any closed curve can be drawn by circles turning on circles. Each circle spins at a whole-number speed, and together they trace the shape.',
    act: 'Draw your own shape on the stage, or pick one, and change how many circles draw it.',
    topics: {
      _: {
        name: 'Epicycles',
        see: 'A chain of circles, biggest first. The tip of the last one traces the curve.',
        eq: ['z(t) = Σ cₖ e^(ikt)'],
        how: ['This is a Fourier series of the curve treated as complex numbers. Each coefficient cₖ is one circle: its size is |cₖ| and it turns k times per lap.', 'Few circles give the broad outline; more add corners and detail. Sharp corners need many.'],
        try: ['Set the circles to 1, 2, 3 and watch the shape emerge.', 'Draw something with a sharp corner and see how many circles it needs.'],
        real: ['Ptolemy predicted planets with epicycles 1,900 years ago. The same maths compresses images and audio today.'],
      },
    },
    read: ({ state }) => {
      const n = num(state.n)
      return Number.isFinite(n) ? { title: `${n} circle${n === 1 ? '' : 's'}`, lines: [n <= 3 ? 'Just the broad shape so far. Each circle added sharpens the next level of detail.' : n >= 60 ? 'Enough circles to follow fine detail; any remaining wobble sits at the corners.' : 'The outline is there; the small circles at the end of the chain add the detail.'] } : null
    },
  },
  ladders: {
    about: 'A function stacked with the functions it is built from and builds: its slopes, its areas, or in two variables its partial derivatives.',
    act: 'Type a function or pick one. Drag along any card to move the cursor through all of them.',
    topics: {
      _: {
        name: 'Derivatives',
        see: 'Each card is the slope of the card above it. For a position x(t) the cards are velocity, acceleration, jerk, snap, crackle and pop. The short line on each curve is its tangent at the cursor; its slope is the value on the next card.',
        eq: ['v = dx/dt,  a = dv/dt = d²x/dt²,  j = d³x/dt³', 'x⁽ⁿ⁾ = dⁿx/dtⁿ'],
        how: ['The expressions are exact: the engine differentiates symbolically and simplifies. The curves are sampled from those expressions.', 'Where a curve peaks or dips, the card below crosses zero. Where a curve bends most, the card two below crosses zero.', 'A polynomial of degree n runs out after n + 1 cards: everything below is 0. sin and cos come back to themselves after four.'],
        try: ['Pick t³ and watch the ladder end in a constant, then zero.', 'Pick sin t: card 4 is card 0 again.', 'Pick the step: every card below it is a smaller, faster wiggle, which is why smooth starts still jolt.'],
        real: ['Jerk is what a passenger feels when a lift starts. Roller coasters, lifts and camera motors are tuned to keep jerk and snap small.', 'Snap, crackle and pop are mostly jokes, but snap matters for satellite pointing and robot arms.'],
      },
      integrals: {
        name: 'Integrals',
        see: 'Each card is the area under the card above it, from the left edge up to the cursor. The shaded part of a curve is exactly the value on the next card.',
        eq: ['x⁽⁻¹⁾(t) = ∫ x(τ) dτ from t₀ to t', 'x⁽⁻ⁿ⁾(t) = 1/(n−1)! ∫ (t − τ)ⁿ⁻¹ x(τ) dτ'],
        how: ['Integrating n times is one integral with the weight (t − τ)ⁿ⁻¹/(n − 1)!. This is Cauchy’s formula for repeated integration.', 'The values are numerical: two trapezoid chains, one on a grid twice as fine, combined by Richardson’s rule. Their disagreement is the error estimate.', 'Integrating smooths: a square wave becomes a triangle wave, then a run of parabolas, then something that looks almost like a sine.', 'The integral of position over time is called absement, then absity, abseleration, abserk and absounce.'],
        try: ['Pick the square wave and watch its corners disappear one card at a time.', 'Pick 1: the cards are t, t²/2, t³/6, the start of eᵗ.'],
        real: ['Absement measures how long a valve has been open and by how much. It appears in hydraulic musical instruments and in control loops as the I of a PID controller.'],
      },
      partials: {
        name: 'Partials',
        see: 'f(x, y) as a map, warm where positive and cool where negative, with its partial derivatives below it. Going down-left adds a ∂/∂x, going down-right a ∂/∂y. The arrow on f is the gradient: the way uphill.',
        eq: ['∂f/∂x: the slope walking in x with y held still', '∇f = (∂f/∂x, ∂f/∂y)', '∂²f/∂y∂x = ∂²f/∂x∂y when both are continuous'],
        how: ['A partial derivative treats every other variable as a constant.', 'The mixed partials meet in the middle of the second row. Clairaut’s theorem says the order does not matter for smooth functions, and the engine checks it exactly.', 'f_xx + f_yy = 0 everywhere for the saddle and the monkey saddle: they are harmonic, so the two second partials are mirror images.'],
        try: ['Pick the saddle: ∂²f/∂x² is +2 everywhere, ∂²f/∂y² is −2.', 'Raise the order to 3 to see the third partials.'],
        real: ['The heat equation, the wave equation and Schrödinger’s equation are all written in partial derivatives.', 'The second partials together form the Hessian, which tells a minimum from a saddle in optimisation.'],
      },
    },
    read: ({ state }) => {
      const f = typeof state.expr === 'string' ? state.expr : ''
      if (!f) return null
      if (state.scene === 'partials') {
        const m = state.mixed
        return { title: `f(x, y) = ${f}`, lines: [m === 'identical' ? 'The mixed partials are identical: the order of differentiation does not matter here.' : m === 'different' ? 'The mixed partials differ at some point: f is not smooth enough there for Clairaut’s theorem.' : `Partials up to order ${n2(state.order, 0)}.`], kind: m === 'identical' ? 'exact' : 'sampled' }
      }
      return { title: `x(t) = ${f}`, lines: [state.scene === 'integrals' ? `Integrated ${n2(state.order, 0)} times from t = ${n2(state.from)}.` : `Differentiated ${n2(state.order, 0)} times.`], kind: state.scene === 'integrals' ? 'numerical' : 'exact' }
    },
  },
  zoom: {
    about: 'A microscope for limits. Each scene magnifies one point until the curves there turn straight, and the straight lines give the answer.',
    act: 'Pick a scene and an example, or type your own. Drag the zoom or press play to dive in.',
    topics: {
      _: {
        name: 'L’Hôpital',
        see: 'f in cool and g in warm, near the point where both are 0. As the window shrinks they straighten into the dashed lines through the origin. The two bars are f and g at one place in the window; their ratio is the label, and the strip at the top left tracks it at every depth.',
        eq: ['If f(a) = g(a) = 0, then lim f/g = lim f′/g′', 'f(a + s) ≈ f′(a)·s and g(a + s) ≈ g′(a)·s, so f/g → f′(a)/g′(a)'],
        how: ['Close enough in, every smooth curve is a straight line through its point. Two lines through the origin have ratio rise/rise = slope/slope, whatever the window.', 'When both slopes are 0 too, the curves look like parabolas, then cubics. The engine keeps differentiating until one side is not 0, and the dashed models change shape to match: c·sᵏ.', 'The rounds in the readout are exact derivatives. The limit is exact when the engine can simplify the final ratio, otherwise numerical.'],
        try: ['The first example: sin(π(x − 1))/ln x heads for π.', '1 − cos x over x² needs two rounds: both curves start out flat.', 'cos x / x is not 0/0 at all. Zoom in and the ratio runs off to ±∞ on either side.'],
        real: ['The same move, replacing a curve by its tangent line, is how physicists justify sin θ ≈ θ for a small swing of a pendulum.'],
      },
      straight: {
        name: 'Straight',
        see: 'A curve at equal scale in both directions, with the secants from the point to each edge of the window. A differentiable curve turns into one line; the two secants meet in a straight line.',
        eq: ['f′(a) = lim (f(a + s) − f(a))/s as s → 0'],
        how: ['Zooming is the derivative: the picture is (f(a + s·u) − f(a))/s, and it settles on the line of slope f′(a).', 'A corner keeps two different slopes however far you zoom. A cusp like √|x| keeps steepening until it stands up. A jump never closes.', 'The verdict is sampled: it reads the secants at the deepest windows, so it is evidence, not proof.'],
        try: ['|x|: the corner stays a corner at ×10¹².', 'The wiggle is a sum of faster and faster cosines. It looks rough, yet every finite sum straightens eventually.'],
        real: ['Weierstrass built a function that is continuous everywhere and straight nowhere by letting that sum run forever.'],
      },
      squeeze: {
        name: 'Squeeze',
        see: 'f between a lower and an upper bound. The window scales vertically with the gap between the bounds, so a closing gap holds still while f is pinned to the middle.',
        eq: ['If l(x) ≤ f(x) ≤ u(x) and l, u → L, then f → L'],
        how: ['f may oscillate wildly, as x sin(1/x) does, but it cannot escape a gap that closes.', 'The engine checks every sample against the bounds and reports any that fall outside: a bound that fails is no bound.'],
        try: ['x sin(1/x): infinitely many wiggles, all trapped between ±|x|.', 'sin x / x: the classic limit 1, squeezed by cos x and 1.'],
        real: ['This is how sin x / x → 1 is proved in most courses: compare areas of a triangle, a sector and a larger triangle.'],
      },
      chain: {
        name: 'Chain',
        see: 'Three number lines: x near the point, u = g(x), and f(u). Evenly spaced marks on x land evenly spaced on the next two lines once you zoom in, stretched by a constant.',
        eq: ['(f∘g)′(a) = f′(g(a)) · g′(a)'],
        how: ['Near a point, g is a stretch by g′(a), and f near g(a) is a stretch by f′(g(a)). Two stretches in a row multiply.', 'The readout compares that product with the exact derivative of the composite.'],
        try: ['sin(x²) at 1: the first stretch is 2, the second cos 1.', 'cos³x at 0.5: a negative stretch flips the marks.'],
        real: ['Backpropagation in neural networks is the chain rule run through millions of stretches.'],
      },
      newton: {
        name: 'Newton',
        see: 'A curve, a guess on the axis, and the tangent there sliding down to the axis to make the next guess. With Follow on, the view zooms with the steps.',
        eq: ['xₙ₊₁ = xₙ − f(xₙ)/f′(xₙ)'],
        how: ['Close to a simple root the curve is nearly its tangent, so the tangent lands almost on the root. The error is roughly squared each step, so the correct digits, in bold, about double.', 'Far from a root the tangent can overshoot, escape to infinity, or fall into a cycle.'],
        try: ['√2: watch the bold digits double.', 'cycle: x³ − 2x + 2 from 0 bounces between 0 and 1 forever.', 'escape: atan x from 1.5 overshoots further each step.'],
        real: ['Calculators and computers find square roots and divide this way.'],
      },
    },
    read: ({ state }) => {
      const f = typeof state.f === 'string' ? state.f : ''
      if (!f) return null
      if (state.status) return { title: `f(x) = ${f}`, lines: [`Newton’s method: ${state.status}.`], kind: 'numerical' }
      if (state.verdict) return { title: `f(x) = ${f}`, lines: [`At ×${n2(state.zoom, 0)} the curve looks ${state.verdict}.`], kind: 'sampled' }
      if (state.limit != null) return { title: `${f} over ${typeof state.g === 'string' ? state.g : ''}`, lines: [`The limit is ${state.limit} after ${n2(state.order, 0)} round${state.order === 1 ? '' : 's'} of L’Hôpital.`], kind: typeof state.limit === 'string' ? 'exact' : 'numerical' }
      return null
    },
  },
}
