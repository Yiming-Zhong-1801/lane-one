import { embedUrl, platformName, watchUrl, type ExerciseVideo } from "./videos";

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

const LONG_PRESS_MS = 600;
const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

/**
 * Calls `onLongPress` when the element is pressed and held, by finger or mouse. Presses
 * that start on a button, link, or video are left alone, and so are scrolls.
 */
export function onLongPress(element: HTMLElement, onLongPress: () => void): void {
  let timer: number | undefined;
  let startX = 0;
  let startY = 0;
  const cancel = (): void => {
    window.clearTimeout(timer);
    timer = undefined;
    element.classList.remove("pressing");
  };
  element.addEventListener("pointerdown", (event) => {
    if (event.target instanceof Element && event.target.closest("button, a, iframe")) return;
    startX = event.clientX;
    startY = event.clientY;
    element.classList.add("pressing");
    timer = window.setTimeout(() => {
      cancel();
      onLongPress();
    }, LONG_PRESS_MS);
  });
  element.addEventListener("pointermove", (event) => {
    const moved = Math.hypot(event.clientX - startX, event.clientY - startY);
    if (timer !== undefined && moved > LONG_PRESS_MOVE_TOLERANCE_PX) cancel();
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) element.addEventListener(type, cancel);
  // A held finger would otherwise open the phone's copy/share menu.
  element.addEventListener("contextmenu", (event) => event.preventDefault());
}

/**
 * A "Watch a video" button and the slot the player appears in. The player is only
 * created when asked for, and removing it stops playback.
 */
export function videoToggle(video: ExerciseVideo): { toggle: HTMLButtonElement; slot: HTMLDivElement } {
  const slot = el("div");
  const toggle = button("lane-info-toggle", "Watch a video", () => {
    const open = slot.childElementCount === 0;
    slot.replaceChildren(...(open ? [videoPlayer(video)] : []));
    toggle.textContent = open ? "Hide video" : "Watch a video";
    toggle.setAttribute("aria-expanded", String(open));
  });
  toggle.setAttribute("aria-expanded", "false");
  return { toggle, slot };
}

function videoPlayer(video: ExerciseVideo): HTMLDivElement {
  const wrap = el("div", "lane-video");
  const frame = el("div", "video-frame");
  const player = el("iframe");
  player.src = embedUrl(video);
  player.title = video.title;
  player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  player.allowFullscreen = true;
  player.referrerPolicy = "strict-origin-when-cross-origin";
  frame.append(player);

  const caption = el("p", "video-caption");
  const link = el("a", undefined, `Open on ${platformName(video)} ↗`);
  link.href = watchUrl(video);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  caption.append(`${video.title} — ${video.channel}. Not playing? `, link);

  wrap.append(frame, caption);
  return wrap;
}
