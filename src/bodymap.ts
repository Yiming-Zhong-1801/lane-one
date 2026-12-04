import { el } from "./dom";
import type { Muscle } from "./exercises";

export const MUSCLE_LABEL: Record<Muscle, string> = {
  shoulders: "shoulders",
  chest: "chest",
  arms: "arms",
  core: "abs",
  obliques: "side abs",
  lowerback: "lower back",
  glutes: "glutes",
  quads: "front of thighs",
  hamstrings: "back of thighs",
  calves: "calves",
  heart: "heart and lungs",
};

export type BodyView = "front" | "back";

/** One shape in the simplified body drawing. `muscle` is null for parts that never light up. */
export type BodyRegion = {
  view: BodyView;
  muscle: Muscle | null;
  tag: "rect" | "ellipse" | "circle" | "path";
  attrs: Record<string, number | string>;
};

/** Each figure is drawn in a 100 × 190 box, centered on x = 50. */
const FIGURE_WIDTH = 100;
const FIGURE_HEIGHT = 190;

function rect(view: BodyView, muscle: Muscle | null, x: number, y: number, width: number, height: number, rx: number) {
  return { view, muscle, tag: "rect", attrs: { x, y, width, height, rx } } satisfies BodyRegion;
}

/** The same rectangle on the left and right side of the body. */
function rectPair(view: BodyView, muscle: Muscle | null, x: number, y: number, width: number, height: number, rx: number) {
  return [
    rect(view, muscle, x, y, width, height, rx),
    rect(view, muscle, FIGURE_WIDTH - x - width, y, width, height, rx),
  ];
}

/** Head, neck, forearms, hands, hips and feet: the same on both views and never highlighted. */
function frame(view: BodyView): BodyRegion[] {
  return [
    { view, muscle: null, tag: "circle", attrs: { cx: 50, cy: 15, r: 11 } },
    rect(view, null, 45, 25, 10, 8, 2),
    ...rectPair(view, null, 17, 72, 8, 22, 4),
    { view, muscle: null, tag: "circle", attrs: { cx: 21, cy: 98, r: 4 } },
    { view, muscle: null, tag: "circle", attrs: { cx: 79, cy: 98, r: 4 } },
    ...rectPair(view, null, 36, 172, 11, 6, 3),
  ];
}

export const BODY_REGIONS: BodyRegion[] = [
  ...frame("front"),
  { view: "front", muscle: "shoulders", tag: "ellipse", attrs: { cx: 29, cy: 40, rx: 8, ry: 7 } },
  { view: "front", muscle: "shoulders", tag: "ellipse", attrs: { cx: 71, cy: 40, rx: 8, ry: 7 } },
  ...rectPair("front", "chest", 34, 35, 15, 18, 4),
  ...rectPair("front", "arms", 19, 47, 9, 23, 4),
  rect("front", "core", 40, 56, 20, 30, 4),
  ...rectPair("front", "obliques", 33, 56, 6, 30, 3),
  rect("front", null, 33, 88, 34, 9, 4),
  ...rectPair("front", "quads", 34, 99, 14, 38, 6),
  ...rectPair("front", null, 36, 139, 11, 32, 5),
  // Drawn last so it sits on top of the chest.
  { view: "front", muscle: "heart", tag: "path", attrs: { d: "M57 52 L51.5 46.5 A3.2 3.2 0 1 1 57 42.5 A3.2 3.2 0 1 1 62.5 46.5 Z" } },

  ...frame("back"),
  { view: "back", muscle: "shoulders", tag: "ellipse", attrs: { cx: 29, cy: 40, rx: 8, ry: 7 } },
  { view: "back", muscle: "shoulders", tag: "ellipse", attrs: { cx: 71, cy: 40, rx: 8, ry: 7 } },
  rect("back", null, 34, 35, 32, 19, 4),
  ...rectPair("back", "arms", 19, 47, 9, 23, 4),
  rect("back", "lowerback", 40, 56, 20, 30, 4),
  ...rectPair("back", null, 33, 56, 6, 30, 3),
  ...rectPair("back", "glutes", 34, 88, 15, 15, 6),
  ...rectPair("back", "hamstrings", 34, 105, 14, 32, 6),
  ...rectPair("back", "calves", 36, 139, 11, 32, 5),
];

/** The muscles as words, for the caption under the drawing: "chest, shoulders and arms". */
export function musclesText(muscles: Muscle[]): string {
  const names = muscles.map((muscle) => MUSCLE_LABEL[muscle]);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * Muscles a user can mark as sore, in head-to-toe order. Heart and lungs aren't something that
 * gets sore, so they are left out.
 */
export const SORE_MUSCLES: Muscle[] = [
  "shoulders",
  "chest",
  "arms",
  "core",
  "obliques",
  "lowerback",
  "glutes",
  "quads",
  "hamstrings",
  "calves",
];

/** Adds the muscle if it isn't in the list, removes it if it is; keeps head-to-toe order. */
export function toggleMuscle(muscles: Muscle[], muscle: Muscle): Muscle[] {
  const next = muscles.includes(muscle) ? muscles.filter((other) => other !== muscle) : [...muscles, muscle];
  return SORE_MUSCLES.filter((candidate) => next.includes(candidate));
}

/** Keeps only real sore-able muscles, in case saved data was damaged. */
export function validSoreMuscles(saved: unknown): Muscle[] {
  if (!Array.isArray(saved)) return [];
  return SORE_MUSCLES.filter((muscle) => saved.includes(muscle));
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * The front and back body drawing with `lit` muscles filled in (with `litClass`). With `onTap`,
 * each sore-able muscle can be tapped, or reached with Tab and pressed with Enter or Space.
 */
function bodyFigure(lit: Muscle[], litClass: string, onTap?: (muscle: Muscle) => void): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${FIGURE_WIDTH * 2 + 20} ${FIGURE_HEIGHT}`);
  if (!onTap) svg.setAttribute("aria-hidden", "true");

  (["front", "back"] as const).forEach((view, index) => {
    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("transform", `translate(${index * (FIGURE_WIDTH + 20)} 0)`);
    for (const region of BODY_REGIONS.filter((candidate) => candidate.view === view)) {
      const shape = document.createElementNS(SVG_NS, region.tag);
      for (const [name, value] of Object.entries(region.attrs)) shape.setAttribute(name, String(value));
      const { muscle } = region;
      const isLit = muscle !== null && lit.includes(muscle);
      const classes = [isLit ? litClass : "bodymap-off"];
      if (onTap && muscle !== null && SORE_MUSCLES.includes(muscle)) {
        classes.push("bodymap-tap");
        shape.setAttribute("role", "button");
        shape.setAttribute("tabindex", "0");
        shape.setAttribute("aria-label", `${MUSCLE_LABEL[muscle]} (${view})`);
        shape.setAttribute("aria-pressed", String(isLit));
        shape.dataset.muscle = muscle;
        shape.addEventListener("click", () => onTap(muscle));
        shape.addEventListener("keydown", (event) => {
          if (!(event instanceof KeyboardEvent) || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          onTap(muscle);
        });
      }
      shape.setAttribute("class", classes.join(" "));
      group.append(shape);
    }
    const label = document.createElementNS(SVG_NS, "text");
    label.setAttribute("x", "50");
    label.setAttribute("y", String(FIGURE_HEIGHT - 2));
    label.setAttribute("class", "bodymap-label");
    label.textContent = view === "front" ? "Front" : "Back";
    group.append(label);
    svg.append(group);
  });
  return svg;
}

/** A front and back outline of a body with the given muscles filled in, and a caption naming them. */
export function bodyMap(muscles: Muscle[]): HTMLElement {
  const figure = el("figure", "bodymap");
  const caption = el("figcaption", "bodymap-caption");
  caption.append(el("b", undefined, "Working: "), musclesText(muscles));
  figure.append(bodyFigure(muscles, "bodymap-on"), caption);
  return figure;
}

/**
 * A body figure the user taps to mark where they feel sore. Small areas are hard to hit on a
 * phone, so every muscle also has a named button below the drawing; both stay in step.
 */
export function soreMusclePicker(initial: Muscle[], onChange: (muscles: Muscle[]) => void): HTMLElement {
  const picker = el("figure", "bodymap sorepicker");
  let sore = validSoreMuscles(initial);

  const caption = el("figcaption", "bodymap-caption");
  caption.setAttribute("aria-live", "polite");
  const names = el("div", "sorepicker-names");
  for (const muscle of SORE_MUSCLES) {
    const name = el("button", "sorepicker-name", MUSCLE_LABEL[muscle]);
    name.type = "button";
    name.dataset.muscle = muscle;
    name.addEventListener("click", () => tap(muscle));
    names.append(name);
  }
  picker.append(bodyFigure(sore, "bodymap-sore", tap), caption, names);

  /** Updates the drawing, the buttons, and the caption in place, so keyboard focus stays put. */
  function show(): void {
    for (const part of picker.querySelectorAll<Element>("[data-muscle]")) {
      const isSore = sore.includes(part.getAttribute("data-muscle") as Muscle);
      part.setAttribute("aria-pressed", String(isSore));
      if (part instanceof HTMLButtonElement) {
        part.classList.toggle("active", isSore);
      } else {
        part.classList.toggle("bodymap-sore", isSore);
        part.classList.toggle("bodymap-off", !isSore);
      }
    }
    caption.replaceChildren();
    if (sore.length) caption.append(el("b", undefined, "Sore: "), musclesText(sore));
    else caption.append("Nothing marked sore.");
  }

  function tap(muscle: Muscle): void {
    sore = toggleMuscle(sore, muscle);
    onChange(sore);
    show();
  }

  show();
  return picker;
}
