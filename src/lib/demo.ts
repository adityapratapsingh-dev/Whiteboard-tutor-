import { normalizeLesson, type Lesson } from "./lesson";

/**
 * Offline preview lessons. They exercise the full board + 3D DSL, so the app is
 * genuinely usable (and testable) before a Groq key is added.
 */

const quadratic = {
  title: "The quadratic formula, demystified",
  greeting:
    "Every parabola is hiding a story about where it crosses zero. Let me show you the one formula that finds those crossings every single time.",
  mode: "new",
  takeaway: "When a quadratic won't factor neatly, the formula still finds the roots.",
  steps: [
    {
      say: "Start with a simple parabola, y equals x squared minus four. See how it dips below the axis and comes back up? Those two crossings are the roots we're hunting.",
      caption: "A parabola can cross zero twice",
      board: [
        { op: "text", x: 90, y: 120, text: "A parabola has a secret", size: 42, color: "amber", weight: "700" },
        { op: "text", x: 90, y: 200, text: "The roots are where it crosses zero.", size: 27, color: "chalk" },
        {
          op: "plot",
          expr: "x^2 - 4",
          box: [900, 230, 540, 340],
          xr: [-4, 4],
          yr: [-6, 14],
          color: "sky",
          label: "y = x^2 - 4",
          grid: true,
        },
        { op: "point", x: 1035, y: 468, label: "x = -2", color: "amber" },
        { op: "point", x: 1305, y: 468, label: "x = 2", color: "amber" },
      ],
    },
    {
      keep: true,
      say: "But most parabolas don't land on nice whole numbers. So mathematicians found a machine that works for every quadratic: the quadratic formula.",
      caption: "One formula, every quadratic",
      board: [
        { op: "text", x: 90, y: 300, text: "The machine", size: 34, color: "mint" },
        {
          op: "rect",
          x: 80,
          y: 340,
          w: 760,
          h: 120,
          color: "amber",
          width: 3,
          fill: "rgba(245,194,107,0.07)",
          radius: 18,
        },
        {
          op: "latex",
          x: 120,
          y: 370,
          tex: "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
          size: 46,
          color: "sky",
        },
        { op: "text", x: 90, y: 520, text: "It solves  ax^2 + bx + c = 0", size: 28, color: "chalk" },
        { op: "text", x: 90, y: 570, text: "even when the answers are messy.", size: 24, color: "dim" },
      ],
    },
    {
      say: "The part under the square root does the deciding. It's called the discriminant, and its sign tells you how many real roots you get before you even finish the calculation.",
      caption: "The discriminant is the decision maker",
      board: [
        { op: "text", x: 90, y: 120, text: "Meet the discriminant", size: 38, color: "amber", weight: "700" },
        { op: "latex", x: 110, y: 200, tex: "\\Delta = b^2 - 4ac", size: 40, color: "sky" },
        { op: "line", from: [90, 280], to: [720, 280], color: "dim", width: 2, dash: true },
        { op: "circle", x: 130, y: 350, r: 16, color: "mint", fill: "rgba(140,227,195,0.35)" },
        { op: "text", x: 170, y: 360, text: "Delta is positive: two real roots", size: 28, color: "mint" },
        { op: "circle", x: 130, y: 440, r: 16, color: "amber", fill: "rgba(245,194,107,0.35)" },
        { op: "text", x: 170, y: 450, text: "Delta is zero: one repeated root", size: 28, color: "amber" },
        { op: "circle", x: 130, y: 530, r: 16, color: "coral", fill: "rgba(255,138,122,0.35)" },
        { op: "text", x: 170, y: 540, text: "Delta is negative: no real roots", size: 28, color: "coral" },
      ],
    },
    {
      say: "Let's actually run it. Take x squared minus five x plus six equals zero. Here a is one, b is minus five, c is six. Plug those in, simplify, and you get x equals three or x equals two.",
      caption: "Worked example: x² - 5x + 6 = 0",
      board: [
        { op: "text", x: 90, y: 120, text: "Let's run it", size: 38, color: "amber", weight: "700" },
        { op: "latex", x: 110, y: 210, tex: "x = \\frac{5 \\pm \\sqrt{25 - 24}}{2}", size: 40, color: "sky" },
        { op: "latex", x: 110, y: 330, tex: "x = \\frac{5 \\pm 1}{2}", size: 40, color: "sky" },
        { op: "highlight", x: 90, y: 450, w: 430, h: 90, color: "mint", opacity: 0.14, radius: 14 },
        { op: "text", x: 110, y: 505, text: "x = 3   or   x = 2", size: 36, color: "mint", weight: "700" },
        { op: "text", x: 110, y: 610, text: "Two roots. Exactly what the discriminant promised.", size: 24, color: "chalk" },
        { op: "stamp", x: 1360, y: 700, icon: "bulb", label: "nice", color: "amber", size: 46 },
      ],
    },
    {
      say: "So here's the habit. Identify a, b, and c. Check the discriminant for a quick reality check. Then let the formula do the heavy lifting. Want to try one together?",
      caption: "The habit: identify, check, plug in",
      board: [
        { op: "highlight", x: 80, y: 120, w: 760, h: 110, color: "amber", opacity: 0.1, radius: 16 },
        { op: "text", x: 100, y: 190, text: "Identify a, b, c. Then trust the machine.", size: 32, color: "chalk" },
        { op: "text", x: 100, y: 300, text: "Your turn:", size: 26, color: "mint" },
        { op: "latex", x: 110, y: 350, tex: "2x^2 + 3x - 5 = 0", size: 38, color: "sky" },
        { op: "text", x: 100, y: 460, text: "What is the discriminant?", size: 28, color: "dim" },
      ],
    },
  ],
};

const solar = {
  title: "The solar system, to scale-ish",
  greeting:
    "Space is mostly nothing, which is exactly why it's so fun to draw. Let me show you our neighborhood and why the planets don't just fall into the Sun.",
  mode: "new",
  takeaway: "An orbit is a fall that keeps missing.",
  steps: [
    {
      say: "Here's the whole family: one star, eight planets, and a whole lot of empty space. Notice how much closer the rocky planets are to the Sun than the giants.",
      caption: "One star, eight planets, lots of space",
      board: [
        { op: "text", x: 80, y: 110, text: "Our neighborhood", size: 44, color: "amber", weight: "700" },
        { op: "text", x: 80, y: 180, text: "Not to scale. Space is mostly nothing.", size: 24, color: "dim" },
        { op: "stamp", x: 1400, y: 760, icon: "spark", label: "zoom out", color: "violet" },
      ],
      scene: {
        preset: "solar",
        title: "The solar system",
        caption: "Mercury to Neptune, with the Sun at the center.",
        autoRotate: true,
        axes: false,
        grid: false,
      },
    },
    {
      say: "The inner four are small, rocky, and close. Mercury, Venus, Earth, and Mars. If the Sun were a basketball, Earth would be a peppercorn about twenty-six meters away.",
      caption: "The rocky inner planets",
      board: [
        { op: "text", x: 80, y: 110, text: "The inner four", size: 38, color: "sky", weight: "700" },
        {
          op: "table",
          x: 100,
          y: 190,
          cols: ["Planet", "Distance (AU)"],
          rows: [
            ["Mercury", "0.39"],
            ["Venus", "0.72"],
            ["Earth", "1.00"],
            ["Mars", "1.52"],
          ],
          color: "chalk",
          fontSize: 26,
          rowHeight: 52,
        },
        { op: "text", x: 100, y: 540, text: "1 AU = Earth-Sun distance", size: 22, color: "dim" },
      ],
    },
    {
      say: "Then the giants. Jupiter and Saturn are enormous, and Uranus and Neptune are so far out that sunlight takes hours to reach them. Their orbits are measured in billions of kilometers.",
      caption: "The giant outer planets",
      board: [
        { op: "text", x: 80, y: 110, text: "Then the giants", size: 38, color: "violet", weight: "700" },
        {
          op: "table",
          x: 100,
          y: 190,
          cols: ["Planet", "Distance (AU)"],
          rows: [
            ["Jupiter", "5.2"],
            ["Saturn", "9.5"],
            ["Uranus", "19.2"],
            ["Neptune", "30.1"],
          ],
          color: "chalk",
          fontSize: 26,
          rowHeight: 52,
        },
        { op: "text", x: 100, y: 540, text: "Light takes 4 hours to reach Neptune.", size: 24, color: "sky" },
      ],
    },
    {
      say: "Now the real question. Gravity pulls planets toward the Sun, so why don't they fall in? Because they're also moving sideways, fast. They fall toward the Sun and keep missing.",
      caption: "An orbit is falling and missing",
      board: [
        { op: "text", x: 80, y: 110, text: "Why don't they fall in?", size: 38, color: "amber", weight: "700" },
        { op: "circle", x: 260, y: 480, r: 48, color: "amber", fill: "rgba(245,194,107,0.25)", label: "Sun" },
        { op: "ellipse", x: 500, y: 480, rx: 250, ry: 170, color: "dim", width: 2, dash: true },
        { op: "circle", x: 750, y: 480, r: 14, color: "sky", fill: "rgba(138,180,255,0.4)", label: "planet" },
        { op: "arrow", from: [750, 480], to: [620, 480], color: "coral", width: 4, label: "gravity" },
        { op: "arrow", from: [750, 480], to: [750, 390], color: "mint", width: 4, label: "motion" },
        { op: "text", x: 880, y: 420, text: "Fall inward + move sideways", size: 27, color: "chalk" },
        { op: "text", x: 880, y: 465, text: "= keep missing the Sun", size: 27, color: "mint" },
        { op: "text", x: 880, y: 540, text: "That's an orbit.", size: 30, color: "amber", weight: "700" },
      ],
    },
    {
      say: "So the solar system isn't a calm mobile. It's a bunch of objects in a permanent, very fast fall. And that's a pretty beautiful thing to picture.",
      caption: "A permanent, very fast fall",
      board: [
        { op: "text", x: 80, y: 140, text: "Orbit = falling, but missing.", size: 40, color: "mint", weight: "700" },
        { op: "text", x: 80, y: 230, text: "Want to see what happens when the sideways speed drops?", size: 26, color: "chalk" },
        { op: "stamp", x: 1380, y: 720, icon: "star", label: "mind blown", color: "amber", size: 48 },
      ],
    },
  ],
};

const atom = {
  title: "Inside an atom",
  greeting:
    "Almost everything you touch is mostly empty space. Let me show you what's actually inside an atom, and why it feels solid anyway.",
  mode: "new",
  takeaway: "Atoms are a tiny dense nucleus wrapped in a vast, fuzzy electron cloud.",
  steps: [
    {
      say: "At the center is the nucleus: protons and neutrons packed together. Around it, electrons don't orbit like little planets. They exist as a fuzzy cloud of probability.",
      caption: "A dense nucleus, a fuzzy electron cloud",
      board: [
        { op: "text", x: 80, y: 110, text: "Inside an atom", size: 44, color: "amber", weight: "700" },
        { op: "text", x: 80, y: 185, text: "The nucleus is the dense middle.", size: 26, color: "chalk" },
        { op: "text", x: 80, y: 235, text: "Electrons are a cloud, not tiny planets.", size: 26, color: "sky" },
        { op: "stamp", x: 1390, y: 750, icon: "spark", label: "zoom in", color: "violet" },
      ],
      scene: {
        preset: "atom",
        title: "A carbon atom",
        caption: "Six protons, six neutrons, and an electron cloud.",
        autoRotate: true,
        axes: false,
        grid: false,
      },
    },
    {
      say: "Protons are positive. Electrons are negative. Opposite charges attract, and that attraction is what holds the whole thing together. Neutrons add mass without adding charge.",
      caption: "Charges make the atom stick together",
      board: [
        { op: "text", x: 80, y: 110, text: "The cast", size: 38, color: "amber", weight: "700" },
        { op: "circle", x: 170, y: 260, r: 38, color: "coral", fill: "rgba(255,138,122,0.2)", label: "proton +" },
        { op: "circle", x: 380, y: 260, r: 38, color: "chalk", fill: "rgba(244,239,227,0.12)", label: "neutron 0" },
        { op: "circle", x: 620, y: 260, r: 26, color: "sky", fill: "rgba(138,180,255,0.2)", label: "electron -" },
        { op: "arrow", from: [210, 330], to: [590, 330], color: "mint", width: 4, label: "electrostatic attraction" },
        { op: "text", x: 100, y: 450, text: "Opposites attract. That's the glue.", size: 28, color: "mint" },
      ],
    },
    {
      say: "Here's the scale that breaks your brain. If the nucleus were a marble, the atom would be about the size of a football stadium. The electrons would be somewhere out in the stands.",
      caption: "A marble in a stadium",
      board: [
        { op: "text", x: 80, y: 110, text: "The scale is absurd", size: 38, color: "coral", weight: "700" },
        { op: "circle", x: 240, y: 420, r: 12, color: "amber", fill: "rgba(245,194,107,0.5)", label: "nucleus (marble)" },
        { op: "ellipse", x: 700, y: 420, rx: 430, ry: 220, color: "sky", width: 3, dash: true },
        { op: "text", x: 1080, y: 330, text: "electron cloud", size: 26, color: "sky" },
        { op: "text", x: 1080, y: 375, text: "(the stadium)", size: 22, color: "dim" },
        { op: "text", x: 80, y: 700, text: "99.9999999999996% of an atom is empty space.", size: 24, color: "chalk" },
      ],
    },
    {
      say: "So why does a table feel solid? Because the electron clouds push back. Your hand never actually touches the atoms in the table. It just gets close enough that the clouds repel.",
      caption: "You never really touch anything",
      board: [
        { op: "text", x: 80, y: 130, text: "Why does it feel solid?", size: 38, color: "amber", weight: "700" },
        { op: "circle", x: 300, y: 420, r: 90, color: "mint", fill: "rgba(140,227,195,0.08)", label: "your hand" },
        { op: "circle", x: 760, y: 420, r: 90, color: "sky", fill: "rgba(138,180,255,0.08)", label: "table" },
        { op: "arrow", from: [400, 420], to: [660, 420], color: "coral", width: 4 },
        { op: "arrow", from: [660, 470], to: [400, 470], color: "coral", width: 4, label: "clouds repel" },
        { op: "text", x: 300, y: 620, text: "Solidity is a conversation between electron clouds.", size: 24, color: "mint" },
      ],
    },
  ],
};

const sky = {
  title: "Why the sky is blue",
  greeting:
    "The sky isn't painted blue. Sunlight comes in white, and the air itself picks it apart. Let me show you how.",
  mode: "new",
  takeaway: "Blue light scatters far more than red, so the sky glows blue and sunsets glow warm.",
  steps: [
    {
      say: "Sunlight looks white, but it's a mix of every color. When it hits the atmosphere, it bumps into nitrogen and oxygen molecules, and those molecules scatter the light in every direction.",
      caption: "White sunlight meets the air",
      board: [
        { op: "text", x: 80, y: 110, text: "Why is the sky blue?", size: 44, color: "amber", weight: "700" },
        { op: "circle", x: 1370, y: 170, r: 58, color: "amber", fill: "rgba(245,194,107,0.25)", label: "sunlight" },
        { op: "ellipse", x: 760, y: 1080, rx: 780, ry: 380, color: "sky", width: 3, fill: "rgba(60,120,200,0.10)", label: "atmosphere" },
        { op: "arrow", from: [1310, 210], to: [1060, 330], color: "chalk", width: 4, label: "white light" },
        { op: "arrow", from: [1000, 400], to: [860, 500], color: "sky", width: 4 },
        { op: "arrow", from: [1000, 400], to: [1140, 500], color: "coral", width: 4 },
        { op: "text", x: 80, y: 200, text: "Air scatters light in all directions.", size: 26, color: "chalk" },
      ],
    },
    {
      say: "Here's the twist. The amount of scattering depends on wavelength. Short blue waves get bounced around about ten times more than long red waves. Physicists write it as one over lambda to the fourth.",
      caption: "Shorter waves scatter much more",
      board: [
        { op: "text", x: 80, y: 110, text: "Blue scatters more", size: 38, color: "sky", weight: "700" },
        { op: "latex", x: 100, y: 190, tex: "I \\propto \\frac{1}{\\lambda^4}", size: 42, color: "sky" },
        { op: "path", points: [[100, 340], [150, 300], [200, 340], [250, 300], [300, 340], [350, 300], [400, 340]], color: "sky", width: 5, smooth: true },
        { op: "text", x: 440, y: 330, text: "blue: short, tightly packed", size: 24, color: "sky" },
        { op: "path", points: [[100, 450], [220, 400], [340, 450], [460, 400], [580, 450]], color: "coral", width: 5, smooth: true },
        { op: "text", x: 620, y: 440, text: "red: long, lazy waves", size: 24, color: "coral" },
        { op: "text", x: 100, y: 600, text: "So blue light gets scattered across the whole sky.", size: 26, color: "mint" },
      ],
    },
    {
      say: "When you look up, you're seeing blue light that was scattered toward your eyes from every direction. That's why the sky glows instead of just being black like space.",
      caption: "You see blue from every direction",
      board: [
        { op: "text", x: 80, y: 110, text: "Your eyes see scattered blue", size: 36, color: "mint", weight: "700" },
        { op: "circle", x: 300, y: 480, r: 26, color: "chalk", fill: "rgba(244,239,227,0.2)", label: "you" },
        { op: "arrow", from: [520, 300], to: [340, 450], color: "sky", width: 4, label: "scattered blue" },
        { op: "arrow", from: [700, 420], to: [340, 470], color: "sky", width: 4 },
        { op: "arrow", from: [620, 650], to: [340, 520], color: "sky", width: 4 },
        { op: "text", x: 760, y: 480, text: "Every direction sends you blue.", size: 26, color: "chalk" },
      ],
    },
    {
      say: "At sunset, sunlight travels through much more air to reach you. Most of the blue gets scattered away before it arrives, so what's left is red and orange. Same physics, different path length.",
      caption: "Sunsets are the leftover colors",
      board: [
        { op: "text", x: 80, y: 110, text: "Why sunsets turn red", size: 38, color: "coral", weight: "700" },
        { op: "circle", x: 1330, y: 620, r: 64, color: "coral", fill: "rgba(255,138,122,0.18)", label: "low sun" },
        { op: "arrow", from: [1260, 600], to: [300, 420], color: "coral", width: 5 },
        { op: "text", x: 700, y: 500, text: "long path through air", size: 24, color: "coral" },
        { op: "circle", x: 240, y: 400, r: 20, color: "chalk", fill: "rgba(244,239,227,0.2)", label: "you" },
        { op: "text", x: 100, y: 680, text: "Blue is scattered away. Red and orange survive.", size: 26, color: "amber" },
        { op: "stamp", x: 1400, y: 240, icon: "heart", label: "same physics", color: "violet", size: 42 },
      ],
    },
  ],
};

const vectors = {
  title: "How vectors add",
  greeting:
    "A vector isn't just a number with a direction. It's a recipe for movement. Let me show you how to add two of them without losing your mind.",
  mode: "new",
  takeaway: "Add vectors tip to tail, or add their components. Both give the same resultant.",
  steps: [
    {
      say: "Here are two forces acting on the same object. Each has a size and a direction. The question is, what single force would do the same job as both of them together?",
      caption: "Two forces, one object",
      board: [
        { op: "text", x: 80, y: 110, text: "Two vectors walk into a bar", size: 38, color: "amber", weight: "700" },
        { op: "point", x: 420, y: 520, label: "object", color: "chalk" },
        { op: "arrow", from: [420, 520], to: [700, 380], color: "mint", width: 6, label: "F1" },
        { op: "arrow", from: [420, 520], to: [620, 700], color: "coral", width: 6, label: "F2" },
      ],
      scene: {
        preset: "vectors",
        title: "Adding two forces",
        vectors: [
          { from: [0, 0, 0], to: [3, 1.5, 0], color: "#8ce3c3", label: "F1" },
          { from: [0, 0, 0], to: [1.5, -2.5, 0], color: "#ff8a7a", label: "F2" },
          { from: [0, 0, 0], to: [4.5, -1, 0], color: "#8ab4ff", label: "F1 + F2" },
        ],
        autoRotate: false,
        axes: true,
        grid: true,
      },
    },
    {
      say: "The trick is tip to tail. Slide the second vector so its tail sits on the first one's tip. Then draw a new arrow from the start to the final tip. That's the resultant.",
      caption: "Tip to tail gives the resultant",
      board: [
        { op: "text", x: 80, y: 110, text: "The tip-to-tail trick", size: 36, color: "mint", weight: "700" },
        { op: "point", x: 300, y: 620, label: "start", color: "chalk" },
        { op: "arrow", from: [300, 620], to: [600, 450], color: "mint", width: 6, label: "F1" },
        { op: "arrow", from: [600, 450], to: [760, 690], color: "coral", width: 6, label: "F2" },
        { op: "arrow", from: [300, 620], to: [760, 690], color: "sky", width: 6, label: "resultant" },
        { op: "text", x: 900, y: 500, text: "Start to finish.", size: 30, color: "sky", weight: "700" },
        { op: "text", x: 900, y: 550, text: "One arrow replaces two.", size: 24, color: "chalk" },
      ],
    },
    {
      say: "You can also do it with components. Split each vector into an x part and a y part, add the x parts, add the y parts, and rebuild the arrow. It's the same answer, just more organized.",
      caption: "Or add the components",
      board: [
        { op: "text", x: 80, y: 110, text: "The component method", size: 36, color: "amber", weight: "700" },
        {
          op: "table",
          x: 100,
          y: 190,
          cols: ["", "x", "y"],
          rows: [
            ["F1", "3", "1.5"],
            ["F2", "1.5", "-2.5"],
            ["F1 + F2", "4.5", "-1"],
          ],
          color: "chalk",
          fontSize: 28,
          rowHeight: 58,
        },
        { op: "text", x: 720, y: 250, text: "Add columns separately.", size: 26, color: "mint" },
        { op: "text", x: 720, y: 300, text: "Then rebuild the arrow.", size: 26, color: "mint" },
        { op: "arrow", from: [780, 520], to: [1140, 470], color: "sky", width: 6, label: "(4.5, -1)" },
      ],
    },
    {
      say: "So whether you slide arrows around or add columns, you're doing the same thing. Vectors are just movement with a direction, and addition is just combining movements.",
      caption: "Two methods, one answer",
      board: [
        { op: "text", x: 80, y: 130, text: "Tip to tail, or component-wise.", size: 38, color: "mint", weight: "700" },
        { op: "text", x: 80, y: 210, text: "Same math. Same resultant.", size: 28, color: "chalk" },
        { op: "stamp", x: 1380, y: 720, icon: "check", label: "got it", color: "amber", size: 46 },
      ],
    },
  ],
};

const derivative = {
  title: "Derivatives, visually",
  greeting:
    "A derivative sounds abstract until you see it as a slope. Let me draw a curve and show you what its derivative is actually measuring.",
  mode: "new",
  takeaway: "The derivative is the slope of the tangent line, turned into its own function.",
  steps: [
    {
      say: "Here's y equals x squared. At every point, the curve is heading in a slightly different direction. The derivative is the number that tells you exactly how steep it is right there.",
      caption: "A curve's steepness changes everywhere",
      board: [
        { op: "text", x: 80, y: 110, text: "A curve is always changing", size: 38, color: "amber", weight: "700" },
        {
          op: "plot",
          expr: "x^2",
          box: [180, 230, 620, 420],
          xr: [-4, 4],
          yr: [-2, 18],
          color: "sky",
          label: "y = x^2",
          grid: true,
        },
      ],
    },
    {
      keep: true,
      say: "Zoom in on one point, say x equals one. Draw the tangent line, the line that just kisses the curve there. Its slope is two. That's the derivative at that point.",
      caption: "The tangent line's slope is the derivative",
      board: [
        { op: "line", from: [500, 630], to: [688, 530], color: "coral", width: 5 },
        { op: "point", x: 575, y: 590, label: "(1, 1)", color: "amber" },
        { op: "text", x: 850, y: 500, text: "slope = 2", size: 34, color: "coral", weight: "700" },
        { op: "latex", x: 850, y: 570, tex: "\\frac{dy}{dx}\\Big|_{x=1} = 2", size: 34, color: "coral" },
      ],
    },
    {
      say: "Now do that at every point. At x equals zero the slope is zero. At x equals two the slope is four. Collect all those slopes and you get a brand new function: two x.",
      caption: "Collect every slope: you get 2x",
      board: [
        { op: "text", x: 80, y: 110, text: "Every point has a slope", size: 36, color: "amber", weight: "700" },
        {
          op: "table",
          x: 100,
          y: 190,
          cols: ["x", "slope of x^2"],
          rows: [
            ["-2", "-4"],
            ["0", "0"],
            ["1", "2"],
            ["2", "4"],
          ],
          color: "chalk",
          fontSize: 27,
          rowHeight: 54,
        },
        { op: "latex", x: 780, y: 320, tex: "\\frac{d}{dx}x^2 = 2x", size: 44, color: "sky" },
        { op: "text", x: 780, y: 420, text: "The slope becomes its own function.", size: 25, color: "mint" },
      ],
    },
    {
      say: "That's the whole idea. A derivative is a machine that takes a function and returns its steepness at every point. Once you see it as a slope, the formulas start to feel obvious.",
      caption: "A machine for steepness",
      board: [
        { op: "text", x: 80, y: 140, text: "Derivative = steepness, everywhere.", size: 38, color: "mint", weight: "700" },
        { op: "text", x: 80, y: 220, text: "Try it: what's the slope of x^2 at x = 3?", size: 26, color: "chalk" },
        { op: "stamp", x: 1380, y: 720, icon: "bulb", label: "aha", color: "amber", size: 46 },
      ],
    },
  ],
};


const surface = {
  title: "A surface you can walk around",
  greeting:
    "A flat graph is a shadow of something with real height. Let me show you the landscape behind the formula.",
  mode: "new",
  takeaway: "A function of two variables is a surface: every (x, y) gets a height z.",
  steps: [
    {
      say: "Start with a rule that takes two numbers and returns one height. Here it is: z equals sine of x times cosine of y.",
      caption: "Two inputs, one height",
      board: [
        { op: "text", x: 80, y: 110, text: "Two inputs, one height", size: 38, color: "sky", weight: "700" },
        { op: "latex", x: 100, y: 210, tex: "z = \\sin(x)\\,\\cos(y)", size: 44, color: "amber" },
        {
          op: "table",
          x: 100,
          y: 340,
          cols: ["x", "y", "z"],
          rows: [
            ["0", "0", "0"],
            ["π/2", "0", "1"],
            ["0", "π/2", "1"],
            ["π/2", "π/2", "0"],
          ],
          color: "chalk",
          fontSize: 24,
        },
        { op: "text", x: 100, y: 560, text: "Every point on the floor gets lifted to a height.", size: 26, color: "mint" },
      ],
      scene: {
        preset: "surface",
        fn: "sin(x)*cos(y)",
        range: 4,
        title: "z = sin(x) cos(y)",
        caption: "A hill, a valley, and a saddle in between.",
        autoRotate: true,
        axes: true,
        grid: true,
      },
    },
    {
      say: "Lift every point to its height and you get a surface. The same formula that made a flat grid now has hills and valleys.",
      caption: "The formula becomes a landscape",
      board: [
        { op: "text", x: 80, y: 110, text: "Lift every point to its height", size: 38, color: "mint", weight: "700" },
        { op: "text", x: 80, y: 210, text: "A flat grid becomes a 3D landscape.", size: 26, color: "chalk" },
        { op: "arrow", from: [140, 330], to: [420, 250], color: "sky", width: 4, label: "height z" },
        { op: "circle", x: 480, y: 300, r: 44, color: "amber", fill: "rgba(245,194,107,0.12)", label: "peak" },
        { op: "circle", x: 720, y: 470, r: 44, color: "violet", fill: "rgba(196,167,255,0.12)", label: "valley" },
      ],
    },
    {
      say: "The peaks are where sine and cosine are both positive. The valleys are where both are negative. And the saddle in the middle is a little of each.",
      caption: "Peaks, valleys, and a saddle",
      board: [
        { op: "text", x: 80, y: 110, text: "Peaks, valleys, and a saddle", size: 36, color: "violet", weight: "700" },
        { op: "point", x: 300, y: 300, r: 12, color: "amber", label: "peak" },
        { op: "point", x: 600, y: 500, r: 12, color: "violet", label: "valley" },
        { op: "point", x: 900, y: 400, r: 12, color: "sky", label: "saddle" },
        { op: "text", x: 100, y: 620, text: "Rotate the stage and the shape tells you the story.", size: 25, color: "dim" },
      ],
    },
    {
      say: "That's the whole idea. A function of two variables is a surface, and a surface is just a landscape you can explore.",
      caption: "A landscape you can explore",
      board: [
        { op: "text", x: 80, y: 110, text: "A landscape you can explore", size: 38, color: "amber", weight: "700" },
        { op: "text", x: 80, y: 210, text: "Every (x, y) has one height z.", size: 28, color: "chalk" },
        { op: "stamp", x: 1380, y: 720, icon: "star", label: "go explore", color: "sky", size: 46 },
      ],
    },
  ],
};

const generic = {
  title: "How this board works",
  greeting:
    "I'm Lumen. I teach by drawing and talking at the same time, and I can build 3D models when a picture needs a third dimension. Here's a quick tour.",
  mode: "new",
  takeaway: "Ask for any topic. I'll draw the idea, say it out loud, and build a 3D model when it helps.",
  steps: [
    {
      say: "Ask me anything. A math problem, a science question, a historical idea. I'll clear the board and build the explanation step by step, while I talk you through it.",
      caption: "Ask anything",
      board: [
        { op: "text", x: 90, y: 130, text: "Ask me anything.", size: 46, color: "amber", weight: "700" },
        { op: "text", x: 90, y: 215, text: "I'll draw it, explain it, and make it stick.", size: 28, color: "chalk" },
        { op: "circle", x: 1250, y: 250, r: 120, color: "sky", width: 3, dash: true },
        { op: "arrow", from: [1100, 300], to: [1250, 250], color: "mint", width: 4, label: "ideas" },
        { op: "stamp", x: 1230, y: 230, icon: "spark", color: "amber", size: 52 },
      ],
    },
    {
      say: "The board is live. I can write, underline, draw arrows, plot functions, and lay out tables. You can pick up the pen too, or erase your own notes without touching mine.",
      caption: "A live board you can draw on",
      board: [
        { op: "text", x: 90, y: 130, text: "The board is live", size: 38, color: "mint", weight: "700" },
        {
          op: "plot",
          expr: "sin(x)",
          box: [140, 230, 560, 340],
          xr: [-6.28, 6.28],
          yr: [-1.6, 1.6],
          color: "sky",
          label: "y = sin(x)",
          grid: true,
        },
        { op: "rect", x: 800, y: 250, w: 300, h: 160, color: "amber", width: 4, radius: 18, fill: "rgba(245,194,107,0.08)", label: "a box" },
        { op: "arrow", from: [800, 500], to: [1080, 400], color: "coral", width: 5, label: "an arrow" },
        { op: "table", x: 800, y: 540, cols: ["x", "sin(x)"], rows: [["0", "0"], ["pi/2", "1"]], color: "chalk", fontSize: 24 },
      ],
    },
    {
      say: "And when a flat drawing isn't enough, I can spin up a 3D model you can orbit with your mouse. Molecules, planets, vectors, surfaces. This one's a cube with a little vector poking out.",
      caption: "3D models you can orbit",
      board: [
        { op: "text", x: 90, y: 130, text: "Need a third dimension?", size: 38, color: "violet", weight: "700" },
        { op: "text", x: 90, y: 210, text: "Drag the stage to orbit. Scroll to zoom.", size: 26, color: "chalk" },
        { op: "text", x: 90, y: 270, text: "Great for geometry, chemistry, astronomy, forces.", size: 24, color: "dim" },
      ],
      scene: {
        preset: "custom",
        title: "A cube and a vector",
        objects: [
          { type: "box", position: [0, 1, 0], size: [2, 2, 2], color: "#f5c26b", label: "cube" },
          { type: "sphere", position: [3, 1, 0], radius: 0.9, color: "#8ab4ff", label: "sphere" },
          { type: "arrow", from: [0, 0, 0], to: [3, 2.5, 0], color: "#ff8a7a", label: "v" },
        ],
        autoRotate: true,
        axes: true,
        grid: true,
      },
    },
    {
      say: "If you want a different voice, open settings. You can choose a browser voice for free, or switch on the neural voice with your Groq key. Your call.",
      caption: "Make it sound like you want",
      board: [
        { op: "text", x: 90, y: 130, text: "Make it yours", size: 38, color: "amber", weight: "700" },
        { op: "circle", x: 200, y: 320, r: 54, color: "mint", fill: "rgba(140,227,195,0.12)", label: "voice" },
        { op: "circle", x: 400, y: 320, r: 54, color: "sky", fill: "rgba(138,180,255,0.12)", label: "speed" },
        { op: "circle", x: 600, y: 320, r: 54, color: "violet", fill: "rgba(196,167,255,0.12)", label: "theme" },
        { op: "text", x: 120, y: 470, text: "Browser voice is free and instant.", size: 25, color: "chalk" },
        { op: "text", x: 120, y: 520, text: "Neural voice sounds warmer, if your key supports it.", size: 25, color: "dim" },
      ],
    },
    {
      say: "That's the tour. Give me a topic and I'll take it from here. What are you curious about?",
      caption: "Your turn",
      board: [
        { op: "highlight", x: 80, y: 120, w: 760, h: 120, color: "amber", opacity: 0.1, radius: 16 },
        { op: "text", x: 105, y: 200, text: "What are you curious about?", size: 40, color: "chalk", weight: "700" },
        { op: "stamp", x: 1380, y: 720, icon: "heart", label: "let's learn", color: "coral", size: 46 },
      ],
    },
  ],
};

const LESSONS = { quadratic, solar, atom, sky, vectors, derivative, surface, generic };

function choose(question: string): keyof typeof LESSONS {
  const q = question.toLowerCase();
  if (/quadratic|parabola|discriminant|factor/.test(q)) return "quadratic";
  if (/solar|planet|orbit|astronom|space|sun/.test(q)) return "solar";
  if (/atom|electron|nucleus|proton|neutron|chemistr/.test(q)) return "atom";
  if (/sky|blue|sunset|rainbow|scatter|light/.test(q)) return "sky";
  if (/vector|force|component/.test(q)) return "vectors";
  if (/derivative|calculus|slope|tangent/.test(q)) return "derivative";
  if (/surface|parametric|landscape|sin\(x\)\s*\*?\s*cos\(y\)|z\s*=\s*sin/.test(q)) return "surface";
  return "generic";
}

export function demoLesson(question: string): Lesson {
  return normalizeLesson(LESSONS[choose(question)]);
}

const STOP_WORDS = new Set([
  "about", "again", "also", "because", "been", "could", "does", "doing", "don't",
  "from", "have", "here", "just", "like", "mean", "means", "more", "much", "need",
  "please", "really", "should", "that", "their", "them", "then", "there", "these",
  "they", "thing", "this", "those", "what", "when", "where", "which", "while",
  "why", "with", "would", "your",
]);

/** A short in-context answer for preview mode, when no model key is available. */
export function demoAside(
  question: string,
  lesson: Lesson | null,
  stepIndex: number,
): { say: string; caption: string } {
  const step = lesson?.steps[Math.max(0, Math.min(stepIndex, (lesson?.steps.length ?? 1) - 1))];
  const q = question.toLowerCase();

  if (step && /repeat|again|didn'?t (get|hear|catch)|confus|lost|simpler|slow|explain/.test(q)) {
    return {
      say: `Of course. Let's take this one more time, slowly. ${step.say}`,
      caption: step.caption || "Let's take it once more",
    };
  }

  const words = (q.match(/[a-z]{4,}/g) ?? []).filter((word) => !STOP_WORDS.has(word));
  if (lesson && words.length) {
    let best: { say: string; caption: string; score: number } | null = null;
    for (const candidate of lesson.steps) {
      const haystack = `${candidate.caption} ${candidate.say}`.toLowerCase();
      const score = words.reduce((total, word) => total + (haystack.includes(word) ? 1 : 0), 0);
      if (score > 0 && (!best || score > best.score)) {
        best = { say: candidate.say, caption: candidate.caption || "Here's that part again", score };
      }
    }
    if (best) return { say: best.say, caption: best.caption };
  }

  if (step) {
    return {
      say: `Good question. We're on "${step.caption || step.say}". I can go deeper once a Groq key is connected, but the short version is this: ${step.say}`,
      caption: "Let's stay with this step",
    };
  }

  return {
    say: "Good question. Add a Groq key in Settings and I'll answer that properly, then pick up right where we left off.",
    caption: "Good question",
  };
}
