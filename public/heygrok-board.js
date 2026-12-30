/* Curious Conversations · the quiz board (key "quiz"): two rounds and a final, one column per conversation.
   Solo rules: pick a tile, answer in the form of a question, right adds the points and wrong takes them away; passing or
   running out of time costs nothing. Hidden wager tiles (one in round 1, two in round 2) must be answered. The final is one
   wagered clue, for anyone above zero. The game is kept in this browser (localStorage "hgboard"), so it can be picked up later.
   A conversation gets a column when BANK has clues for its key. Each clue: [text, "What is"|"Who is"…, right, wrong ×3, why],
   five per round, written easiest first. */
(function () {
  "use strict";
  const BANK = {
    "the-riemann-hypothesis": { name: "Primes", rounds: [[
      ["A whole number above 1 that only 1 and itself divide evenly.", "What is a", "prime number", "perfect number", "square number", "odd number", "7 is one. 9 isn't, because 3 goes into it."],
      ["These insects come out of the ground every 13 or 17 years, both prime numbers.", "What are", "cicadas", "locusts", "crickets", "mayflies", "Prime cycles rarely line up with each other, which may keep the broods apart."],
      ["In Eric's chord picture, the primes are the sound you hear and these are the single notes.", "What are", "the zeros", "the fractions", "the even numbers", "the exponents", "Know every zero and you can rebuild the exact count of primes."],
      ["Riemann guessed that every non-trivial zero has this real part.", "What is", "one half", "zero", "one", "one quarter", "That's the ½ line, right down the middle of the strip."],
      ["Bored in a talk in 1963, he wrote the whole numbers in a spiral and saw primes fall along diagonals.", "Who is", "Stanislaw Ulam", "Paul Erdős", "John von Neumann", "Freeman Dyson", "It's still called the Ulam spiral."],
    ], [
      ["He showed that the zeta function can be written as a product with one factor for every prime.", "Who is", "Leonhard Euler", "Carl Friedrich Gauss", "Pierre de Fermat", "Bernhard Riemann", "Euler got there more than a century before Riemann's 1859 paper."],
      ["Proved in 1896, it says how the primes thin out on average.", "What is", "the Prime Number Theorem", "Fermat's Last Theorem", "the Goldbach conjecture", "the Fundamental Theorem of Arithmetic", "The proof needed only that no zero sits on the edge of the strip."],
      ["This program says number theory and the math of waves describe the same things.", "What is", "the Langlands program", "the Hilbert program", "the Erlangen program", "the Manhattan Project", "Andrew Wiles proved one piece of it on the way to Fermat's Last Theorem."],
      ["Over tea in 1972, he told Freeman Dyson how the zeros seem to be spaced.", "Who is", "Hugh Montgomery", "Atle Selberg", "Andrew Odlyzko", "Enrico Bombieri", "Dyson knew the same formula from the energy levels of heavy atoms."],
      ["The first non-trivial zero sits on the ½ line at about this height.", "What is", "14.13", "6.28", "21.02", "25.01", "21.02 and 25.01 are the second and third zeros."],
    ]] },
    "quantum-physics-and-mechanics": { name: "Atoms", rounds: [[
      ["Count these and you know which element an atom is.", "What are", "protons", "neutrons", "electrons", "photons", "One proton is hydrogen, two is helium, and so on."],
      ["Light arrives in packets with this name.", "What are", "photons", "gluons", "quarks", "protons", "Einstein used the idea in 1905. The name came later."],
      ["Astronomers saw this element in sunlight in 1868, decades before it was found on Earth.", "What is", "helium", "hydrogen", "neon", "argon", "It's named after helios, the Greek word for the Sun."],
      ["Two up quarks and one down quark make this particle.", "What is a", "proton", "neutron", "pion", "positron", "A neutron is the reverse: one up and two down."],
      ["It lets the Sun's protons fuse even when most don't have the energy to touch.", "What is", "quantum tunneling", "superposition", "entanglement", "the photoelectric effect", "Their fuzzy position sometimes lands them past the barrier."],
    ], [
      ["This particle carries the strong force that holds quarks together.", "What is the", "gluon", "photon", "W boson", "Higgs boson", "It glues, so the name fits."],
      ["Einstein's Nobel Prize singled out his law of this effect, where light knocks electrons loose.", "What is", "the photoelectric effect", "the Doppler effect", "the Compton effect", "the Zeeman effect", "What counts is the energy of each photon, not how bright the light is."],
      ["In 1900 he said hot objects give off energy only in packets.", "Who is", "Max Planck", "Niels Bohr", "Ernest Rutherford", "Werner Heisenberg", "It's where quantum physics begins."],
      ["It keeps electrons from sharing one state, and it's a big reason a table feels solid.", "What is", "the Pauli exclusion principle", "the uncertainty principle", "the equivalence principle", "the correspondence principle", "Squeezing electrons together costs energy, so your hand stops."],
      ["In 1927, Davisson and Germer showed electrons act like waves by bouncing them off a crystal of this metal.", "What is", "nickel", "gold", "copper", "silver", "The electrons came off in a pattern only waves would make."],
    ]] },
    "entanglement-and-many-worlds": { name: "Many worlds", rounds: [[
      ["In 1935 he imagined a cat that is alive and dead at once.", "Who is", "Erwin Schrödinger", "Niels Bohr", "Wolfgang Pauli", "Richard Feynman", "He meant it to show how odd the theory sounds at everyday size."],
      ["Before it's measured, a particle can be in this blend of states.", "What is a", "superposition", "resonance", "vacuum", "plasma", "Measure it and you get just one of them."],
      ["Einstein mocked entanglement as this kind of “action at a distance.”", "What is", "“spooky”", "“ghostly”", "“silent”", "“impossible”", "Experiments have since sided with entanglement."],
      ["In this view nothing collapses. Every outcome happens, each in its own branch.", "What is", "many-worlds", "Copenhagen", "pilot wave", "QBism", "From inside one branch, you only ever see your own."],
      ["He published the many-worlds idea in 1957, then spent his career in defense work.", "Who is", "Hugh Everett", "John Bell", "David Bohm", "Max Born", "His son Mark leads the band Eels."],
    ], [
      ["The view that measuring makes the wave collapse is named for this city.", "What is", "Copenhagen", "Vienna", "Göttingen", "Zurich", "It's where Niels Bohr had his institute."],
      ["In this view, a hidden wave steers particles that always have a definite position.", "What is", "pilot wave theory", "objective collapse", "many-worlds", "QBism", "De Broglie started it and Bohm finished it."],
      ["In 2017 this Chinese satellite sent entangled photons to stations about 1,200 km apart.", "What is", "Micius", "Tiangong", "Chang'e", "BeiDou", "It's named after an ancient philosopher who studied light."],
      ["This view treats the wave function as one observer's beliefs, not a physical thing.", "What is", "QBism", "decoherence", "objective collapse", "superdeterminism", "The Q is for quantum. The B began as “Bayesian.”"],
      ["Entangled partners can win a certain matching game about 85% of the time. This is the best anyone can do without entanglement.", "What is", "75%", "50%", "67%", "80%", "Beating 75% is how a Bell test shows the link is real."],
    ]] },
    "ai-s-impact-on-the-job-market-and-economy": { name: "AI & work", rounds: [[
      ["In Eric's ladder picture, AI is taking this rung away.", "What is", "the bottom rung", "the top rung", "the middle rung", "every other rung", "It's the routine work that beginners learn on."],
      ["This chatbot's launch in November 2022 is where many studies of AI and work start counting.", "What is", "ChatGPT", "Siri", "Alexa", "Watson", "OpenAI released it on November 30, 2022."],
      ["This 1979 spreadsheet program did a day of recalculating in seconds.", "What is", "VisiCalc", "Excel", "Lotus 1-2-3", "QuickBooks", "Clerk jobs fell, but the number of accountants grew."],
      ["It's the name for AI designing better AI, again and again, faster each time.", "What is", "the intelligence explosion", "Moore's law", "the Turing test", "the uncanny valley", "Nobody has settled whether it will happen."],
      ["In 1965 he called the first ultraintelligent machine the last invention we need ever make.", "Who is", "I. J. Good", "Marvin Minsky", "John McCarthy", "Isaac Asimov", "He had broken codes with Alan Turing during the war."],
    ], [
      ["He proposed a test where a machine tries to pass as human in conversation.", "Who is", "Alan Turing", "John McCarthy", "Claude Shannon", "Charles Babbage", "He called it the imitation game."],
      ["These English workers smashed machines from 1811. Now their name means anyone wary of new technology.", "Who are", "the Luddites", "the Chartists", "the Levellers", "the Diggers", "Many were skilled textile workers worried about pay."],
      ["This college hosted the 1956 summer workshop on “artificial intelligence.”", "What is", "Dartmouth", "Stanford", "MIT", "Princeton", "John McCarthy chose the term for the proposal."],
      ["He watched surgeons train and found that robots left trainees with far less practice.", "Who is", "Matt Beane", "David Autor", "Erik Brynjolfsson", "Daron Acemoglu", "It's the missing rung, in an operating room."],
      ["In early industrial Britain, output climbed while wages barely moved. The gap is named for him.", "Who is", "Friedrich Engels", "Karl Marx", "David Ricardo", "Thomas Malthus", "Economists call it Engels' pause. Pay caught up later."],
    ]] },
    "hubble-vs-james-webb-space-telescope": { name: "Telescopes", rounds: [[
      ["Webb mostly sees this kind of light, which our eyes can't.", "What is", "infrared", "ultraviolet", "X-ray", "radio", "Light from the first galaxies has stretched into the infrared."],
      ["Webb's mirror has a thin coat of this metal.", "What is", "gold", "silver", "platinum", "copper", "Gold is very good at reflecting infrared light."],
      ["Webb's main mirror is made of this many hexagons.", "What is", "18", "12", "24", "36", "They folded up to fit inside the rocket."],
      ["Webb circles this spot, about 1.5 million km from Earth.", "What is", "L2", "L1", "L4", "the Moon's far side", "There, one shield can block the Sun, Earth and Moon together."],
      ["This rocket carried Webb to space.", "What is", "Ariane 5", "Falcon Heavy", "Atlas V", "Delta IV", "The launch was so accurate that it saved years of fuel."],
    ], [
      ["Launched in 1990, it sees mostly visible and ultraviolet light.", "What is", "Hubble", "Spitzer", "Chandra", "Kepler", "Its mirror is 2.4 meters across. Webb's is about 6.5."],
      ["Webb's five-layer sunshield is about the size of this.", "What is a", "tennis court", "ping-pong table", "football field", "baseball diamond", "It had to unfold in space with nobody there to fix it."],
      ["Webb keeps finding these compact crimson objects, which may be young black holes wrapped in gas.", "What are", "little red dots", "red dwarfs", "red giants", "quark stars", "Most seem to have vanished by later times."],
      ["Giant dishes in California, Spain and Australia make up this NASA system for talking to Webb.", "What is", "the Deep Space Network", "the Very Large Array", "the Event Horizon Telescope", "the Square Kilometre Array", "Three sites around the globe keep a dish facing the sky all day."],
      ["Under the coating, Webb's mirrors are made of this light, stiff metal.", "What is", "beryllium", "titanium", "aluminum", "magnesium", "It holds its shape at about minus 233 °C."],
    ]] },
    "investing-as-a-cloud-of-possible-futures": { name: "Investing", rounds: [[
      ["A loan to a company or government that pays you interest.", "What is a", "bond", "stock", "option", "dividend", "Its cloud is a narrow peak: you mostly get what's on the label."],
      ["Owning a small slice of a company.", "What is a", "stock", "bond", "certificate of deposit", "mortgage", "Its cloud is wider than a bond's: more downside, more upside."],
      ["Spreading money across many investments so no single one sinks you.", "What is", "diversification", "leverage", "rebalancing", "dollar-cost averaging", "Independent clouds cancel each other's wild edges."],
      ["Its cloud is a huge spike at a total loss, plus a thin wisp toward a jackpot.", "What is a", "lottery ticket", "savings bond", "index fund", "gift card", "Almost every ticket ends at zero."],
      ["The bell-shaped curve that a bond's year-to-year returns roughly follow.", "What is the", "normal distribution", "exponential distribution", "uniform distribution", "Poisson distribution", "It's the tight bell in Grok's first panel."],
    ], [
      ["In 1952 this economist showed that mixing investments can cut the swings without cutting the average.", "Who is", "Harry Markowitz", "Milton Friedman", "John Maynard Keynes", "Benjamin Graham", "It won him a share of the 1990 Nobel Prize."],
      ["Nassim Taleb's name for a rare, high-impact event that nobody's averages warned about.", "What is a", "black swan", "white elephant", "red herring", "dead cat bounce", "Europeans used the phrase for the impossible until black swans turned up in Australia in 1697."],
      ["This hedge fund, with two Nobel winners as partners, lost about $4.6 billion in a few months of 1998.", "What is", "Long-Term Capital Management", "Bear Stearns", "Enron", "Lehman Brothers", "Markets moved in ways its models treated as almost impossible."],
      ["How spread out a cloud of returns is; its square root is the standard deviation.", "What is the", "variance", "median", "skewness", "correlation", "A bond has a small one. A single biotech has a huge one."],
      ["Win 50% on heads, lose 40% on tails: the average flip gains this much, yet most players end up poorer.", "What is", "5%", "10%", "0%", "−5%", "One head and one tail leave you at 1.5 × 0.6 = 0.9 of where you started."],
    ]] },
    "special-relativity-light-simultaneity-and-spacetime": { name: "Relativity", rounds: [[
      ["Its speed, about 300,000 km per second, is the same for every observer.", "What is", "light", "sound", "a bullet train", "the Earth's orbit", "Holding that fixed is what makes time and space flex."],
      ["Einstein's thought experiment has lightning strike both ends of this.", "What is a", "train", "rocket", "bridge", "ship", "The platform sees the strikes together; the train sees the front one first."],
      ["Moving clocks tick slower. This is its name.", "What is", "time dilation", "length contraction", "the Doppler effect", "redshift", "At 99% of light speed, a year at home is about 51 days on the ship."],
      ["In 1905 Einstein was working in this kind of office in Bern.", "What is a", "patent office", "post office", "bank", "university library", "He published special relativity that year."],
      ["In E = mc², c stands for this.", "What is", "the speed of light", "the speed of sound", "the charge of an electron", "the pull of gravity", "Squared, it turns a little mass into a lot of energy."],
    ], [
      ["The Greek letter for the Lorentz factor, which equals 1 when you're standing still.", "What is", "gamma", "lambda", "delta", "sigma", "γ = 1 / √(1 − v²/c²)."],
      ["Made by cosmic rays about 15 km up, these particles reach the ground only because their clocks run slow.", "What are", "muons", "neutrinos", "photons", "protons", "A muon lives about 2.2 microseconds."],
      ["Without relativity corrections, this system's positions would drift about 10 km a day.", "What is", "GPS", "radar", "sonar", "LORAN", "The satellite clocks are set to cancel a net 38 microseconds a day."],
      ["In 1971 Joseph Hafele and Richard Keating flew these around the world on passenger jets.", "What are", "atomic clocks", "gyroscopes", "pendulum clocks", "telescopes", "Flying east and flying west, they came back out of step with the clocks left behind."],
      ["Observers moving past each other can disagree about this, but never about the speed of light.", "What is", "which events happen at the same time", "the order of cause and effect", "the laws of physics", "whether light is moving", "That's the relativity of simultaneity. Cause still always comes before effect."],
    ]] },
    "elliptic-curve-cryptography": { name: "Curves", rounds: [[
      ["You do this around the curve a secret number of times.", "What is", "hop", "flip a coin", "draw a circle", "spin", "Everyone sees where you started and landed, but not how many hops it took."],
      ["In Q = k × P, this letter is the private key.", "What is", "k", "P", "Q", "y", "P and Q are public. k is the number of hops."],
      ["In y² = x³ + ax + b, these two letters set the curve's shape.", "What are", "a and b", "x and y", "P and Q", "p and q", "Pick different ones and the curve bends differently."],
      ["The size of elliptic curve key that's about as strong as a 3,072-bit RSA key.", "What is", "256 bits", "64 bits", "1,024 bits", "2,048 bits", "Small keys are handy on phones and smart cards."],
      ["Finding k when you know only P and Q is called this problem.", "What is the", "discrete logarithm problem", "traveling salesman problem", "three-body problem", "halting problem", "It's easy forward and very hard backward."],
    ], [
      ["The digital money guarded by the curve y² = x³ + 7.", "What is", "Bitcoin", "PayPal", "Venmo", "Apple Pay", "Its curve is called secp256k1."],
      ["Sony reused a number that should have been random, and this console's signing key leaked.", "What is a", "PlayStation 3", "Xbox 360", "Nintendo Wii", "PlayStation 2", "A group called fail0verflow showed it in December 2010."],
      ["To add two points, draw a line, find where it meets the curve again, then do this.", "What is", "flip that point over the middle line", "move halfway back", "double its height", "start again at P", "That flip lands you on the sum."],
      ["Neal Koblitz and Victor Miller each proposed curves for secret codes in this year.", "What is", "1985", "1949", "1977", "2009", "Neither knew about the other's idea."],
      ["Elliptic curves aren't this shape, whatever the name suggests.", "What is an", "ellipse", "egg timer", "arch", "S", "The name comes from old sums for measuring around one."],
    ]] },
    "the-one-time-pad": { name: "One-Time Pad", rounds: [[
      ["How many times you may use each key.", "What is", "once", "twice", "ten times", "as often as you like", "It's in the name."],
      ["Digit by digit, wrapping past 9, 7 + 5 makes this.", "What is", "2", "12", "1", "3", "Twelve wraps around and leaves 2."],
      ["The key has to be at least as long as this.", "What is the", "message", "alphabet", "sender's name", "password", "That's a lot of key to deliver, and it's the pad's real drawback."],
      ["He published the proof in 1949 that the pad can't be broken.", "Who is", "Claude Shannon", "Alan Turing", "Peter Shor", "Albert Einstein", "He's also known as the father of information theory."],
      ["The US project that read Soviet messages because some key pages were used twice.", "What is", "Venona", "Enigma", "Manhattan", "Apollo", "The code was sound. Reusing the pages gave it away."],
    ], [
      ["A spy who tries every key ends up holding this.", "What is", "every possible message", "the real message", "an empty page", "the sender's address", "And nothing says which one is real."],
      ["The one thing a scrambled message does give away.", "What is", "its length", "its language", "its author", "its first letter", "Senders can pad messages out with filler to hide even that."],
      ["The 1963 link between these two capitals was protected with one-time tapes.", "What are", "Washington and Moscow", "London and Paris", "Berlin and Rome", "Tokyo and Beijing", "The famous hotline was a teleprinter, not a red telephone."],
      ["Frank Miller described the idea in 1882. This was his day job in Sacramento.", "What is", "banker", "general", "mathematician", "printer", "It went unnoticed until 2011."],
      ["This kind of computer still can't break a one-time pad.", "What is a", "quantum computer", "typewriter", "calculator", "pocket watch", "There's nothing to work out, so extra power doesn't help."],
    ]] },
    "captcha-ai-and-the-turing-test-plus-rsa-and-shor-s-algorithm": { name: "CAPTCHA & RSA", rounds: [[
      ["The \"H\" in CAPTCHA stands for this.", "What are", "Humans", "Hackers", "Handwriting", "Hidden words", "\"…to tell Computers and Humans Apart.\""],
      ["In a CAPTCHA, this is the judge.", "What is a", "machine", "human", "lawyer", "teacher", "That's why it's called a reversed Turing test."],
      ["RSA is like handing out these, open, for anyone to snap shut.", "What are", "padlocks", "envelopes", "umbrellas", "suitcases", "Only the private key opens one."],
      ["61 times 53 gives this number.", "What is", "3,233", "3,113", "3,323", "2,333", "Going back from 3,233 to the two primes takes longer."],
      ["He found the quantum shortcut for factoring in 1994.", "Who is", "Peter Shor", "Luis von Ahn", "Claude Shannon", "Max Planck", "Eric first heard the name as \"shooters.\""],
    ], [
      ["This payment company was one of the first to use CAPTCHA at large scale.", "What is", "PayPal", "Visa", "Western Union", "Square", "Its version was the Gausebeck–Levchin test."],
      ["The year Alan Turing described the imitation game.", "What is", "1950", "1936", "1969", "1984", "A human judge chats and tries to spot the machine."],
      ["Early reCAPTCHA puzzles helped people digitize these.", "What are", "old books", "phone calls", "paintings", "maps of the ocean", "One of the two words came from a scan the computer couldn't read."],
      ["Shor's algorithm finds this feature of a pattern.", "What is", "how often it repeats", "its color", "its largest number", "its first digit", "From the repeat, simple arithmetic gives the factors."],
      ["The famous 1994 RSA message read \"The Magic Words are Squeamish\" this.", "What is", "Ossifrage", "Platypus", "Marmoset", "Albatross", "About 600 volunteers helped crack the 129-digit number."],
    ]] },
  };
  const FINALS = [
    { cat: "Million-dollar problems", c: ["The first Millennium Prize Problem to be solved. The man who solved it turned the money down.", "What is", "the Poincaré conjecture", "the Hodge conjecture", "the Birch and Swinnerton-Dyer conjecture", "P versus NP", "Grigori Perelman solved it, then refused the prize in 2010."] },
    { cat: "Nobel Prizes", c: ["The 2022 physics prize went to experiments on this, which had bothered Einstein.", "What is", "quantum entanglement", "the Higgs boson", "gravitational waves", "dark energy", "Aspect, Clauser and Zeilinger shared it."] },
    { cat: "Words in physics", c: ["Physics took the spelling of “quark” from this James Joyce book.", "What is", "Finnegans Wake", "Ulysses", "Dubliners", "A Portrait of the Artist as a Young Man", "Murray Gell-Mann liked its line about three quarks."] },
  ];
  const HUES = ["#9b6bff", "#3cc8ff", "#ff6b6b", "#f6c343", "#3ee08f", "#ff7ac8"], KEY = "hgboard", SECS = 30, COLS = 6;
  const pts = (r, i) => (i + 1) * 200 * (r + 1), num = (n) => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-US");
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
    return el;
  }
  const button = (text, onclick, cls) => h("button", { class: cls || "btn", type: "button", text, onclick });
  const colsFor = (entries) => entries.map((e) => e.key).filter((k) => BANK[k]);

  // el: where to draw. entries: the conversations on this page. home(): back to the main page. Returns stop().
  function mount(el, entries, home) {
    // At most six columns fit a phone, so with more conversations each new game deals six of them at random.
    const all = colsFor(entries), pick = () => all.length <= COLS ? all : shuffle(all).slice(0, COLS).sort((a, b) => all.indexOf(a) - all.indexOf(b));
    let cols = all, tick = 0;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
    let mem = read(), G = mem.game && mem.game.v === 1 && Array.isArray(mem.game.cols) && mem.game.cols.length === Math.min(COLS, all.length) && mem.game.cols.every((k) => all.includes(k)) ? mem.game : null;
    if (G) cols = G.cols;
    const save = () => { mem = { ...mem, game: G }; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* private mode: lasts until the page closes */ } };
    const clue = () => G.open.final != null ? FINALS[G.open.final].c : BANK[G.open.k].rounds[G.round][G.open.i];
    function deal() {
      // Wager tiles hide below the easiest row, in different columns.
      cols = pick();
      const spots = (r, n) => shuffle(cols).slice(0, n).map((k) => `${r}|${k}|${1 + Math.floor(Math.random() * 4)}`);
      G = { v: 1, cols, round: 0, score: 0, done: {}, right: 0, wrong: 0, wild: [...spots(0, 1), ...spots(1, 2)], open: null, phase: "board" }; save(); draw();
    }
    const id = (k, i) => `${G.round}|${k}|${i}`, left = () => cols.length * 5 - Object.keys(G.done).filter((x) => x[0] === String(G.round)).length;
    function openClue(k, i) {
      const c = BANK[k].rounds[G.round][i], wild = G.wild.includes(id(k, i));
      G.open = { k, i, wild, stake: wild ? null : pts(G.round, i), opts: shuffle(c.slice(2, 6)), got: null }; save(); draw();
    }
    function answer(text) { // null: passed or out of time
      const o = G.open, right = text === clue()[2], must = o.wild || o.final != null; clearInterval(tick);
      o.got = text == null ? (must ? "late" : "pass") : text; o.ok = right; o.change = right ? o.stake : text == null && !must ? 0 : -o.stake;
      G.score += o.change; if (right) G.right++; else if (o.change || must) G.wrong++;
      if (o.final == null) G.done[id(o.k, o.i)] = right ? 1 : o.change ? -1 : 0;
      save(); draw();
    }
    function next() {
      if (G.open.final != null) { G.open = null; G.phase = "over"; }
      else { G.open = null; if (!left()) return endRound(); }
      save(); draw();
    }
    function endRound() {
      G.open = null;
      if (G.round === 0) G.phase = "between"; else if (G.score > 0) { G.phase = "final"; G.fin = Math.floor(Math.random() * FINALS.length); } else G.phase = "over";
      save(); draw();
    }

    const head = (label) => h("div", { class: "bd-head" }, h("span", { text: label }), h("b", { class: G.score < 0 ? "neg" : null, "aria-label": `Score ${G.score}`, text: num(G.score) }));
    const card = (...kids) => h("div", { class: "bd-card" }, ...kids);
    function wager(max, min, title, sub) {
      const out = h("output", { for: "bd-w", text: num(Math.min(max, Math.max(min, Math.round(max / 2 / 100) * 100))) });
      const r = h("input", { type: "range", id: "bd-w", min, max, step: 1, value: out.textContent.replace(/\D/g, ""), oninput: () => { out.textContent = num(Number(r.value)); } });
      const set = (v) => { r.value = v; out.textContent = num(Number(r.value)); };
      return card(h("p", { class: "bd-kick", text: title }), h("h2", { text: sub }), h("label", { for: "bd-w", text: "How much will you risk?" }), h("p", { class: "bd-stake" }, out), r,
        h("div", { class: "bd-quick" }, button(num(min), () => set(min), "hg-btn"), button("Half", () => set(Math.max(min, Math.round(max / 2))), "hg-btn"), button("All in", () => set(max), "hg-btn")),
        h("div", { class: "co-acts" }, h("span"), button("Show me the clue", () => { G.open.stake = Number(r.value); save(); draw(); })));
    }
    function board() {
      const grid = h("div", { class: "bd-grid", style: `--n:${cols.length}` });
      cols.forEach((k, x) => grid.append(h("div", { class: "bd-cat", style: `--hue:${HUES[x % HUES.length]};grid-area:1/${x + 1}` }, h("span", { text: BANK[k].name }))));
      cols.forEach((k, x) => { for (let i = 0; i < 5; i++) {
        const d = G.done[id(k, i)], at = `--hue:${HUES[x % HUES.length]};grid-area:${i + 2}/${x + 1}`;
        grid.append(d === undefined ? h("button", { type: "button", class: "bd-tile", style: at, "aria-label": `${BANK[k].name} for ${pts(G.round, i)}`, text: num(pts(G.round, i)), onclick: () => openClue(k, i) })
          : h("div", { class: "bd-tile gone " + (d > 0 ? "r" : d < 0 ? "w" : ""), style: at, role: "img", "aria-label": d > 0 ? "Right" : d < 0 ? "Wrong" : "Passed", text: d > 0 ? "✓" : d < 0 ? "✕" : "–" }));
      } });
      return [head(`Round ${G.round + 1} of 2`), grid, h("div", { class: "bd-foot" }, button(G.round ? "Skip to the final" : "Skip to round 2", endRound, "textlink"), button("Start over", () => { if (Object.keys(G.done).length > 2) { G.phase = "sure"; draw(); } else deal(); }, "textlink"))];
    }
    function ask() {
      const o = G.open, c = clue(), fin = o.final != null;
      const label = fin ? FINALS[o.final].cat : `${BANK[o.k].name} for ${num(o.wild && o.stake != null ? o.stake : pts(G.round, o.i))}`;
      const head1 = head(fin ? "Final" : `Round ${G.round + 1} of 2`);
      if (o.stake == null) {
        const max = fin ? G.score : Math.max(G.score, pts(G.round, 4));
        return [head1, wager(max, fin ? 0 : 5, fin ? "The final" : "Wager tile", fin ? `The category is ${label}.` : `${BANK[o.k].name}. You have to answer this one.`)];
      }
      const box = card(h("p", { class: "bd-kick", text: label }), h("h2", { class: "bd-clue", text: c[0] })), said = (t) => `${c[1]} ${t}?`;
      const timed = !mem.untimed && o.got == null, bar = h("i"); if (timed) box.prepend(h("div", { class: "bd-time", role: "timer", "aria-label": `${SECS} seconds to answer` }, bar));
      box.append(h("div", { class: "opts" }, o.opts.map((t) => h("button", { type: "button", text: said(t), disabled: o.got != null, class: o.got == null ? null : t === c[2] ? "right" : t === o.got ? "wrong" : null, onclick: () => answer(t) }))));
      if (o.got == null) {
        box.append(h("div", { class: "bd-foot" }, o.wild || fin ? h("span", { text: `${num(o.stake)} at stake` }) : button("Pass, no points lost", () => answer(null), "textlink"),
          button(mem.untimed ? "Turn the timer on" : "Turn the timer off", () => { mem.untimed = !mem.untimed; save(); draw(); }, "textlink")));
        if (timed) { const end = Date.now() + SECS * 1000; tick = setInterval(() => { const l = end - Date.now(); bar.style.width = Math.max(0, l / SECS / 10) + "%"; bar.classList.toggle("low", l < 8000); if (l <= 0) answer(null); }, 100); }
      } else {
        const lead = o.ok ? `Right, +${num(o.change)}. ` : o.got === "pass" ? "No points lost. " : o.got === "late" ? `Out of time, ${num(o.change)}. ` : `Not this time, ${num(o.change)}. `;
        const go = button(fin ? "See how you did" : left() ? "Back to the board" : "Finish the round", next);
        box.append(h("p", { class: "because", role: "status" }, h("b", { class: o.ok ? null : "no", text: lead }), c[6]), h("div", { class: "co-acts" }, h("span"), go));
        requestAnimationFrame(() => go.focus({ preventScroll: true }));
      }
      return [head1, box];
    }
    function views() {
      if (!G) return [h("h1", { class: "one", text: "The quiz board" }), card(
        h("ul", { class: "bd-rules" }, ["Pick a tile. The bigger the number, the harder the clue.", "Every answer is a question: What is…? Who is…?", "Right adds the points. Wrong takes them away. Passing is free.", "Wager tiles are hidden on the board. Find one and you decide how much to risk.", "Two rounds, with double points in the second, then one final clue."].map((t) => h("li", { text: t }))),
        mem.best ? h("p", { class: "bd-best", text: `Your best score is ${num(mem.best)}.` }) : null, h("div", { class: "co-acts" }, h("span"), button("Start", deal)))];
      if (G.phase === "sure") return [head("Start over?"), card(h("h2", { text: `You'd lose this game and your ${num(G.score)} points.` }), h("div", { class: "co-acts" }, button("Keep playing", () => { G.phase = "board"; draw(); }, "textlink"), button("Start over", deal)))];
      if (G.open) return ask();
      if (G.phase === "between") return [head("End of round 1"), card(h("h2", { text: G.score > 0 ? "On to round 2. Everything is worth double." : "Round 2 is worth double. Plenty of time to climb back." }), h("div", { class: "co-acts" }, h("span"), button("Start round 2", () => { G.round = 1; G.phase = "board"; save(); draw(); })))];
      if (G.phase === "final") return [head("Final"), card(h("p", { class: "bd-kick", text: "One clue left" }), h("h2", { text: `The category is ${FINALS[G.fin].cat}.` }), h("p", { text: "Decide how much to risk before you see the clue." }), h("div", { class: "co-acts" }, h("span"), button("Place my wager", () => { G.open = { final: G.fin, stake: null, opts: shuffle(FINALS[G.fin].c.slice(2, 6)), got: null }; save(); draw(); })))];
      if (G.phase === "over") {
        const top = G.score > (mem.best || 0); if (top) { mem.best = G.score; save(); }
        return [h("h1", { class: "one", text: "Final score" }), card(h("p", { class: "bd-total" + (G.score < 0 ? " neg" : ""), text: num(G.score) }), h("p", { text: `${G.right} right, ${G.wrong} wrong.` + (G.score <= 0 ? " You need more than zero to play the final." : "") }),
          h("p", { class: "bd-best", text: top ? "That's a new best." : mem.best ? `Your best is ${num(mem.best)}.` : "" }), h("div", { class: "co-acts" }, button("Back to the conversations", () => { G = null; save(); home(); }, "textlink"), button("Play again", deal)))];
      }
      return board();
    }
    function draw() { clearInterval(tick); el.replaceChildren(h("div", { class: "bd" }, views())); window.scrollTo(0, 0); }
    draw();
    return () => clearInterval(tick);
  }
  window.HeyGrokBoard = { mount, has: (entries) => colsFor(entries).length > 1, BANK, FINALS };
})();
