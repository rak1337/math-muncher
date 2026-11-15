// Worlds that move: phase portraits, attractors, bodies, spinning tops and waves.
import { type Entry, n2, num, type Said } from './types.ts'

const dir = (u: number, v: number) => {
  const h = Math.abs(u) < 1e-9 ? '' : u > 0 ? 'right' : 'left'
  const w = Math.abs(v) < 1e-9 ? '' : v > 0 ? 'up' : 'down'
  return [w, h].filter(Boolean).join(' and ') || 'nowhere: this is a resting point'
}

// Predator–prey, x' = x(1.1 − 0.4y), y' = y(0.1x − 0.4). The two nullclines x = 4 and y = 2.75
// cut the quarter-plane into four regions; each has its own pair of signs.
const LV: [string, string, string][] = [
  ['Recovery', 'Prey are scarce and so are predators. With few hunters about the prey multiply (ẋ > 0), but there is not yet enough food for the predators, so they keep dying off (ẏ < 0). The path runs right and down.', 'x < 4, y < 2.75'],
  ['Feast', 'Prey are plentiful and predators are few. Prey still multiply, and now predators eat well enough to multiply too. Both grow: the path runs right and up.', 'x > 4, y < 2.75'],
  ['Overshoot', 'Predators have caught up. They eat prey faster than prey breed (ẋ < 0), but food is still plentiful so predators keep growing (ẏ > 0). The path runs left and up.', 'x > 4, y > 2.75'],
  ['Crash', 'Too many predators, too little prey. Prey are eaten down and predators starve. Both fall: the path runs left and down, back towards recovery.', 'x < 4, y > 2.75'],
]

function flowsRead(topic: string, v: Record<string, unknown>): Said | null {
  const x = num(v.x), y = num(v.y), u = num(v.u), w = num(v.v)
  if (!Number.isFinite(x)) return null
  const at = `(${n2(x)}, ${n2(y)})`
  const moving = Number.isFinite(u) ? `Here the field points ${dir(u, w)}, at speed ${n2(Math.hypot(u, w))}.` : ''
  switch (topic) {
    case 'lv': {
      if (x < 0 || y < 0) return { title: `You started at ${at}`, lines: ['Populations cannot be negative, so this corner has no meaning for the model. The maths still runs, but only the quarter where both are positive describes animals.'] }
      const i = x < 4 ? (y < 2.75 ? 0 : 3) : y < 2.75 ? 1 : 2
      const [name, what, where] = LV[i]
      const V = 0.1 * x - 0.4 * Math.log(x) + 0.4 * y - 1.1 * Math.log(y)
      const V0 = 0.4 - 0.4 * Math.log(4) + 1.1 - 1.1 * Math.log(2.75)
      const far = V - V0
      return {
        title: `${n2(x, 1)} prey, ${n2(y, 1)} predators: ${name.toLowerCase()}`,
        lines: [
          `${what} (${where})`,
          far < 0.02
            ? 'You are close to the balance point (4, 2.75), so the loop is small and nearly an ellipse. It takes about 9.5 time units to go round.'
            : `From here the populations go round the balance point (4, 2.75) anticlockwise: ${['feast, overshoot, crash, recovery', 'overshoot, crash, recovery, feast', 'crash, recovery, feast, overshoot', 'recovery, feast, overshoot, crash'][i]}. The further you start from it, the wider and slower the loop, and the closer prey come to vanishing.`,
          `This path keeps V = 0.1x − 0.4 ln x + 0.4y − 1.1 ln y fixed at ${n2(V, 3)} (the balance point has ${n2(V0, 3)}), so it closes on itself and repeats forever.`,
        ],
        kind: 'exact',
      }
    }
    case 'pendulum': {
      const E = (y * y) / 2 - Math.cos(x)
      return {
        title: `Angle ${n2(x)} rad, angular speed ${n2(y)}`,
        lines: [
          E > 1 ? 'Energy above 1: the pendulum goes over the top. Friction takes a little each turn, so after some loops it gets caught in a well and swings down to rest.' : 'Energy below 1: it cannot reach the top, so it swings back and forth and spirals in to rest at the bottom of its well.',
          `Energy E = ½y² − cos x is ${n2(E)} here; 1 is the energy of balancing upside down.`,
          moving,
        ],
        kind: 'exact',
      }
    }
    case 'duffing': {
      return {
        title: `Released at ${at}`,
        lines: [
          `It will settle in ${x >= 0 ? 'the right well, at (1, 0)' : 'the left well, at (−1, 0)'} if it does not have the energy to climb over the hump at the origin. With more energy it rocks between both wells first; which one catches it depends sensitively on where you began.`,
          `Energy ½y² − ½x² + ¼x⁴ is ${n2((y * y) / 2 - (x * x) / 2 + x ** 4 / 4)}; the hump sits at 0 and each well bottom at −0.25.`,
          moving,
        ],
        kind: 'exact',
      }
    }
    case 'spiral': {
      const r = Math.hypot(x, y)
      return { title: `Released at ${at}`, lines: [`It is ${n2(r)} from the centre. Every 2π ≈ 6.28 time units it goes once round, and every 3.47 time units the distance halves, because r = r₀e^(−0.2t).`, moving], kind: 'exact' }
    }
    case 'saddle':
      return {
        title: `Released at ${at}`,
        lines: [
          `x grows as e^t and y shrinks as e^(−t), so the product xy = ${n2(x * y)} stays fixed: the path is a hyperbola. It comes in along y and leaves along x, heading ${x === 0 ? 'straight into the centre, the one path that does' : x > 0 ? 'off to the right' : 'off to the left'}.`,
          moving,
        ],
        kind: 'exact',
      }
    case 'dipole': {
      const cx = (x * x + y * y) / (2 * x)
      return {
        title: `Released at ${at}`,
        lines: [
          Math.abs(x) < 1e-6
            ? 'On the vertical axis the path is a straight line into the origin.'
            : `This path is a circle through the origin, centred at (${n2(cx)}, 0) with radius ${n2(Math.abs(cx))}. It leaves the origin and returns to it, taking forever at each end.`,
          moving,
        ],
        kind: 'exact',
      }
    }
    case 'vdp':
      return {
        title: `Released at ${at}`,
        lines: [
          Math.hypot(x, y) < 1.2
            ? 'Inside the loop: near the centre the system pushes energy in, so the path spirals outward until it joins the cycle.'
            : 'Outside the loop: far out the system drains energy, so the path spirals inward onto the same cycle.',
          'Wherever you tap, you end on one loop. That is a limit cycle.',
          moving,
        ],
        kind: 'numerical',
      }
    default:
      return { title: `Released at ${at}`, lines: [moving || 'The field is undefined here.', 'The bright path runs forward and backward in time from your tap. Where paths gather, look for a resting point or a loop.'], kind: 'sampled' }
  }
}

export const MOTION: Record<string, Entry> = {
  flows: {
    about: 'Two rates of change define a flow over the plane. Every point has an arrow saying where it moves next, and following the arrows gives a trajectory.',
    act: 'Tap anywhere to release a trajectory from that point; the guide reads what happens to it.',
    topics: {
      _: {
        name: 'Your system',
        see: 'Thousands of motes drift with the field. Their speed and density show where motion is fast or slow.',
        how: [
          'The field is the pair (ẋ, ẏ). Where both are zero nothing moves: a resting point. Near one, the flow is close to linear and looks like a spiral, a centre, a node or a saddle.',
          'Nullclines are the curves where one rate is zero. Crossing one flips the sign of that rate, so between them the flow keeps one direction. Turn on Nullclines to see them.',
        ],
        try: ['Turn on Nullclines and check that paths cross ẋ = 0 straight up or down.', 'Edit ẋ or ẏ and watch the motes reorganise.'],
        real: ['Population models, chemical reactions, electrical circuits and epidemics are all drawn this way.'],
      },
      lv: {
        name: 'Predator–prey',
        see: 'x is prey, y is predators. Every trajectory is a closed loop around one point, so the two populations rise and fall forever, with predators lagging prey by a quarter cycle.',
        eq: ['ẋ = x(1.1 − 0.4y)   prey breed, and are eaten when they meet predators', 'ẏ = y(0.1x − 0.4)   predators grow by eating prey, and die without them'],
        how: [
          'Each population has a threshold. Prey grow exactly when predators number fewer than 1.1 ÷ 0.4 = 2.75. Predators grow exactly when prey number more than 0.4 ÷ 0.1 = 4.',
          'Those two lines, y = 2.75 and x = 4, are the nullclines. They cut the plane into four regions, and in each one the signs of ẋ and ẏ are fixed. That is why the quadrants behave differently: each is a different stage of the same story.',
          'Where the lines cross, (4, 2.75), both rates vanish and the populations balance. Every path circles it anticlockwise, because V = 0.1x − 0.4 ln x + 0.4y − 1.1 ln y never changes along a path.',
        ],
        cases: LV.map(([a, b, c]) => [`${a} (${c})`, b]),
        try: ['Turn on Nullclines: the lines x = 4 and y = 2.75 appear, and each path turns exactly when it crosses one.', 'Tap near (4, 2.75) for a small, quick loop, then near the axes for a huge one where prey nearly die out.', 'Tap in each quadrant and read which stage it is.'],
        real: ['Lynx and snowshoe hare pelts traded by the Hudson’s Bay Company rise and fall in roughly ten-year cycles like these.', 'The same equations describe fish catches, chemical clocks and boom-and-bust markets.', 'They also warn that culling predators can backfire: the prey boom feeds a later predator surge.'],
      },
      pendulum: {
        name: 'Pendulum',
        see: 'x is the angle and y the angular speed. The eye shapes are swings; the wavy bands above and below are spins over the top. Friction makes every path spiral into a resting point.',
        eq: ['ẋ = y', 'ẏ = −sin x − 0.15y'],
        how: [
          'Resting points sit at every multiple of π. Hanging down (0, ±2π, …) is stable: small swings decay as a spiral, with λ = −0.075 ± 0.997i. Balanced upright (±π, …) is a saddle, with λ ≈ 0.93 and −1.08.',
          'The curves through the saddles are separatrices. They divide swinging from spinning, and each well catches the paths that run out of energy above it.',
        ],
        try: ['Tap high above the centre to spin it over the top a few times before it is caught.', 'Edit ẏ to −sin x to remove friction: the spirals become closed loops.'],
        real: ['Clocks, playground swings, and Josephson junctions in superconducting circuits obey the same equation.'],
      },
      vdp: {
        name: 'Van der Pol',
        see: 'Every path, from inside or outside, winds onto one closed loop. That loop is a limit cycle: a rhythm the system chooses for itself.',
        eq: ['ẋ = y', 'ẏ = 1.5(1 − x²)y − x'],
        how: ['For |x| < 1 the middle term pushes energy in; for |x| > 1 it drains energy out. The balance between the two is a single loop, and it is stable from both sides.', 'At the origin λ = 0.75 ± 0.66i, an unstable spiral, so nothing can rest there.'],
        try: ['Tap near the centre and far out, and watch both land on the same loop.', 'Change 1.5 to 5 for sharp relaxation jumps, or to 0.1 for a near circle.'],
        real: ['Van der Pol built it to model vacuum-tube oscillators. It is used for heartbeats, neurons firing and the squeal of brakes.'],
      },
      duffing: {
        name: 'Duffing',
        see: 'Two wells, at x = −1 and x = 1, separated by a hump at the origin. Damping lets every path settle into one well or the other.',
        eq: ['ẋ = y', 'ẏ = x − x³ − 0.25y'],
        how: ['The origin is a saddle (λ ≈ 0.89, −1.14). Each well is a stable spiral (λ = −0.125 ± 1.41i).', 'The two incoming paths of the saddle are the edge between the basins. They wind in as interleaved bands, so a small change in starting point can swap the final well.'],
        try: ['Tap a little left and right of a band edge to see neighbours end in different wells.'],
        real: ['A buckled steel beam, a bistable switch, and energy harvesters that rattle between two states.'],
      },
      spiral: { name: 'Spiral', see: 'Every path circles inward to the origin, turning once every 2π time units while it shrinks.', eq: ['ẋ = −0.2x − y', 'ẏ = x − 0.2y'], how: ['The eigenvalues are −0.2 ± i. The real part sets decay, the imaginary part sets rotation.', 'Flip −0.2 to +0.2 and the same spiral runs outward.'], try: ['Make both 0.2 positive to see an unstable spiral.'], real: ['A damped spring, a car’s suspension settling, or a thermostat overshooting and correcting.'] },
      saddle: { name: 'Saddle', see: 'Paths come in along the vertical axis and leave along the horizontal one. Only those exactly on the vertical axis reach the centre.', eq: ['ẋ = x', 'ẏ = −y'], how: ['The eigenvalues are 1 and −1, so x = x₀e^t and y = y₀e^(−t), and xy stays constant: every path is a hyperbola.'], try: ['Tap very near the vertical axis: the path hugs the centre for a long time before leaving.'], real: ['A ball balanced on a mountain pass: stable one way, unstable the other. Saddles organise every flow around them.'] },
      dipole: { name: 'Dipole', see: 'Every path is a circle through the origin. They leave it on one side and return on the other, like the field lines of a small magnet.', eq: ['ẋ = 2xy', 'ẏ = y² − x²'], how: ['As a complex flow this is ż = −iz², so 1/z moves in straight lines. Inversion turns those lines into circles through the origin.'], try: ['Tap at several points on the x-axis and compare the circles.'], real: ['The field of a bar magnet or of two opposite charges seen from far away.'] },
    },
    read: ({ topic, moment }) => (moment?.kind === 'tap' ? flowsRead(topic, moment.v) : null),
  },

  attractors: {
    about: 'Three rates of change that never settle and never repeat. The path winds forever on a strange attractor: a shape that is bounded but infinitely detailed.',
    act: 'Drag to turn the attractor. The twin starts a hair’s breadth away to show how fast nearby paths part.',
    topics: {
      _: {
        how: ['Every path is drawn onto the attractor, so the shape does not depend on where you start. Yet two nearby starts separate exponentially, so the details cannot be predicted for long. That combination is chaos.'],
        try: ['Leave Twin on and watch the two paths agree, then suddenly part.', 'Move the slider: at some values the attractor collapses to a loop or a point.'],
        real: ['Weather forecasts lose skill after about two weeks for exactly this reason.'],
      },
      lorenz: {
        name: 'Lorenz',
        see: 'Two wings. The path circles one lobe for a while, then jumps to the other at moments that never form a pattern.',
        eq: ['ẋ = 10(y − x)', 'ẏ = x(r − z) − y', 'ż = xy − (8/3)z'],
        how: ['Edward Lorenz cut a model of convection in heated air down to these three equations in 1963. Below r = 1 everything rests at the origin. Up to about 24.7 the paths settle on one of two steady rolls. Beyond that, at the classic r = 28, they wander chaotically between them.', 'Paths part at a rate of about 0.9 per unit time (the largest Lyapunov exponent), so an error doubles roughly every 0.8 time units.'],
        try: ['Drag r below 24 and watch the path spiral into a wing and stop.', 'Push r towards 60: the wings swell and the jumps come faster.'],
        real: ['The butterfly effect began here. Similar equations model lasers, dynamos and water wheels.'],
      },
      rossler: { name: 'Rössler', see: 'A band that spirals out flat, then folds up and back in. Stretching and folding, over and over, like kneading dough.', eq: ['ẋ = −y − z', 'ẏ = x + 0.2y', 'ż = 0.2 + z(x − c)'], how: ['Otto Rössler designed it in 1976 as the simplest chaos he could find. At small c the orbit is a single loop. As c grows the loop doubles, doubles again, and becomes chaotic, with 5.7 the classic setting.'], try: ['Slide c down slowly and count the loops as they halve.'], real: ['Period doubling on the way to chaos appears in dripping taps, heart arrhythmias and electronic circuits.'] },
      thomas: { name: 'Thomas', see: 'A cyclically symmetric tangle: swap x → y → z → x and the equations do not change.', eq: ['ẋ = sin y − bx', 'ẏ = sin z − by', 'ż = sin x − bz'], how: ['b is friction. Large b pins everything at the origin; near 0.208 the motion is chaotic; as b shrinks to 0 the path becomes a random walk through a lattice of cells.'], try: ['Lower b and watch the knot spread out into a lattice.'], real: ['A model for feedback loops among three identical parts.'] },
      aizawa: { name: 'Aizawa', see: 'A sphere-like shell with a tube running through its axis. The path spirals round the shell, then shoots up the tube.', eq: ['ẋ = (z − 0.7)x − 3.5y', 'ẏ = 3.5x + (z − 0.7)y', 'ż = 0.6 + az − z³/3 − (x² + y²)(1 + 0.25z) + 0.1zx³'], how: ['The first two equations turn the path about the z-axis; the third lifts and drops it, so the motion alternates between orbiting and climbing.'], try: ['Turn it to look straight down the tube.'], real: ['A favourite of generative artists for its organic shape.'] },
      halvorsen: { name: 'Halvorsen', see: 'Three lobes, one for each axis, arranged with threefold symmetry.', eq: ['ẋ = −ax − 4y − 4z − y²', 'and the same with x, y, z rotated'], how: ['Each variable is pushed by the other two and squashed by its own square, so the path is passed around between three lobes.'], try: ['Slide a: lower values give a looser, wilder tangle.'], real: ['Another symmetric model of three coupled parts.'] },
    },
    read: ({ topic, state }) => {
      const k = num(state.knob)
      if (topic !== 'lorenz' || !Number.isFinite(k)) return null
      if (k < 1) return { title: `r = ${n2(k)}`, lines: ['Below 1 the air does not convect at all: every path falls to the origin.'] }
      if (k < 13.9) return { title: `r = ${n2(k)}`, lines: ['Two steady convection rolls. Each path spirals straight into one of them.'] }
      if (k < 24.7) return { title: `r = ${n2(k)}`, lines: ['Paths may wander chaotically for a while, then settle into a steady roll. Chaos here is only a transient.'] }
      return { title: `r = ${n2(k)}`, lines: ['Chaos: the steady rolls are unstable, and the path jumps between the wings forever without repeating.'] }
    },
  },

  physics: {
    about: 'Newton’s second law, solved step by step: force sets acceleration, acceleration changes velocity, velocity changes position.',
    act: 'Drag a body to set where it starts. On the double pendulum, a tap releases a ghost twin one thousandth of a radian away.',
    topics: {
      _: { how: ['Without damping, energy is conserved. The readout shows how far the numerical solution drifts from that, which is a check on the method rather than on physics.'], try: ['Raise damping and watch energy drain away.'], real: ['Every physics engine in a game or film works like this, one small time step at a time.'] },
      spring: { name: 'Spring', see: 'A mass on a spring. The force pulls back in proportion to the stretch, so the motion is a pure sine wave.', eq: ['ẍ = −6x − cẋ'], how: ['The period is 2π/√6 ≈ 2.57 seconds whatever the amplitude. With damping the swings shrink by the same fraction each cycle.'], try: ['Drag it far and near: the period stays the same.'], real: ['Car suspensions, building isolators, quartz watches and the bonds between atoms.'] },
      pendulum: { name: 'Pendulum', see: 'A rod of length 1.4 m swinging under gravity.', eq: ['θ̈ = −(g/L) sin θ − cθ̇'], how: ['For small swings the period is 2π√(L/g) ≈ 2.37 s. Wider swings take longer, because sin θ grows more slowly than θ, and a swing from almost straight up takes very long indeed.'], try: ['Drag it nearly upside down and watch it hang at the top.'], real: ['Pendulum clocks kept the world’s time for three centuries.'] },
      double: { name: 'Double pendulum', see: 'A pendulum hanging from a pendulum. Simple to build, impossible to predict.', eq: ['two coupled equations for θ₁ and θ₂, from the Lagrangian'], how: ['At high energy the motion is chaotic: two starts a thousandth of a radian apart agree for a few seconds and then do completely different things.', 'Released low, the motion stays regular and the twins stay together.'], try: ['Tap to release a ghost twin and watch when it parts.', 'Drag both arms low for gentle, regular swings.'], real: ['A robot arm, a gymnast on a high bar, and a golf swing all have double-pendulum dynamics.'] },
      orbit: { name: 'Orbit', see: 'A planet under inverse-square gravity from a fixed sun.', eq: ['r̈ = −r/|r|³'], how: ['Kepler’s laws fall out: bound orbits are ellipses with the sun at a focus, they sweep equal areas in equal times, and the period squared grows as the size cubed.', 'Energy E = ½v² − 1/r decides the fate. Below zero the orbit is a closed ellipse; at zero or above the planet escapes for good.'], try: ['Drag and throw the planet. A gentle throw gives an ellipse; a hard one sends it away.'], real: ['Satellite launches, transfer orbits to Mars, and the slingshots that carried Voyager past the outer planets.'] },
    },
    read: ({ topic, moment }) => {
      const s = moment?.kind === 'set' ? (moment.v.s as string).split(',').map(Number) : null
      if (!s) return null
      if (topic === 'orbit') {
        const r = Math.hypot(s[0], s[1])
        const E = (s[2] ** 2 + s[3] ** 2) / 2 - 1 / r
        if (E >= 0) return { title: `Energy ${n2(E, 3)}`, lines: ['Zero or above: the planet has escape speed and will not come back.'], kind: 'exact' }
        const a = -1 / (2 * E)
        return { title: `Energy ${n2(E, 3)}`, lines: [`Bound: an ellipse with semi-major axis ${n2(a)}, going round every ${n2(2 * Math.PI * a ** 1.5)} time units.`], kind: 'exact' }
      }
      if (topic === 'pendulum') return { title: `Released at ${n2((s[0] * 180) / Math.PI, 0)}°`, lines: [Math.abs(s[0]) < 0.35 ? 'A small swing: nearly a sine wave, period close to 2.37 s.' : 'A wide swing: slower than the small-angle period of 2.37 s, and no longer a pure sine.'] }
      if (topic === 'spring') return { title: `Stretched to ${n2(s[0])}`, lines: ['The period stays 2.57 s however far you pull it; only the amplitude changes.'], kind: 'exact' }
      if (topic === 'double') return { title: `Released at ${n2((s[0] * 180) / Math.PI, 0)}° and ${n2((s[1] * 180) / Math.PI, 0)}°`, lines: [Math.abs(s[0]) + Math.abs(s[1]) < 1 ? 'Low and gentle: the motion stays regular.' : 'High energy: expect chaos. Tap to release a twin and see how long they agree.'] }
      return null
    },
  },

  spin: {
    about: 'A rigid body spun about one of its three principal axes. Two of the axes are stable; spinning about the middle one is not.',
    act: 'Drag to turn the camera. Choose an axis and a nudge, and watch what the body does.',
    topics: {
      _: {
        see: 'A T-handle spinning freely in space, with its angular momentum drawn as a fixed arrow. The trail is the tip of the spin axis as seen from the body.',
        eq: ['I₁ω̇₁ = (I₂ − I₃)ω₂ω₃', 'I₂ω̇₂ = (I₃ − I₁)ω₃ω₁', 'I₃ω̇₃ = (I₁ − I₂)ω₁ω₂'],
        how: ['Energy and angular momentum are both conserved. Each fixes a surface in the space of spins, and the motion runs along where they meet. Around the long and flat axes these curves are small loops; around the middle axis they cross, and the spin is thrown across to the far side.'],
        try: ['Compare all three axes with the same nudge.', 'Make the nudge tiny on the middle axis: the flips come later but still come.'],
        real: ['Cosmonaut Vladimir Dzhanibekov saw a wing nut flip like this on the Salyut 7 station in 1985.', 'Satellites must be spun about their axis of greatest inertia, as Explorer 1 learned when it tumbled.'],
      },
      e1: { name: 'Long axis', see: 'Spinning about the axis of least inertia. A small nudge just wobbles round the axis: stable.' },
      e2: { name: 'Middle axis', see: 'The tennis-racket effect. The body spins steadily, then flips half over, then back, again and again.', how: ['Along the middle axis (I₂ between I₁ = 1 and I₃ = 3) the nudge grows exponentially instead of staying small. The flips are regular because energy and momentum bring it back the same way each time.'] },
      e3: { name: 'Flat axis', see: 'Spinning about the axis of greatest inertia: the most stable spin of all.' },
    },
    read: ({ topic, state }) => {
      const f = num(state.flips)
      if (topic !== 'e2' || !Number.isFinite(f)) return null
      return { title: f ? `${f} flip${f === 1 ? '' : 's'} so far` : 'Waiting for the first flip', lines: [`Nudge ${n2(num(state.eps), 3)}. A smaller nudge delays the flips, but only by the logarithm of how small it is, so even a tiny one flips soon.`], kind: 'numerical' }
    },
  },

  waves: {
    about: 'The wave equation on a grid: each cell is pulled towards the average of its neighbours, so a disturbance spreads out at a fixed speed.',
    act: 'Press or drag on the water to drop ripples where you touch.',
    topics: {
      _: {
        eq: ['∂²u/∂t² = c² ∇²u'],
        how: ['Where two crests meet they add; where a crest meets a trough they cancel. That is interference, and every pattern here comes from it.'],
        try: ['Drop two ripples close together and look for the calm lines between them.'],
        real: ['Sound, light, water and radio all obey this equation.'],
      },
      ripple: { name: 'Ripple tank', see: 'Open water. Drops spread as circles and pass through each other unchanged.' },
      double: { name: 'Double slit', see: 'A plane wave hits a wall with two gaps. Beyond it, two circular waves overlap into bright and dark fans.', how: ['Along some directions the paths from the two slits differ by a whole wavelength: crests meet crests and the wave is strong. Halfway between they differ by half a wavelength and cancel.', 'Longer waves spread the fans wider; slits further apart pack them closer.'], try: ['Raise the wavelength and watch the fans open.'], real: ['Thomas Young’s experiment proved light is a wave. Done one electron at a time, it shows that matter is too.'] },
      single: { name: 'Single slit', see: 'One gap. The wave spreads into a broad central beam with weaker side lobes.', how: ['Each part of the gap acts as its own source. Their waves cancel at angles where the gap spans a whole number of wavelengths, which gives the dark gaps between lobes.'], try: ['Lengthen the waves: narrow gaps spread light more.'], real: ['Diffraction limits how sharp a telescope or a camera can see.'] },
      lens: { name: 'Lens', see: 'Waves slow down inside a thick region, bend, and come to a focus.', how: ['The wave travels slower in the lens. The middle is thicker, so it is held back most, and the wavefront curves inward towards a point.'], real: ['Eyes, cameras and microscopes; sound lenses in concert halls; gravitational lenses bending starlight.'] },
      pair: { name: 'Two sources', see: 'Two sources in step. Their circles overlap in a fan of calm and strong lines.', how: ['On each calm line the distances to the two sources differ by an odd number of half-wavelengths.'], real: ['Noise-cancelling headphones, phased-array radar and 5G beamforming steer waves this way.'] },
      drum: { name: 'Drum', see: 'A closed membrane. Waves reflect off the rim and settle into standing patterns.', how: ['Only certain shapes fit the drum: its modes. Each mode has still lines, called nodes, and a pitch of its own.'], real: ['Chladni plates, guitar bodies and the ringing of a bell.'] },
    },
  },
}
