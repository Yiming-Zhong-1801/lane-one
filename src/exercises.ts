import type { ExerciseVideo } from "./videos";

export type ExerciseCategory = "warm" | "strength" | "core" | "cardio";

/** The body parts the workout body map can highlight. */
export type Muscle =
  | "shoulders"
  | "chest"
  | "arms"
  | "core"
  | "obliques"
  | "lowerback"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "calves"
  | "heart";

export type Exercise = {
  name: string;
  measure: "reps" | "time";
  /** Reps, or seconds for timed exercises, at the middle difficulty level. */
  base: number;
  category: ExerciseCategory;
  cue: string;
  mistake: string;
  target: string;
  /** What the body map lights up during this exercise, most-worked first. */
  muscles: Muscle[];
  /** Chosen for clear beginner form; checked to exist and to allow playing inside other sites. */
  video: ExerciseVideo;
};

function youtube(id: string, title: string, channel: string): ExerciseVideo {
  return { platform: "youtube", id, title, channel };
}

export type Goal = "weightloss" | "muscle" | "endurance" | "general" | "balanced" | "aerobic";

/** "aerobic": one longer activity of the user's choice, such as a swim; see activities.ts. */
export type DayType = "full-a" | "full-b" | "cardio" | "core-mobility" | "aerobic" | "rest";

export const EXERCISES = {
  warmup: {
    name: "Marching warm-up",
    measure: "time",
    base: 60,
    category: "warm",
    cue: "March in place, swinging your arms, until your breathing picks up a little.",
    mistake: "Rushing straight into the workout cold raises injury risk — give this the full time.",
    target: "Whole body, raises heart rate",
    muscles: ["heart", "quads"],
    video: youtube("u1gmWFvEluM", "Marching in Place Demonstrated by a Physical Therapist", "Margaret Martin, Physical Therapist"),
  },
  squat: {
    name: "Bodyweight squat",
    measure: "reps",
    base: 10,
    category: "strength",
    cue: "Feet shoulder-width apart, sit your hips back like sitting into a chair, chest up, knees tracking over your toes.",
    mistake: "Letting the knees cave inward — keep them pushed out in line with your feet.",
    target: "Legs, glutes",
    muscles: ["quads", "glutes", "hamstrings"],
    video: youtube("ZLJBfYF_oO0", "Bodyweight Squat: How To (3 steps to proper form)", "Born Fitness"),
  },
  inclinepush: {
    name: "Incline push-up",
    measure: "reps",
    base: 8,
    category: "strength",
    cue: "Hands on a sturdy table, counter, or wall — the higher the surface, the easier. Lower your chest toward it, then push back up.",
    mistake: "Letting the hips sag — keep a straight line from head to heels.",
    target: "Chest, shoulders, arms",
    muscles: ["chest", "shoulders", "arms"],
    video: youtube("Gvm5Q29UHbk", "How to do an Incline Push-Up", "National Academy of Sports Medicine (NASM)"),
  },
  glutebridge: {
    name: "Glute bridge",
    measure: "reps",
    base: 10,
    category: "strength",
    cue: "Lie on your back, knees bent, feet flat. Squeeze your glutes and lift your hips until your body forms a straight line knee-to-shoulder.",
    mistake: "Arching the lower back instead of squeezing the glutes to lift.",
    target: "Glutes, lower back",
    muscles: ["glutes", "hamstrings", "lowerback"],
    video: youtube("Q_Bpj91Yiis", "Glute Bridge Exercise - The correct way of doing it", "PostureFlow"),
  },
  plank: {
    name: "Plank hold",
    measure: "time",
    base: 20,
    category: "core",
    cue: "Forearms on the floor, body in a straight line from head to heels, core braced like you're about to be tapped in the stomach.",
    mistake: "Letting the hips pike up or sag down — aim for a flat line.",
    target: "Core",
    muscles: ["core", "shoulders"],
    video: youtube("6LqqeBtFn9M", "How to do the perfect PLANK: technique and common mistakes", "Get Exercise Confident"),
  },
  birddog: {
    name: "Bird dog",
    measure: "reps",
    base: 8,
    category: "core",
    cue: "On hands and knees, extend one arm and the opposite leg until straight, hold a beat, return, then switch sides. One rep = both sides.",
    mistake: "Rushing the movement — control matters more than speed here.",
    target: "Core, balance",
    muscles: ["core", "lowerback", "glutes"],
    video: youtube("ZdAHe9_HeEw", "How to do a Bird Dog | Proper Form & Technique", "National Academy of Sports Medicine (NASM)"),
  },
  lunge: {
    name: "Stationary lunge",
    measure: "reps",
    base: 8,
    category: "strength",
    cue: "Step one leg back, lower until both knees are near 90°, then push back up. One rep = both legs.",
    mistake: "Letting the front knee travel far past the toes — keep the shin close to vertical.",
    target: "Legs, glutes, balance",
    muscles: ["quads", "glutes", "hamstrings"],
    video: youtube("SGHnCftrZkA", "Beginner's Guide: Split Squat", "SilverSneakers"),
  },
  wallsit: {
    name: "Wall sit",
    measure: "time",
    base: 20,
    category: "strength",
    cue: "Back flat against a wall, slide down until your knees are near 90°, and hold.",
    mistake: "Letting the knees drift past the toes — walk the feet out a little further from the wall.",
    target: "Legs",
    muscles: ["quads", "glutes"],
    video: youtube("JaZNYM3zAP0", "How To Do a Wall Sit | The Right Way", "Well+Good"),
  },
  stepup: {
    name: "Step-up",
    measure: "reps",
    base: 8,
    category: "strength",
    cue: "Using a sturdy step or the bottom stair, step fully up with one leg, then bring the other up to meet it, and step back down. One rep = both legs.",
    mistake: "Pushing off the bottom foot instead of driving through the top leg.",
    target: "Legs, balance",
    muscles: ["quads", "glutes", "calves"],
    video: youtube("WCFCdxzFBa4", "How to do the STEP UP: technique and common mistakes", "Get Exercise Confident"),
  },
  deadbug: {
    name: "Dead bug",
    measure: "reps",
    base: 8,
    category: "core",
    cue: "Lie on your back, arms up, knees bent at 90°. Slowly lower one arm and the opposite leg toward the floor without arching your back, then return. One rep = both sides.",
    mistake: "Letting the lower back lift off the floor — keep it pressed down the whole time.",
    target: "Core",
    muscles: ["core"],
    video: youtube("bxn9FBrt4-A", "How to do a Dead Bug | Proper Form & Technique", "National Academy of Sports Medicine (NASM)"),
  },
  sideplank: {
    name: "Side plank (knees down)",
    measure: "time",
    base: 15,
    category: "core",
    cue: "Lie on your side, prop up on one forearm, knees bent for support, lift your hips into a straight line. Do both sides.",
    mistake: "Letting the hips drop toward the floor — keep them lifted.",
    target: "Core, obliques",
    muscles: ["obliques", "core", "shoulders"],
    video: youtube("s8Hh8UI0l_Q", "Exercise Tutorial: Side Plank Knees Bent", "Travis Tarrant"),
  },
  jumpingjack: {
    name: "Jumping jack",
    measure: "time",
    base: 30,
    category: "cardio",
    cue: "Jump your feet out while raising your arms overhead, then back to start. Keep a steady rhythm.",
    mistake: "Landing stiff-legged — keep a soft bend in the knees.",
    target: "Full body, heart rate",
    muscles: ["heart", "shoulders", "calves"],
    video: youtube("nGaXj3kkmrU", "How to Do Jumping Jacks Properly [Exercise At Home]", "Babylon"),
  },
  highknees: {
    name: "High knees",
    measure: "time",
    base: 30,
    category: "cardio",
    cue: "Jog in place, driving your knees up toward hip height, pumping your arms.",
    mistake: "Leaning back — stay tall through the torso.",
    target: "Legs, heart rate",
    muscles: ["heart", "quads", "calves"],
    video: youtube("OpN2Y712k6Y", "High Knees - Step-by-Step Guide", "Level Up Fitness"),
  },
  marching: {
    name: "Low-impact march",
    measure: "time",
    base: 30,
    category: "cardio",
    cue: "A gentler stand-in for high knees — march in place at a brisk pace, driving the knees up without jumping.",
    mistake: "Letting the pace drift too slow to feel like effort.",
    target: "Legs, heart rate (joint-friendly)",
    muscles: ["heart", "quads"],
    video: youtube("-aQbL65YHR0", "How To Do High Knee March | Exercise Demo", "OriGym"),
  },
  buttkicks: {
    name: "Butt kicks",
    measure: "time",
    base: 30,
    category: "cardio",
    cue: "Jog in place, kicking your heels back toward your glutes.",
    mistake: "Barely lifting the heels — aim to actually tap toward the glutes.",
    target: "Hamstrings, heart rate",
    muscles: ["heart", "hamstrings", "calves"],
    video: youtube("WPnTxdH6kPk", "How To Do Butt Kicks | Exercise Demo", "OriGym"),
  },
  steptouch: {
    name: "Step-touch",
    measure: "time",
    base: 30,
    category: "cardio",
    cue: "Step side to side, tapping your foot down each time, swinging your arms — a lower-impact cardio option.",
    mistake: "Keeping the movement too small to raise your heart rate.",
    target: "Heart rate (joint-friendly)",
    muscles: ["heart", "calves"],
    video: youtube("8oTjg7ZXJok", "Step Touch Cardio: Easy Beginner Workout Guide", "Health·WHYS"),
  },
  cooldown: {
    name: "Cool-down stretch",
    measure: "time",
    base: 90,
    category: "warm",
    cue: "Gently stretch whatever feels tightest — quads, hamstrings, chest, shoulders. Hold each stretch 20–30 seconds and breathe.",
    mistake: "Bouncing in the stretch — ease in and hold still instead.",
    target: "Whatever worked hardest today",
    muscles: ["quads", "hamstrings", "chest", "shoulders"],
    video: youtube("SbURodJWeMM", "5 MIN FULL BODY STRETCH & COOL DOWN", "MadFit"),
  },
} satisfies Record<string, Exercise>;

export type ExerciseId = keyof typeof EXERCISES;

export const DAY_TYPE_EXERCISES: Record<DayType, ExerciseId[]> = {
  "full-a": ["warmup", "squat", "inclinepush", "glutebridge", "plank", "birddog", "cooldown"],
  "full-b": ["warmup", "lunge", "wallsit", "stepup", "deadbug", "sideplank", "cooldown"],
  cardio: ["warmup", "jumpingjack", "highknees", "marching", "buttkicks", "steptouch", "cooldown"],
  "core-mobility": ["warmup", "plank", "deadbug", "birddog", "sideplank", "cooldown"],
  aerobic: [],
  rest: [],
};

/**
 * Similar exercises of the same category that work the same area, in the order they are
 * offered when a user swaps one out. Exercises left out have no good substitute here.
 */
export const EXERCISE_ALTERNATIVES: Partial<Record<ExerciseId, ExerciseId[]>> = {
  squat: ["lunge", "wallsit", "stepup"],
  lunge: ["squat", "stepup", "wallsit"],
  wallsit: ["squat", "lunge"],
  stepup: ["lunge", "squat"],
  glutebridge: ["stepup", "lunge"],
  plank: ["deadbug", "birddog", "sideplank"],
  birddog: ["deadbug", "plank"],
  deadbug: ["birddog", "plank"],
  sideplank: ["plank", "deadbug"],
  jumpingjack: ["steptouch", "marching"],
  highknees: ["marching", "buttkicks"],
  marching: ["steptouch", "highknees"],
  buttkicks: ["highknees", "steptouch"],
  steptouch: ["marching", "jumpingjack"],
};

export const DAY_TYPE_LABEL: Record<DayType, string> = {
  "full-a": "Full body A",
  "full-b": "Full body B",
  cardio: "Cardio circuit",
  "core-mobility": "Core & mobility",
  aerobic: "Aerobic session",
  rest: "Rest day",
};

/** How demanding each day type is, used to pick which day to swap for rest on a tough week. */
export const DAY_TYPE_INTENSITY: Record<DayType, number> = {
  "full-a": 2,
  "full-b": 2,
  cardio: 2,
  "core-mobility": 1,
  aerobic: 2,
  rest: 0,
};

export const GOAL_PATTERNS: Record<Goal, DayType[]> = {
  weightloss: ["cardio", "full-a", "cardio", "full-b", "cardio", "core-mobility"],
  muscle: ["full-a", "full-b", "full-a", "full-b", "core-mobility"],
  endurance: ["cardio", "core-mobility", "cardio", "full-a", "cardio"],
  general: ["full-a", "cardio", "full-b", "core-mobility", "cardio"],
  balanced: ["full-a", "aerobic", "full-b", "aerobic", "core-mobility", "aerobic"],
  aerobic: ["aerobic"],
};

export const GOAL_LABEL: Record<Goal, string> = {
  weightloss: "Lose weight",
  muscle: "Build strength",
  endurance: "Build endurance",
  general: "General fitness",
  balanced: "Strength + aerobic",
  aerobic: "Aerobic only",
};
