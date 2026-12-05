/* Oggi · /fit — the program London coaches. Rebuilt 4 Dec 2026 from Eric's "Belly Fat Reduction Plan":
   four full-body days (30–40 min) with chest, shoulders and abs in every week, one cardio day, a long walk,
   and a Sunday check-in. Four weeks named Reset, Build, Refine, Results, then keep going.
   Edit here, not in Notion. Exercise ids are stored on every Workout Log row, so never reuse an id for a
   different movement; add a new one instead (the old Upper/Lower ids are kept so their history carries on).
   Loaded by the page (window.FIT) and by fit-demo.js (require). */
(function (root) {
  "use strict";
  // kind: big = compound, longer rest; small = isolation. inc = the jump in pounds when the reps say go up.
  const X = (id, name, sets, lo, hi, kind, inc, cues, alts) => ({ id, name, sets, lo, hi, kind, inc, cues, alts: alts || [] });
  const FIT = {
    start: "2026-12-07",          // Monday of week 1
    weeks: 4,
    deload: [],
    ramp: [1],                    // week 1 (Reset): 2 sets, 3 reps in the tank
    rest: { big: 120, small: 60 },
    // getDay(): 0 Sunday … 6 Saturday. Wednesday is the cardio day (brisk walk, hike or bike).
    schedule: { 1: "FA", 2: "FB", 3: "walk", 4: "FC", 5: "FD", 6: "walk45", 0: "checkin" },
    walkGoal: (dow) => (dow === 6 ? 45 : 30),
    // Daily targets (Eric chose ChatGPT's numbers on 4 Dec 2026). Calories are a range, not a rule.
    targets: {
      cal: [1650, 1800],
      protein: [120, 135],
      steps: [8000, 10000],
      water: [8, 10],             // glasses of 8 oz = 64–80 oz
      sleepHours: 7,
      wake: "6:00",
    },
    // Lights out, easing earlier each week: 11:30 → 10:30. Wind-down starts an hour before.
    bedtimes: { 0: "11:30", 1: "11:30", 2: "11:00", 3: "10:45", 4: "10:30" },
    phases: {
      1: { name: "Reset", line: "Set the routine: move every day, bed earlier, two easy sets of everything." },
      2: { name: "Build", line: "Every workout done, cleaner dinners, fast food once this week at most." },
      3: { name: "Refine", line: "Push the last sets harder; abs three times this week; protect the sleep." },
      4: { name: "Results", line: "Tape and photos Sunday. Notice the waist and the energy, then keep going." },
    },
    // Meals. Plate rules first; numbers only when he has them.
    fuel: {
      proteinGoal: 130,
      plate: [["½", "Vegetables", "salad, steamed or roasted"], ["¼", "Lean protein", "chicken, fish, turkey, tofu, eggs"], ["¼", "Smart carbs", "sweet potato, brown rice, quinoa"], ["+", "Healthy fat", "a thumb: avocado, nuts, olive oil"]],
      hotBar: ["Two scoops of protein first: salmon, chicken, tofu.", "Half the box greens or roasted vegetables.", "One scoop of sweet potato, brown rice or quinoa.", "Skip the creamy pasta and the caesar; dressing on the side."],
      swaps: [["Panda Express", "Grilled teriyaki chicken, extra veg, half rice"], ["Jack in the Box", "Grilled chicken sandwich, no mayo, side salad"], ["Late fast food", "Rotisserie chicken and a salad, or a poke bowl"], ["Heavy takeout", "Ahi, salmon or chicken plate with veggies"]],
      // one hand-size portion, roughly: palm of protein, fist of veg, cupped hand of carbs, thumb of fat
      hand: {
        protein: { label: "Protein", unit: "palm", cal: 120, protein: 24, carbs: 0, fat: 3, fiber: 0 },
        veg: { label: "Veg", unit: "fist", cal: 25, protein: 1, carbs: 5, fat: 0, fiber: 2 },
        carbs: { label: "Carbs", unit: "cupped hand", cal: 110, protein: 3, carbs: 25, fat: 1, fiber: 2 },
        fat: { label: "Fat", unit: "thumb", cal: 100, protein: 0, carbs: 0, fat: 11, fiber: 0 },
      },
    },
    // The day, from the plan. Times are a guide; the bedtime row follows the week.
    routine: [
      ["Wake", "16–20 oz water, 5-minute stretch"],
      ["6:15 AM", "Workout, 30–40 min (Mon, Tue, Thu, Fri); brisk walk or bike Wed"],
      ["7:15 AM", "Breakfast: espresso + protein (shake with Greek yogurt, or eggs)"],
      ["12:00 PM", "Lunch: protein first, half the box vegetables"],
      ["3:00 PM", "Snack if hungry: Greek yogurt, protein bar, or fruit and nuts"],
      ["6:30–7:30 PM", "Dinner: lean protein, vegetables, a small scoop of carbs"],
      ["Wind-down", "No heavy food, phone away, read"],
      ["Lights out", "7 hours"],
    ],
    sessions: {
      FA: { name: "Full Body A", focus: "Upper chest + abs", minutes: 40, ex: [
        X("incline-db-press", "Incline dumbbell press", 3, 6, 10, "big", 5,
          ["Bench at about 30 degrees. Shoulder blades pinned back and down.", "Lower to the upper chest, elbows at about 45 degrees, not flared.", "Press up and slightly in. Stop just short of locking out."],
          [{ id: "incline-machine-press", name: "Incline machine press" }, { id: "incline-bb-press", name: "Incline barbell press" }]),
        X("squat", "Squat or hack squat", 3, 6, 10, "big", 10,
          ["Brace before you descend: big breath, tight stomach.", "Knees track over the toes; sit between your heels.", "Go as deep as you can with a flat back, then drive up."],
          [{ id: "hack-squat", name: "Hack squat" }, { id: "goblet-squat", name: "Goblet squat" }]),
        X("chest-supported-row", "Chest-supported row", 3, 8, 12, "big", 5,
          ["Chest stays on the pad the whole set.", "Pull elbows to your back pockets and squeeze for a beat.", "Full stretch at the bottom; no shrugging."],
          [{ id: "seated-cable-row-ua", name: "Seated cable row" }, { id: "db-row", name: "One-arm dumbbell row" }]),
        X("lateral-raise", "Lateral raise", 3, 12, 20, "small", 2.5,
          ["Lead with the elbows, slight bend in the arm.", "Raise to shoulder height, no higher. No swinging.", "Three seconds down. This is the one that builds the shape."],
          [{ id: "cable-lateral-ua", name: "Cable lateral raise" }, { id: "machine-lateral", name: "Machine lateral raise" }]),
        X("cable-crunch", "Cable crunch", 3, 10, 15, "small", 5,
          ["Hips stay still; curl the ribs toward the hips.", "Exhale hard at the bottom."],
          [{ id: "ab-machine", name: "Ab crunch machine" }]),
      ] },
      FB: { name: "Full Body B", focus: "Shoulders + abs", minutes: 40, ex: [
        X("seated-db-press", "Seated dumbbell shoulder press", 3, 8, 12, "big", 5,
          ["Back flat to the bench, ribs down.", "Dumbbells start at ear height, press straight up.", "Don't bang them together at the top."],
          [{ id: "machine-shoulder-press", name: "Machine shoulder press" }]),
        X("rdl", "Romanian deadlift", 3, 8, 10, "big", 10,
          ["Soft knees, push the hips back like closing a car door with your backside.", "Bar or dumbbells slide down the thighs.", "Stop when the hamstrings pull, flat back. Stand tall by squeezing the glutes."],
          [{ id: "db-rdl", name: "Dumbbell Romanian deadlift" }]),
        X("lat-pulldown", "Lat pulldown", 3, 8, 12, "big", 10,
          ["Grip just outside shoulder width. Chest up toward the bar.", "Drive the elbows down to your sides; don't lean back more than a little.", "Control the bar all the way up."],
          [{ id: "assisted-pullup-ua", name: "Assisted pull-up" }]),
        X("cable-lateral", "Cable lateral raise", 3, 12, 20, "small", 2.5,
          ["Cable at hand height, behind you.", "Lead with the elbow, stop at shoulder height.", "Slow negative; the stretch at the bottom is the point."],
          [{ id: "lateral-raise-ub", name: "Dumbbell lateral raise" }]),
        X("hanging-knee-raise", "Hanging knee raise", 3, 10, 15, "small", 0,
          ["No swinging; curl the pelvis up.", "Bodyweight: put 0 in the pounds box."],
          [{ id: "captain-chair", name: "Captain's chair knee raise" }]),
      ] },
      FC: { name: "Full Body C", focus: "Chest + abs", minutes: 40, ex: [
        X("bench-press", "Machine or barbell bench press", 3, 6, 10, "big", 5,
          ["Feet planted, shoulder blades squeezed together.", "Bar to the lower chest, forearms vertical.", "Press back toward your face, not straight up."],
          [{ id: "machine-chest-press", name: "Machine chest press" }, { id: "db-bench", name: "Dumbbell bench press" }]),
        X("bulgarian", "Bulgarian split squat (each leg)", 2, 8, 12, "big", 5,
          ["Back foot laces-down on the bench.", "Drop straight down; front heel stays planted.", "Weaker leg first. Weight is per dumbbell."],
          [{ id: "walking-lunge", name: "Walking lunge" }]),
        X("seated-cable-row", "Seated cable row", 3, 10, 12, "big", 10,
          ["Sit tall; don't rock.", "Pull to the belly button, squeeze the shoulder blades.", "Let the shoulders stretch forward on the way back."],
          [{ id: "machine-row", name: "Machine row" }]),
        X("low-to-high-fly", "Low-to-high cable fly", 3, 12, 15, "small", 5,
          ["Cables set low, a step forward, slight bend in the elbows.", "Sweep the hands up and together to eye level, like hugging a big tree.", "Squeeze the upper chest a beat; three seconds back down."],
          [{ id: "incline-db-fly", name: "Incline dumbbell fly" }]),
        X("rear-delt-fly", "Rear-delt fly", 2, 15, 20, "small", 5,
          ["Arms nearly straight, pull wide, not back.", "Think of pushing your hands to the walls."],
          [{ id: "face-pull", name: "Face pull" }]),
        X("dead-bug", "Dead bug (each side)", 3, 8, 12, "small", 0,
          ["Lower back pressed flat into the floor the whole time.", "Reach the opposite arm and leg out slowly, exhale all the air.", "Bodyweight: put 0 in the pounds box."],
          [{ id: "plank", name: "Plank (count seconds as reps)" }]),
      ] },
      FD: { name: "Full Body D", focus: "Shoulders and arms", minutes: 40, ex: [
        X("hip-thrust", "Hip thrust", 3, 8, 12, "big", 10,
          ["Upper back on the bench edge, chin tucked.", "Drive through the heels; ribs down at the top.", "Hold the top for a full second."],
          [{ id: "glute-bridge", name: "Barbell glute bridge" }, { id: "hip-thrust-machine", name: "Hip thrust machine" }]),
        X("pullup", "Pull-up or pulldown", 3, 6, 10, "big", 10,
          ["Start from a dead hang, shoulders down first.", "Chest to the bar, elbows to the ribs.", "Assisted is fine: put the assist as a minus number (−40), and London counts less assist as progress."],
          [{ id: "assisted-pullup", name: "Assisted pull-up" }, { id: "lat-pulldown-ub", name: "Lat pulldown" }]),
        X("arnold-press", "Arnold press", 3, 8, 12, "big", 5,
          ["Seated, back supported. Start with palms facing you at chin height.", "Rotate the palms out as you press up; reverse on the way down.", "Ribs down, no arching."],
          [{ id: "machine-shoulder-press-fd", name: "Machine shoulder press" }]),
        X("lean-away-lateral", "Lean-away lateral raise (each arm)", 3, 12, 15, "small", 2.5,
          ["Hold a post or the cable column and lean away a little.", "Raise to shoulder height, leading with the elbow.", "Slow down. This is the wide-shoulder move."],
          [{ id: "cable-lateral-fd", name: "Single-arm cable lateral raise" }]),
        X("incline-db-curl", "Incline dumbbell curl", 2, 10, 15, "small", 5,
          ["Let the arms hang behind you for the stretch.", "Don't let the elbows drift forward."],
          [{ id: "preacher-curl", name: "Preacher curl" }]),
        X("overhead-triceps", "Overhead triceps extension", 2, 10, 15, "small", 5,
          ["Elbows point forward and stay narrow.", "Deep stretch behind the head, then lock out."],
          [{ id: "skull-crusher", name: "EZ-bar skull crusher" }]),
      ] },
    },
  };
  // Week number from the start date (week 0 is the reset week before it).
  FIT.weekOf = function (iso) {
    const a = Date.UTC(+FIT.start.slice(0, 4), +FIT.start.slice(5, 7) - 1, +FIT.start.slice(8, 10));
    const b = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
    const d = Math.floor((b - a) / 86400000);
    return d < 0 ? 0 : Math.floor(d / 7) + 1;
  };
  FIT.phase = function (week) {
    if (week <= 0) return { k: "reset", sets: 0, rir: 3, label: "Getting ready" };
    if (week > FIT.weeks) return { k: "full", sets: null, rir: 2, label: "Keep going" };
    const p = FIT.phases[week] || {};
    if (FIT.ramp.includes(week)) return { k: "ramp", sets: 2, rir: 3, label: p.name };
    return { k: "full", sets: null, rir: week >= 3 ? 1 : 2, label: p.name };
  };
  // Lights out for a given week (11:30 easing to 10:30), and the wind-down an hour before.
  FIT.bedtime = function (week) { const w = Math.max(0, Math.min(4, week)); return FIT.bedtimes[w]; };
  FIT.windDown = function (week) { const [hh, mm] = FIT.bedtime(week).split(":").map(Number); return `${hh - 1}:${String(mm).padStart(2, "0")}`; };
  FIT.allExercises = function () {
    const out = {};
    for (const [sk, s] of Object.entries(FIT.sessions)) for (const e of s.ex) {
      out[e.id] = { ...e, session: sk };
      for (const a of e.alts) out[a.id] = { ...e, id: a.id, name: a.name, alts: [], session: sk, slot: e.id };
    }
    return out;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = FIT; else root.FIT = FIT;
})(typeof window !== "undefined" ? window : this);
