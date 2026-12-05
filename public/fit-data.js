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
    // getDay(): 0 Sunday … 6 Saturday. Three places (4 Dec 2026): Kahala Gym (weights, 5 PM, sauna and steam by 6:20),
    // Kapiolani Beach (bars and a jog, 4 PM or 2 PM), Maltas Gym (kettlebells, assisted bars, pool, 6 PM). Saturday: swim or a long walk.
    schedule: { 1: "FA", 2: "FB", 3: "MK", 4: "FC", 5: "FD", 6: "walk45", 0: "checkin" },
    walkGoal: (dow) => (dow === 6 ? 45 : 30),
    places: {
      kahala: { name: "Kahala Gym", food: "Lunch at Whole Foods; dinner after the gym, protein first." },
      beach: { name: "Kapiolani Beach", food: "Lunch at Whole Foods, the 3:00 snack before you go, dinner after." },
      maltas: { name: "Maltas Gym", food: "Lunch at Whole Foods; keep the backup snack in the car for after the 6:00 session." },
    },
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
      // Eric's daily shake (once a day, right after training; on rest days it's breakfast).
      shakes: [
        { name: "Banana pudding", items: "1 scoop vanilla protein, 1 cup unsweetened coconut milk, ½ frozen banana, ½ cup nonfat Greek yogurt, 5 g creatine, cinnamon, ice", cal: 290, protein: 40 },
        { name: "Strawberry", items: "1 scoop vanilla or strawberry protein, 1 cup unsweetened coconut milk, ¾ cup frozen strawberries, ½ cup nonfat Greek yogurt, 5 g creatine, ice", cal: 270, protein: 39 },
      ],
      shakeTip: "Unsweetened coconut milk is about 45 calories a cup; oat milk is about 120 and has added sugar. Half a banana, not a whole one.",
      // Whole Foods is where Eric eats lunch on weekdays (he is near one during the day, 4 Dec 2026). Picks for that box.
      wfLunch: [
        "Quarter rotisserie chicken + a bagged salad kit or steamed vegetables",
        "Hot bar: salmon or chicken, two scoops of roasted vegetables, one small scoop of rice",
        "Poke from the seafood counter over greens, half rice",
        "Sushi: sashimi or a salmon-avocado roll with edamame",
        "Backup in the car: Greek yogurt cup, hard-boiled eggs, a protein bar",
      ],
      // Dinner is wherever he is: home, out with friends, or late after the gym. Protein first, light on carbs at night.
      dinner: [
        "Home: 3 eggs or a palm of chicken or fish, a big pile of vegetables",
        "Rotisserie chicken (half the breast and a leg) with a salad kit",
        "Out: grilled fish or chicken plate, extra vegetables, half the rice",
        "Poke or sashimi over greens, skip the extra sauce",
        "Late or not hungry: Greek yogurt or a shake, then bed",
      ],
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
      ["7:00 AM", "Breakfast: espresso + eggs or Greek yogurt (about 30 g protein)"],
      ["12:00 PM", "Lunch at Whole Foods: hot bar, protein first, half the box vegetables"],
      ["3:00 PM", "Snack before training: Greek yogurt, a protein bar, or fruit and nuts"],
      ["4–6 PM", "Train: beach at 4 (or 2 with the sun), Kahala at 5, Maltas at 6"],
      ["After", "Protein shake with creatine, right after the session"],
      ["Evening", "Dinner wherever you are: protein first, vegetables, small carbs. Not the drive-thru"],
      ["Wind-down", "No heavy food, phone away, read"],
      ["Lights out", "7 hours"],
    ],
    sessions: {
      FA: { name: "Kahala A", focus: "Upper chest + abs", minutes: 45, place: "kahala", time: "5:00 PM", finish: "Sauna 10–15 min and steam 5–10 min; out by 6:20. Stretch chest and hips by the beach if there is light.", ex: [
        X("incline-db-press", "Incline dumbbell press", 3, 6, 10, "big", 5,
          ["Bench at about 30 degrees. Shoulder blades pinned back and down.", "Lower to the upper chest, elbows at about 45 degrees, not flared.", "Press up and slightly in. Stop just short of locking out."],
          [{ id: "incline-machine-press", name: "Incline machine press" }, { id: "incline-bb-press", name: "Incline barbell press" }]),
        X("squat", "Squat or hack squat", 3, 6, 10, "big", 10,
          ["Brace before you descend: big breath, tight stomach.", "Knees track over the toes; sit between your heels.", "Go as deep as you can with a flat back, then drive up."],
          [{ id: "hack-squat", name: "Hack squat" }, { id: "goblet-squat", name: "Goblet squat" }]),
        X("chest-supported-row", "Chest-supported row", 3, 8, 12, "big", 5,
          ["Chest stays on the pad the whole set.", "Pull elbows to your back pockets and squeeze for a beat.", "Full stretch at the bottom; no shrugging."],
          [{ id: "seated-cable-row-ua", name: "Seated cable row" }, { id: "db-row", name: "One-arm dumbbell row" }]),
        X("low-to-high-fly", "Low-to-high cable fly", 3, 12, 15, "small", 5,
          ["Cables set low, a step forward, slight bend in the elbows.", "Sweep the hands up and together to eye level, like hugging a big tree.", "Squeeze the upper chest a beat; three seconds back down."],
          [{ id: "incline-db-fly", name: "Incline dumbbell fly" }]),
        X("lateral-raise", "Lateral raise", 3, 12, 20, "small", 2.5,
          ["Lead with the elbows, slight bend in the arm.", "Raise to shoulder height, no higher. No swinging.", "Three seconds down. This is the one that builds the shape."],
          [{ id: "cable-lateral-ua", name: "Cable lateral raise" }, { id: "machine-lateral", name: "Machine lateral raise" }]),
        X("cable-crunch", "Cable crunch", 3, 10, 15, "small", 5,
          ["Hips stay still; curl the ribs toward the hips.", "Exhale hard at the bottom."],
          [{ id: "ab-machine", name: "Ab crunch machine" }]),
      ] },
      FB: { name: "Beach B", focus: "Pull, push + levers", minutes: 40, place: "beach", time: "4:00 PM (2:00 if you can catch the sun)", finish: "Jog 1–2 miles easy along Kapiolani, then stretch.", ex: [
        X("pullup", "Pull-up or pulldown", 4, 5, 10, "big", 10,
          ["Start from a dead hang, shoulders down first.", "Chest to the bar, elbows to the ribs.", "Assisted is fine: put the assist as a minus number (−40), and London counts less assist as progress."],
          [{ id: "assisted-pullup", name: "Assisted pull-up" }, { id: "lat-pulldown-ub", name: "Lat pulldown" }]),
        X("decline-pushup", "Decline push-up (feet on the bench)", 3, 10, 20, "big", 0,
          ["Feet up on a bench or wall ledge, hands just wider than the shoulders.", "Lower the upper chest to the ground, elbows at 45 degrees.", "Bodyweight: put 0 in the pounds box. Too easy? Slow the way down to three seconds."],
          [{ id: "pushup-b", name: "Push-up" }]),
        X("bar-dip", "Parallel-bar dip", 3, 6, 12, "big", 0,
          ["Lean the chest forward a little to work the chest, not just the triceps.", "Lower until the shoulders are just below the elbows, then press up.", "Bodyweight: 0 in the pounds box."],
          [{ id: "bench-dip", name: "Bench dip" }]),
        X("hanging-leg-raise", "Hanging leg raise", 3, 8, 12, "small", 0,
          ["Dead hang, shoulders pulled down.", "Raise straight legs (or bent knees) to hip height without swinging.", "Lower for three seconds. Bodyweight: 0 in the pounds box."],
          [{ id: "hanging-knee-raise-b", name: "Hanging knee raise" }]),
        X("tuck-front-lever", "Tuck front lever hold", 3, 8, 20, "small", 0,
          ["On the bar, knees tucked to the chest, pull the hips up level with the shoulders.", "Arms straight, shoulder blades pulled down and back.", "Put the seconds you held in the reps box, 0 in the pounds box."],
          [{ id: "tuck-lever-raises", name: "Tuck lever raises" }]),
      ] },
      MK: { name: "Maltas", focus: "Kettlebells + swim", minutes: 50, place: "maltas", time: "6:00 PM", finish: "Swim 15–20 minutes of easy laps (or 20 minutes on the bike).", ex: [
        X("kb-swing", "Kettlebell swing", 4, 15, 20, "big", 9,
          ["Hike the bell back between the legs, then snap the hips forward.", "Arms are ropes; the hips do the work. Bell floats to chest height.", "Stand tall and squeeze the glutes at the top."],
          [{ id: "db-swing", name: "Dumbbell swing" }]),
        X("kb-goblet", "Kettlebell goblet squat", 3, 10, 12, "big", 9,
          ["Bell held at the chest by the horns.", "Sit down between the heels, elbows inside the knees.", "Drive up through the whole foot."],
          [{ id: "db-goblet-mk", name: "Dumbbell goblet squat" }]),
        X("maltas-assisted-pullup", "Assisted pull-up", 3, 8, 12, "big", 10,
          ["Full hang to chin over the bar.", "Put the assist as a minus number (−40); less assist is progress."]),
        X("assisted-dip", "Assisted dip", 3, 8, 12, "big", 10,
          ["Lean forward a little for the chest.", "Put the assist as a minus number (−40); less assist is progress."]),
        X("kb-press", "Kettlebell overhead press (each arm)", 3, 8, 12, "big", 9,
          ["Bell in the rack position, wrist straight.", "Press up and slightly back until the arm is by the ear.", "Squeeze the glute on the same side; no leaning."],
          [{ id: "db-press-mk", name: "Dumbbell press" }]),
      ] },
      FC: { name: "Kahala C", focus: "Chest + shoulders", minutes: 45, place: "kahala", time: "5:00 PM", finish: "Sauna and steam; out by 6:20. Five minutes of shoulder and chest stretching.", ex: [
        X("bench-press", "Machine or barbell bench press", 3, 6, 10, "big", 5,
          ["Feet planted, shoulder blades squeezed together.", "Bar to the lower chest, forearms vertical.", "Press back toward your face, not straight up."],
          [{ id: "machine-chest-press", name: "Machine chest press" }, { id: "db-bench", name: "Dumbbell bench press" }]),
        X("seated-db-press", "Seated dumbbell shoulder press", 3, 8, 12, "big", 5,
          ["Back flat to the bench, ribs down.", "Dumbbells start at ear height, press straight up.", "Don't bang them together at the top."],
          [{ id: "machine-shoulder-press", name: "Machine shoulder press" }]),
        X("rdl", "Romanian deadlift", 3, 8, 10, "big", 10,
          ["Soft knees, push the hips back like closing a car door with your backside.", "Bar or dumbbells slide down the thighs.", "Stop when the hamstrings pull, flat back. Stand tall by squeezing the glutes."],
          [{ id: "db-rdl", name: "Dumbbell Romanian deadlift" }]),
        X("seated-cable-row", "Seated cable row", 3, 10, 12, "big", 10,
          ["Sit tall; don't rock.", "Pull to the belly button, squeeze the shoulder blades.", "Let the shoulders stretch forward on the way back."],
          [{ id: "machine-row", name: "Machine row" }]),
        X("cable-lateral", "Cable lateral raise", 3, 12, 20, "small", 2.5,
          ["Cable at hand height, behind you.", "Lead with the elbow, stop at shoulder height.", "Slow negative; the stretch at the bottom is the point."],
          [{ id: "lateral-raise-ub", name: "Dumbbell lateral raise" }]),
        X("wall-hspu", "Wall handstand push-up (or wall hold)", 3, 3, 8, "small", 0,
          ["Kick up to the wall, hands a little wider than the shoulders.", "Lower the head to a folded towel, elbows forward, then press.", "Can't yet? Do 3 holds and put the seconds in the reps box. 0 in the pounds box."],
          [{ id: "wall-hold", name: "Wall handstand hold" }]),
      ] },
      FD: { name: "Beach D", focus: "Shoulders, arms + abs", minutes: 40, place: "beach", time: "4:00 PM (2:00 if you can catch the sun)", finish: "Jog 1–2 miles; run the last 200 meters hard.", ex: [
        X("pike-pushup", "Pike push-up", 3, 8, 15, "big", 0,
          ["Hips high like an upside-down V, head between the hands.", "Lower the top of the head toward the sand, elbows back, then press.", "Bodyweight: 0 in the pounds box. When 15 is easy, feet on a bench."],
          [{ id: "feet-up-pike", name: "Feet-up pike push-up" }]),
        X("chinup", "Chin-up", 3, 5, 10, "big", 0,
          ["Palms facing you, shoulder width.", "Chest to the bar, squeeze the biceps at the top.", "Lower all the way. Bodyweight: 0 in the pounds box."],
          [{ id: "negative-chinup", name: "Slow negative chin-up" }]),
        X("pushup", "Push-up", 3, 12, 25, "big", 0,
          ["Body in one straight line, ribs down.", "Chest to a fist's height off the ground.", "Bodyweight: 0 in the pounds box. Last set: go to two short of failure."],
          [{ id: "archer-pushup", name: "Archer push-up" }]),
        X("hanging-knee-raise", "Hanging knee raise", 3, 10, 15, "small", 0,
          ["No swinging; curl the pelvis up.", "Bodyweight: put 0 in the pounds box."],
          [{ id: "captain-chair", name: "Captain's chair knee raise" }]),
        X("l-sit", "L-sit hold (bars or bench)", 3, 8, 20, "small", 0,
          ["Press down hard, shoulders away from the ears.", "Legs straight out, or tucked if that's too hard.", "Seconds held go in the reps box."],
          [{ id: "tuck-sit", name: "Tuck sit" }]),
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
