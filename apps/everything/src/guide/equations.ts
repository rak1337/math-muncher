// What the guide says about Seventeen, Ian Stewart's equations at work, and about Ramanujan.
import { type Entry, n2, num } from './types.ts'

/** One paragraph for each way of seeing an equation: what that setting is and why the rule governs it. */
const MEDIA: Record<string, Record<string, [string, string]>> = {
  pythagoras: {
    proof: ['The proof', 'Four copies of the triangle sit inside a square of side a + b. Arrange them one way and the space left over is one tilted square, c². Arrange them another way and it is two squares, a² and b². The big square never changed, so the leftovers are equal.'],
    rope: ['A knotted rope', 'A loop with twelve equally spaced knots, pulled tight into sides of 3, 4 and 5, makes a right angle at the corner, because 9 + 16 = 25. Builders have set out square corners this way for thousands of years.'],
    screen: ['A television', 'Screens are sold by their diagonal. A 16:9 picture 47.9 inches wide and 27 inches tall has a diagonal of √(47.9² + 27²) ≈ 55 inches.'],
    map: ['A map', 'Walk 3 km east and 4 km north and you are 5 km from where you began, as the crow flies. Over short distances the Earth is flat enough for this; GPS uses the curved version for long ones.'],
  },
  logarithms: {
    rule: ['A slide rule', 'The scales are marked at distances proportional to log x. Slide one along the other and you add two lengths, log x + log y, which is log(xy): you read the product off the scale. Engineers multiplied this way until the 1970s.'],
    sound: ['Loudness', 'Decibels are ten times the logarithm of power. Ten speakers give ten times the power but only 10 dB more, because 10 log₁₀ 10 = 10. A hundred speakers give 20 dB. Your ears work on the same logarithmic scale.'],
    quake: ['Earthquakes', 'Each step of magnitude means ten times the ground motion and about 31.6 times the energy, since energy grows as 10^(1.5M). A magnitude 8 releases roughly a thousand times the energy of a 6.'],
    acid: ['Acidity', 'pH = −log₁₀ of the hydrogen-ion concentration. Lemon juice at pH 2 has ten times the hydrogen ions of a cola at pH 3, and a hundred thousand times those of pure water at pH 7.'],
  },
  calculus: {
    car: ['A car', 'The speedometer shows the derivative of the distance travelled: how fast position changes at that instant. Brake hard and the derivative of speed, the acceleration, goes negative.'],
    coffee: ['A cooling cup', 'Newton’s law of cooling: the temperature falls at a rate proportional to how much hotter the coffee is than the room. A rate that depends on the amount gives an exponential, so the coffee cools fast at first and slowly at the end.'],
    cells: ['Bacteria', 'Each cell divides at a steady rate, so the population grows at a rate proportional to its size: dN/dt = rN. The solution is exponential growth, which is why a culture seems to appear overnight.'],
  },
  gravity: {
    moon: ['The Moon', 'At exactly the circular speed the Moon falls towards the Earth as fast as the Earth curves away beneath it, forever. Slower and the orbit dips inward into an ellipse; faster and it swings outward.'],
    iss: ['The space station', 'At 400 km up the station needs about 7.7 km/s to stay up and goes round every 92 minutes. The same law that holds the Moon holds it, at about a sixtieth of the distance.'],
    comet: ['A comet', 'Launched well above the circular speed, the orbit stretches into a long ellipse that races past the Sun and crawls far out. At √2 ≈ 1.414 times the circular speed the ellipse opens into an escape.'],
  },
  i: {
    plane: ['Quarter turns', 'Multiplying by i turns any point a quarter turn about the origin. Do it twice and you have turned half way round, which is multiplying by −1. That is all i² = −1 says.'],
    current: ['Mains electricity', 'Engineers write an alternating voltage as a point turning round a circle 50 or 60 times a second. The voltage you measure is its shadow on one axis. Adding currents becomes adding arrows, and capacitors and coils become multiplication by ±i.'],
    turn: ['Steering', 'To turn a direction by an angle θ, multiply by cos θ + i sin θ. Games, robots and phone compasses chain rotations this way; quaternions do the same in three dimensions.'],
  },
  polyhedra: {
    solids: ['The Platonic solids', 'Count corners, edges and faces of any of the five regular solids and V − E + F comes to 2. The cube: 8 − 12 + 6. The icosahedron: 12 − 30 + 20.'],
    ball: ['A football', 'Twelve pentagons and twenty hexagons: 60 corners, 90 edges and 32 faces, and 60 − 90 + 32 = 2. Euler’s formula is why a ball sewn from hexagons alone cannot close; it forces exactly twelve pentagons.'],
    torus: ['A doughnut', 'Cover a doughnut with a grid and V − E + F comes to 0 however fine the grid. The 2 for a ball and the 0 for a doughnut measure the hole, not the shape.'],
  },
  normal: {
    height: ['Heights', 'Height is the sum of many small genetic and environmental nudges, so it comes out close to a bell curve. The shaded tail is the share of people taller than the line.'],
    scores: ['Exam scores', 'A long exam is the sum of many small successes and slips, so marks spread into a bell. Grading on a curve assumes exactly this.'],
    bolts: ['Factory bolts', 'Tiny random variations add up to a bell around the target size. A tighter tolerance rejects more bolts; quality engineers set it so the rejects are a known, small fraction.'],
  },
  wave: {
    string: ['A guitar string', 'Waves travel along the string at √(tension ÷ mass per length) and reflect from both ends, so only wavelengths that fit the string survive. Tighten it and the pitch rises. Pluck it near the end for a bright sound full of harmonics; in the middle for a soft one.'],
    crowd: ['A stadium wave', 'Nobody moves sideways: each person stands and sits a moment after their neighbour. The wave equation describes the pattern travelling, not the people.'],
    sea: ['A tsunami', 'In water shallow compared with the wavelength, speed is √(g × depth). Over 4 km of ocean that is about 200 m/s, the speed of a jet. Near the shore it slows, and the wave piles up.'],
  },
  fourier: {
    square: ['A square wave', 'Only the odd harmonics, each with amplitude 1/n. However many you add, the sum overshoots the corners by about 9%: the Gibbs effect.'],
    saw: ['A violin', 'The bow catches the string and lets it slip, over and over, which makes a sawtooth. A sawtooth holds every harmonic with amplitude 1/n, and that is why a violin sounds rich.'],
    chord: ['A piano chord', 'Three notes sounding together make one tangled pressure wave. The transform pulls it apart into the peaks of each note, which is what a tuner app does.'],
  },
  maxwell: {
    radio: ['FM radio', 'Around 100 MHz the wavelength is about 3 m, which is why car aerials are about a metre long.'],
    oven: ['A microwave oven', 'At 2.45 GHz the wavelength is about 12 cm. The waves set up standing patterns inside, with hot and cold spots, which is why the plate turns.'],
    light: ['Light', 'Green light near 545 THz has a wavelength near 550 nm. Maxwell found that his equations predict waves at the speed of light and concluded that light is one.'],
    xray: ['X-rays', 'Wavelengths around a tenth of a nanometre, the size of atoms. They pass through soft tissue and stop at bone, and they reveal crystal structures, DNA’s included.'],
  },
  thermo: {
    gas: ['A gas', 'Start the molecules packed in one corner. There are vastly more spread-out arrangements than bunched ones, so the gas spreads and never gathers back. Entropy counts those arrangements.'],
    ink: ['A drop of ink', 'Every speck wanders at random. Nothing pushes the ink outward; spread-out is simply the overwhelmingly likely state.'],
    heat: ['Hot and cold', 'Fast molecules on one side, slow on the other. Collisions share the energy until both sides match. Heat flows from hot to cold because that is the direction entropy grows.'],
  },
  relativity: {
    clip: ['A paperclip', 'One gram of mass is 9 × 10¹³ joules, about 21 kilotons of TNT. Ordinary chemistry never gets at it because it converts only a billionth of the mass or less.'],
    sun: ['The Sun', 'The Sun shines at 3.8 × 10²⁶ W, so it loses about four million tonnes of mass every second, turned into light by fusing hydrogen into helium.'],
    fission: ['Uranium', 'When a uranium-235 nucleus splits, the pieces weigh about 0.1% less than the whole. That missing mass, times c², is the energy of a nuclear reactor.'],
  },
  schrodinger: {
    box: ['An electron in a box', 'Only standing waves fit, so the energy comes in levels: Eₙ = n²h² ÷ (8mL²). Mix two levels and the electron sloshes back and forth at the frequency set by their energy difference.'],
    dot: ['A quantum dot', 'A crystal a few nanometres across is a box for electrons. Smaller boxes push the levels apart, so the light given off moves from red to blue. The scene uses a bare electron; real dots use an effective mass, but the trend is the same, and it is why QLED screens can be tuned by size.'],
  },
  information: {
    coin: ['A coin', 'A fair coin carries exactly one bit per toss. Bias it and each toss tells you less, because you could mostly have guessed; at certainty it tells you nothing.'],
    dice: ['A loaded die', 'A fair die gives log₂ 6 ≈ 2.585 bits a throw. Loading it towards six lowers the entropy, and a compressor could store the throws in fewer bits.'],
    text: ['English', 'Letter frequencies alone give about 4.1 bits a letter. Using context, Shannon estimated about one bit, which is why text compresses so well and why autocorrect works.'],
  },
  chaos: {
    cobweb: ['The cobweb', 'Go up to the curve to apply the rule, across to the diagonal to feed the answer back in. Where the steps spiral in, the population settles; where they never repeat, it is chaotic.'],
    fig: ['Period doubling', 'Each column is one value of k, showing where the population ends up. One value splits into two, then four, eight, and so on faster and faster, until chaos at k ≈ 3.5699. The splits shrink by Feigenbaum’s 4.669 each time, in every system that doubles this way.'],
    pop: ['Beetles', 'Two populations that start one in a million apart. In the chaotic range the gap roughly doubles each generation, so within a few dozen they have nothing to do with each other. This is why weather forecasts run out after about two weeks.'],
  },
  blackscholes: {
    call: ['A call option', 'The right to buy the share at the strike price. It is worth more when the price is high, when there is more time, and when the price swings more, since a big rise pays and a big fall costs no more than the premium.'],
    put: ['A put option', 'The right to sell at the strike. It is insurance against a fall, and costs more when the share is volatile.'],
  },
}

const regime = (k: number) =>
  k < 3 ? 'The population settles to one value.'
  : k < 3.4495 ? 'It settles into a cycle of two: boom one year, bust the next.'
  : k < 3.5441 ? 'A cycle of four.'
  : k < 3.5699 ? 'Cycles of eight, sixteen and more, doubling faster and faster.'
  : k > 3.8284 && k < 3.8415 ? 'A window of order inside chaos: a cycle of three. By the Li–Yorke theorem, a cycle of three forces cycles of every length.'
  : 'Chaos: the values never repeat, and two starts a millionth apart soon disagree completely.'

export const EQUATIONS: Record<string, Entry> = {
  seventeen: {
    about: 'Seventeen equations Ian Stewart chose as the ones that changed the world, from Pythagoras to Black–Scholes. Each one is shown at work in several real settings.',
    act: 'Turn the dial to move through history. The settings along the top show the same equation in different jobs; the sliders change the numbers, and the readout is computed by the engine.',
    topics: {
      _: {
        name: 'Seventeen equations',
        see: 'One equation at a time, doing its job. The readout gives the numbers that matter in the current setting, each marked exact, numerical or sampled.',
        how: ['An equation earns its place here by changing what people could build, predict or understand. Each was a piece of pure reasoning before it was a tool.'],
        real: ['Ian Stewart, “Seventeen Equations That Changed the World”, 2012.'],
      },
      pythagoras: {
        name: 'Pythagoras’s theorem',
        eq: ['a² + b² = c²'],
        how: ['For a right-angled triangle the squares on the two short sides add up to the square on the long one. It is the rule that turns coordinates into distances: the distance between (x₁, y₁) and (x₂, y₂) is √((x₂ − x₁)² + (y₂ − y₁)²).', 'Babylonian tablets list right triangles a thousand years before Pythagoras. The theorem is older than its name.'],
        try: ['Set a = 3, b = 4 and then 5, 12: whole-number triangles are rare, and Euclid found how to make them all.'],
        real: ['Surveying, navigation, every distance a computer computes.'],
      },
      logarithms: {
        name: 'Logarithms',
        eq: ['log(xy) = log x + log y'],
        how: ['A logarithm turns multiplication into addition. Napier spent twenty years computing tables so astronomers could multiply long numbers by looking up two logs and adding.', 'Logarithmic scales also match how we sense the world: equal ratios of loudness or brightness feel like equal steps.'],
        real: ['Decibels, the Richter and moment magnitude scales, pH, star magnitudes, musical octaves.'],
      },
      calculus: {
        name: 'Calculus',
        eq: ['df/dt = lim (f(t + h) − f(t)) ÷ h as h → 0'],
        how: ['The derivative is the rate of change at an instant: the slope of the graph as you zoom in until it looks straight.', 'Most laws of nature say how fast something changes, not what it is. Calculus turns those rates back into histories.'],
        real: ['Every simulation of motion, growth, heat or money.'],
      },
      gravity: {
        name: 'Newton’s law of gravity',
        eq: ['F = G m₁ m₂ ÷ d²'],
        how: ['Every mass pulls every other, with a force that falls with the square of the distance. Newton showed that this one rule gives Kepler’s ellipses, the tides and the falling apple.', 'An orbit is falling while moving sideways fast enough to keep missing.'],
        try: ['Lower the launch speed below 1× and watch the orbit dip; push the comet towards 1.4× and the ellipse stretches towards escape at √2.'],
        real: ['Satellite orbits, spacecraft slingshots, the discovery of Neptune from the wobble of Uranus.'],
      },
      i: {
        name: 'The square root of minus one',
        eq: ['i² = −1', 'e^(iθ) = cos θ + i sin θ'],
        how: ['No real number squares to −1, so for centuries i was called imaginary. Read as a quarter turn it is perfectly concrete: complex numbers are arrows, and multiplying them turns and stretches.'],
        real: ['Electrical engineering, signal processing, quantum mechanics, which is written in complex numbers from the start.'],
      },
      polyhedra: {
        name: 'Euler’s formula for polyhedra',
        eq: ['V − E + F = 2'],
        how: ['Squash, stretch or subdivide a solid without tearing it and V − E + F stays the same. It is one of the first invariants of topology: it sees holes and ignores shape.'],
        real: ['Chemists use it to count the pentagons in carbon cages like buckminsterfullerene; it checks every 3D mesh in a game.'],
      },
      normal: {
        name: 'The normal distribution',
        eq: ['density = e^(−(x − μ)² ÷ 2σ²) ÷ (σ √(2π))'],
        how: ['The central limit theorem: add up many small independent effects and the total follows a bell curve, whatever the effects were.', 'About 68% falls within one standard deviation of the mean, 95% within two and 99.7% within three. The bars are sampled; the curve and the tail are computed.'],
        real: ['Measurement error, quality control, polling margins, IQ scales.', 'It fails for things with fat tails, such as market crashes and city sizes.'],
      },
      wave: {
        name: 'The wave equation',
        eq: ['∂²u/∂t² = c² ∂²u/∂x²'],
        how: ['The acceleration of each piece is proportional to how curved the shape is there. The result is a shape that travels at speed c without changing.', 'D’Alembert found the general solution: any shape moving left plus any shape moving right.'],
        real: ['Music, earthquakes, sonar, tsunami warnings.'],
      },
      fourier: {
        name: 'The Fourier transform',
        eq: ['f̂(ω) = ∫ f(x) e^(−2πixω) dx'],
        how: ['Any signal is a sum of pure sine waves. The transform tells you how much of each frequency is in it.', 'Fourier claimed it for heat flow in 1807 and was doubted for years; even jagged functions turned out to be sums of smooth waves.'],
        real: ['JPEG and MP3 compression, MRI scanners, Wi-Fi, earthquake analysis.'],
      },
      maxwell: {
        name: 'Maxwell’s equations',
        eq: ['∇·E = 0', '∇·H = 0', '∇×E = −(1/c) ∂H/∂t', '∇×H = (1/c) ∂E/∂t'],
        how: ['A changing electric field makes a magnetic one and a changing magnetic field makes an electric one. Each sustains the other, and the pair travels as a wave at c = 1 ÷ √(μ₀ε₀), the speed of light.', 'Radio, microwaves, light and X-rays are the same wave at different frequencies: wavelength = c ÷ frequency.'],
        real: ['Every radio, phone, Wi-Fi router and power station.'],
      },
      thermo: {
        name: 'The second law of thermodynamics',
        eq: ['dS ≥ 0', 'S = k log W'],
        how: ['Entropy S counts, on a log scale, the microscopic arrangements W that look the same from outside. Disordered states have overwhelmingly more arrangements, so systems drift towards them.', 'Nothing forbids the gas from gathering back in its corner; it is just so improbable that it never happens.'],
        real: ['Engines, refrigerators, why time seems to run one way.'],
      },
      relativity: {
        name: 'Relativity',
        eq: ['E = mc²'],
        how: ['Mass is a form of energy, and c² ≈ 9 × 10¹⁶ m²/s² is the exchange rate. Because it is so large, a tiny mass is an enormous energy.'],
        real: ['Nuclear power, the Sun, PET scanners that detect matter meeting antimatter.'],
      },
      schrodinger: {
        name: 'Schrödinger’s equation',
        eq: ['iħ ∂ψ/∂t = Ĥψ', 'Eₙ = n²h² ÷ (8mL²) in a box'],
        how: ['A particle is described by a wave, ψ. Where |ψ|² is large the particle is likely to be found.', 'Confined waves can only have certain shapes, so energy comes in levels. That is the quantum in quantum mechanics.'],
        real: ['Lasers, transistors, LEDs, MRI, quantum-dot displays.'],
      },
      information: {
        name: 'Information theory',
        eq: ['H = −Σ p log₂ p'],
        how: ['Information is surprise. An outcome with probability p carries log₂(1/p) bits, and entropy H is the average.', 'Shannon proved that H is the limit of lossless compression, and that any channel has a capacity below which errors can be corrected as well as you like.'],
        real: ['ZIP files, mobile networks, error-correcting codes on every disc and in every message from a space probe.'],
      },
      chaos: {
        name: 'Chaos theory',
        eq: ['xₜ₊₁ = k xₜ (1 − xₜ)'],
        how: ['A population that grows when small and is checked by crowding when large. Robert May showed in 1976 that this simple rule can settle, oscillate or behave chaotically depending on k alone.', 'Chaos is not randomness: the rule is exact. It is extreme sensitivity, where tiny differences grow exponentially.'],
        cases: [['k below 3', 'Settles'], ['3 to 3.449', 'Two-year cycle'], ['3.449 to 3.570', 'Doubling cascade'], ['Above 3.570', 'Chaos, with windows of order']],
        real: ['Weather, insect outbreaks, dripping taps, heart rhythms.'],
      },
      blackscholes: {
        name: 'The Black–Scholes equation',
        eq: ['∂V/∂t + ½σ²S² ∂²V/∂S² + rS ∂V/∂S − rV = 0'],
        how: ['An option’s value V depends on the share price S and time. Hedge it with the right amount of the share and the randomness cancels, leaving an equation like heat flow.', 'It assumes prices move by normally distributed steps. Real markets have fatter tails, and that gap has cost fortunes.'],
        real: ['Scholes and Merton shared the 1997 Nobel prize; Black had died in 1995. Long-Term Capital Management, built on the method, collapsed in 1998.'],
      },
      navier: {
        name: 'The Navier–Stokes equation',
        eq: ['ρ(∂v/∂t + v·∇v) = −∇p + ∇·T + f'],
        how: ['Newton’s second law for a fluid: each parcel accelerates under pressure, viscous friction and outside forces.', 'Whether smooth solutions always exist in three dimensions is one of the seven Millennium Prize problems.', 'The simulation for this one lives in its own project: a lattice Boltzmann solver in Rust, at github.com/rak1337/navier-stokes.'],
        real: ['Aircraft and car design, weather forecasting, blood flow, ocean currents.'],
      },
    },
    read: ({ topic, state }) => {
      const m = MEDIA[topic]?.[String(state.medium)]
      if (!m) return null
      const lines = [m[1]]
      if (topic === 'chaos') lines.push(`k = ${n2(num(state.k), 3)}: ${regime(num(state.k))}`)
      return { title: m[0], lines }
    },
  },

  ramanujan: {
    about: 'Five discoveries of Srinivasa Ramanujan, the self-taught mathematician from Madras whose letters to G. H. Hardy in 1913 began one of the great collaborations.',
    act: 'Pick a discovery along the top. The slider walks through it; every number in the readout comes from the engine, exactly where it can be.',
    topics: {
      _: {
        name: 'Ramanujan',
        see: 'Each scene draws one result and the readout checks it.',
        how: ['Ramanujan had little formal training and wrote results without proofs, often thousands at a time in his notebooks. Hardy said some of them “defeated me completely”; mathematicians are still proving them.'],
      },
      taxicab: {
        name: 'The taxicab number',
        eq: ['1729 = 1³ + 12³ = 9³ + 10³'],
        how: ['Hardy visited Ramanujan in hospital in 1918 and remarked that his taxi’s number, 1729, was dull. Ramanujan answered that it was the smallest number expressible as a sum of two cubes in two different ways.', 'Bernard Frénicle de Bessy had found it in 1657, but Ramanujan knew it the way one knows an old friend.', 'Below a hundred million there are 485 such numbers, and only one, 87 539 319, is a sum of two cubes in three ways.'],
        try: ['Slide to the 455th to see three pairs of cubes.'],
        real: ['Sums of cubes lead to elliptic curves, the objects behind Fermat’s Last Theorem and modern cryptography.'],
      },
      partitions: {
        name: 'Partitions',
        eq: ['p(n) ~ e^(π√(2n/3)) ÷ (4n√3)', 'p(5k + 4) ≡ 0 mod 5', 'p(7k + 5) ≡ 0 mod 7', 'p(11k + 6) ≡ 0 mod 11'],
        how: ['A partition of n is a way of writing it as a sum of positive whole numbers, ignoring order. 4 = 3 + 1 = 2 + 2 = 2 + 1 + 1 = 1 + 1 + 1 + 1, so p(4) = 5. Each Young diagram is one partition, its rows the parts.', 'Hardy and Ramanujan found the growth formula in 1918. Percy MacMahon computed p(200) = 3 972 999 029 388 by hand to check it; Rademacher later turned their method into an exact series.', 'Ramanujan also noticed that p(n) is divisible by 5, 7 or 11 along certain steps. Freeman Dyson found a combinatorial reason for 5 and 7 in 1944; George Andrews and Frank Garvan found one for all three in 1988.'],
        try: ['Slide to n = 999: it is 4 more than a multiple of 5 and 5 more than a multiple of 7, so p(999) divides by both.'],
        real: ['Partitions count the energy states of particles in statistical physics and the ways to make change.'],
      },
      pi: {
        name: 'A series for π',
        eq: ['1/π = (2√2 ÷ 9801) Σ (4k)! (1103 + 26390k) ÷ ((k!)⁴ 396^(4k))'],
        how: ['Published in 1914, without proof. Each term adds about eight correct decimals, against one correct decimal for every few terms of older series.', 'Bill Gosper used it in 1985 to compute 17 million digits of π, before anyone had proved it was right. The Borweins proved it in 1987.'],
        real: ['The Chudnovsky brothers’ series, built on Ramanujan’s ideas, gives about 14 digits a term and sets the modern records.'],
      },
      twelfth: {
        name: '1 + 2 + 3 + ⋯ = −1/12',
        eq: ['Σ n e^(−n/N) = N² − 1/12 + O(N⁻²)', 'Σ n for n ≤ N = N²/2 + N/2'],
        how: ['The sum diverges; it does not equal anything in the ordinary sense. In his second letter to Hardy, Ramanujan wrote it as −1/12 “under my theory”, meaning a constant that survives when the divergent part is taken away.', 'Damp the terms smoothly, by e^(−n/N), and the total is N² − 1/12 plus a remainder that vanishes. The N² runs off to infinity; the −1/12 stays. Any smooth damping gives the same constant, and it equals ζ(−1).', 'Cut the sum sharply at N and the total is exactly N²/2 + N/2, with no constant at all. The −1/12 is still made at the start of the sum, but the hard edge at N makes +1/12 and cancels it. The Euler–Maclaurin formula shows both.'],
        cases: [['Smooth cutoff', 'Total − N² → −1/12'], ['Sharp cutoff', 'Total − N²/2 − N/2 = 0 exactly']],
        real: ['The same subtraction gives the Casimir force between two metal plates in a vacuum, and the 26 dimensions of bosonic string theory.'],
      },
      radical: {
        name: 'A nested radical',
        eq: ['3 = √(1 + 2√(1 + 3√(1 + 4√(1 + ⋯))))', 'n + 1 = √(1 + n(n + 2))'],
        how: ['Ramanujan posed this in the Journal of the Indian Mathematical Society in 1911. Nobody answered for months, so he published the answer himself.', 'The trick is the identity n + 1 = √(1 + n(n + 2)). Write 3 = √(1 + 2·4), then 4 = √(1 + 3·5), then 5 = √(1 + 4·6), and keep unrolling.', 'Truncate the tower at any depth and the value falls short of 3, but by less at every level: under a millionth by depth 24.'],
        real: ['Infinite expressions like this are the ancestors of continued fractions, which Ramanujan also mastered.'],
      },
    },
    read: ({ topic, state }) => {
      if (topic === 'twelfth') {
        const N = Math.round(num(state.N))
        if (!Number.isFinite(N)) return null
        return state.medium === 'sharp'
          ? { title: `Sharp cutoff at N = ${N}`, lines: [`1 + 2 + ⋯ + ${N} = ${(N * (N + 1)) / 2}, which is ${N}²/2 + ${N}/2 exactly. Nothing is left for −1/12.`], kind: 'exact' }
          : { title: `Smooth cutoff, N = ${N}`, lines: ['Terms fade by e^(−n/N) instead of stopping. Take away N² and what remains approaches −1/12 as N grows.'], kind: 'numerical' }
      }
      if (topic === 'partitions') {
        const n = Math.round(num(state.n))
        if (!Number.isFinite(n)) return null
        const hits = [[5, 4], [7, 5], [11, 6]].filter(([q, r]) => n % q === r).map(([q]) => q)
        return hits.length ? { title: `n = ${n}`, lines: [`p(${n}) is divisible by ${hits.join(' and ')}, as Ramanujan’s congruences predict.`], kind: 'exact' } : null
      }
      return null
    },
  },
  everything: {
    about: 'A film of about nine minutes through mathematics as it was, is and will be: from the empty set, through the numbers, the continuum, the circle and the fractal, out past every finite number, to the Riemann zeros and back to nothing.',
    act: 'Press Begin and let it run. Space pauses; the arrow keys and the marks along the thread jump between chapters; drag the thread or turn the wheel to scrub; M turns the sound off.',
    topics: {
      _: {
        name: 'Nothing',
        see: 'Dust, and then the empty set: the collection with nothing in it, written ∅.',
        how: ['Set theory starts with no objects at all. The empty set is not nothing in the everyday sense: it is a definite thing, and every other construction in the film is built from it.'],
        eq: ['∅ = { }'],
        real: ['Almost all of modern mathematics can be written inside Zermelo–Fraenkel set theory, whose only starting object is ∅.'],
      },
      one: {
        name: 'One',
        see: 'Each number drawn as the set of all numbers before it, so circles nest inside circles. Each new number sounds the next harmonic of A, n × 55 Hz.',
        eq: ['0 = ∅', '1 = {∅}', '2 = {∅, {∅}}', 'n + 1 = n ∪ {n}'],
        how: ['This is von Neumann’s construction. The number n is a set with exactly n members, so counting and collecting become the same act.', 'The axiom of infinity says the process can be completed: there is a set containing every one of them, which the film meets again as ω.'],
      },
      primes: {
        name: 'Primes',
        see: 'The Sacks spiral: n is placed at radius √n and angle 2π√n, so the perfect squares line up along one ray. Primes glow; composites fade as the count grows to 250,000.',
        eq: ['r = √n, θ = 2π√n', 'π(x) ~ x / ln x'],
        how: ['Every whole number above 1 factors into primes in exactly one way, which is why they are called the atoms of arithmetic.', 'The bright curves are quadratic polynomials such as n² + n + 41 that happen to produce many primes. Why some are richer in primes than others is still largely conjecture.', 'The counts are exact: the engine sieves every number up to 250,000.'],
        real: ['Internet encryption rests on how hard it is to undo a product of two large primes.'],
      },
      continuum: {
        name: 'The continuum',
        see: 'The number line closing in on √2. Every fraction in view is marked, taller for smaller denominators; the labelled ones are the best approximations, 7/5, 17/12, 41/29 and on. Then the digits of π, and Cantor’s diagonal.',
        eq: ['p² = 2q² has no solution in whole numbers', 'pₙ₊₁/qₙ₊₁ = (pₙ + 2qₙ)/(pₙ + qₙ)'],
        how: ['However far you zoom, fractions are dense: there is one between any two points. Yet they are countable, and the irrationals are not, so a point chosen at random is irrational with probability 1.', 'Cantor’s diagonal: given any list of decimals, change the n-th digit of the n-th row. The result differs from every row, so the list was incomplete.', 'The digits of π are exact, from Ramanujan’s series in the engine.'],
      },
      circle: {
        name: 'The circle',
        see: 'The number line bends until it closes into the unit circle, with each point s landing at angle s. The complex plane opens around it, multiplication by i turns a quarter, and walking a distance π around the circle reaches −1.',
        eq: ['e^{iθ} = cos θ + i sin θ', 'e^{iπ} + 1 = 0'],
        how: ['Multiplying by e^{iθ} rotates by θ. Since i is a quarter turn, i² is a half turn: −1.', 'Euler’s identity links e from growth, i from algebra, π from geometry, and 1 and 0 from counting.'],
        real: ['Alternating current, quantum states and every Fourier transform are written with e^{iθ}.'],
      },
      detail: {
        name: 'Detail',
        see: 'The Mandelbrot set: the points c for which repeating z ↦ z² + c from z = 0 never escapes. The camera dives a hundred billion times into the valley between the main cardioid and its largest bulb.',
        eq: ['z₀ = 0, zₙ₊₁ = zₙ² + c', 'c is in the set when |zₙ| stays ≤ 2 for ever'],
        how: ['Past a magnification of about 10⁶ ordinary floating point runs out of digits. The sky computes one reference orbit at full precision and, for each pixel, only the small difference from it, which keeps the picture sharp much deeper.', 'The picture is sampled: each pixel is tested for a finite number of steps, so points that escape very slowly are shown as inside.'],
        real: ['Shishikura proved the boundary has Hausdorff dimension 2: it is as wiggly as a curve can be.'],
      },
      scale: {
        name: 'Scale',
        see: 'Ever larger numbers flying past: powers of ten, a googolplex, towers of exponents, Graham’s number, TREE(3), then the infinite ordinals ω, ω + 1, …, ε₀ and the cardinals ℵ₀ and 2^ℵ₀. The tone underneath rises for ever without getting higher.',
        eq: ['a↑↑b = a^a^…^a, b times', '3↑↑↑3 = 3↑↑(3↑↑3)', 'ε₀ = ω^ω^ω^…', '2^ℵ₀ > ℵ₀'],
        how: ['Knuth’s arrows each iterate the one before: multiplication repeats addition, powers repeat multiplication, towers repeat powers.', 'Ordinals continue counting past every finite number; cardinals measure size. Cantor’s theorem says every set has strictly more subsets than members, so there is no largest infinity.', 'The sound is a Shepard–Risset glissando: octaves that fade in at the bottom and out at the top, so it seems to climb for ever.'],
      },
      unknown: {
        name: 'The unknown',
        see: 'The first 200 zeros of the Riemann zeta function rising on the critical line, each of the first twelve ringing at a pitch set by its height. Then the prime-power staircase ψ(x), and the explicit formula rebuilding it from more and more zeros.',
        eq: ['ζ(s) = Σ 1/nˢ', 'ψ(x) = Σ_{pᵏ ≤ x} ln p', 'ψ(x) = x − Σ_ρ x^ρ/ρ − ln 2π − ½ ln(1 − x⁻²)'],
        how: ['The engine finds each zero ½ + iγ by watching Hardy’s Z function change sign and bisecting. The zeros are located numerically, not proved.', 'Each pair of zeros adds one wave to the formula. With none, ψ is a smooth line; with 200 the steps at each prime power appear.', 'The Riemann hypothesis says every nontrivial zero has real part ½. It is unproved, with a million-dollar prize.'],
        real: ['Gödel’s incompleteness theorems show that any consistent system strong enough for arithmetic has true statements it cannot prove.'],
      },
      return: {
        name: 'Everything',
        see: 'Everything gathering back into the empty set.',
      },
    },
  },
}
