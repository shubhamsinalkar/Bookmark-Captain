/**
 * The landing page's opening: scrolling flies a camera back through years of saved posts, which
 * then snap together into one tidy inbox wall. Text is ordinary HTML on top; this file moves the
 * cards, fades the captions, and keeps every card clear of the words being read.
 */
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  type CardInstance,
  type CardLayer,
  createCardLayer,
  LENS,
} from './card-layer';
import { seededRandom } from './paint-card';
import { SAVES } from './saves';

/** Where cards are scattered, and where the camera stops among them. */
const PATH_LENGTH = 118;
const PATH_END = 92;
/** How far from the camera the finished wall stands. */
const WALL_DEPTH = 9;

/** Screen sizes at which the composition changes, so the scene has to be built again. */
export const LAYOUT_QUERIES = ['(max-width: 800px)', '(max-width: 1099px)'];

interface Placed {
  /** Across and down the screen, 0 to 1. */
  across: number;
  down: number;
  depth: number;
  roll: number;
  /** Index into `SAVES`. */
  tile: number;
}

/** The first screen is composed by hand around the headline. */
const OPENING_WIDE: Placed[] = [
  { across: 0.09, down: 0.33, depth: 6.2, roll: -0.13, tile: 1 },
  { across: 0.15, down: 0.8, depth: 8.2, roll: 0.1, tile: 6 },
  { across: 0.915, down: 0.3, depth: 7.6, roll: 0.11, tile: 4 },
  { across: 0.87, down: 0.81, depth: 5.8, roll: -0.1, tile: 8 },
  { across: 0.385, down: 0.985, depth: 10.5, roll: -0.07, tile: 13 },
];
const OPENING_SMALL: Placed[] = [
  { across: 0.17, down: 0.95, depth: 6.6, roll: -0.12, tile: 1 },
  { across: 0.84, down: 0.92, depth: 7.6, roll: 0.12, tile: 6 },
];

interface Card {
  x: number;
  y: number;
  z: number;
  tiltX: number;
  tiltY: number;
  roll: number;
  size: number;
  tile: number;
  phase: number;
  opening: Placed | null;
  /** Set for the cards that end up in the inbox wall. */
  wall: WallPlace | null;
}

interface WallPlace {
  /** Position in the wall, counted from the top left; glides when a card before it leaves. */
  slot: number;
  done: boolean;
  /** 0 in the wall, 1 once it has flown off. */
  gone: number;
  /** Where the card is on screen, for clicks. */
  x: number;
  y: number;
}

interface Caption {
  element: HTMLElement;
  /** Scroll progress (0 to 1) between which the caption shows. */
  from: number;
  to: number;
  /** The space its text needs, measured from the middle of the screen. */
  boxes: { halfWidth: number; halfHeight: number; y: number }[];
}

export interface SceneParts {
  /** The tall section that is scrolled through. */
  flight: HTMLElement;
  /** Its sticky, screen-high child. */
  stage: HTMLElement;
  canvas: HTMLCanvasElement;
  /** As wide as the page's column, so the wall lines up with everything below. */
  column: HTMLElement;
  /** The text above the wall. */
  found: HTMLElement;
  /** Told how many cards are left in the wall whenever that changes. */
  onLeft: (left: number) => void;
}

export interface Scene {
  /** Marks the next card done, or puts them all back once the wall is empty. */
  next: () => void;
  stop: () => void;
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const range = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
const ease = (t: number) => t * t * (3 - 2 * t);

function scatterCards(small: boolean): Card[] {
  const random = seededRandom(4242);
  const opening = small ? OPENING_SMALL : OPENING_WIDE;
  const total = small ? 60 : 92;
  const firstLoose = SAVES.length + opening.length;

  return Array.from({ length: total }, (_, i) => {
    const inWall = i < SAVES.length;
    const placed = opening[i - SAVES.length] ?? null;
    const angle = i * 2.39996 + random() * 0.5;
    const radius = 3.6 + random() * (small ? 3.5 : 5.5);
    let z = 17 + ((i - firstLoose) / (total - firstLoose)) * (PATH_LENGTH - 17);
    // The ones that end up in the inbox wait near the end of the flight.
    if (inWall) z = PATH_END + 6 + random() * 16;
    if (placed) z = placed.depth;
    return {
      x: Math.cos(angle) * radius * (small ? 0.7 : 1.4),
      y: Math.sin(angle) * radius * 0.8,
      z,
      // Small tilts only: the cards drift, they don't tumble.
      tiltX: (random() - 0.5) * 0.35,
      tiltY: (random() - 0.5) * 0.6,
      roll: placed ? placed.roll : (random() - 0.5) * 0.34,
      size: placed ? 1.9 : 1.8 + random() * 0.7,
      tile: placed ? placed.tile : i % SAVES.length,
      phase: random() * 7,
      opening: placed,
      wall: inWall ? { slot: i, done: false, gone: 0, x: 0, y: 0 } : null,
    };
  });
}

/** Starts the scene, or returns null (having changed nothing) when it can't be drawn here. */
export function startScene(parts: SceneParts, { intro = true } = {}): Scene | null {
  const { flight, stage, canvas, column, found, onLeft } = parts;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = innerWidth <= 800;
  const columns = small ? 2 : innerWidth < 1100 ? 4 : 5;

  const cards = scatterCards(small);
  const wallCards = cards.flatMap((card) => (card.wall ? [card.wall] : []));

  let layer: CardLayer | null;
  try {
    layer = createCardLayer(canvas, cards.length);
  } catch {
    layer = null;
  }
  if (!layer) return null;

  const captions = Array.from(
    stage.querySelectorAll<HTMLElement>('[data-from]'),
    (element): Caption => ({
      element,
      from: Number(element.dataset.from),
      to: Number(element.dataset.to),
      boxes: [],
    }),
  );
  const listeners = new AbortController();
  const { signal } = listeners;

  /* ---------- layout, measured only when something changes size ---------- */

  let width = 1;
  let height = 1;
  const wall = { cellWidth: 1, cellHeight: 1, top: 0 };

  function measure() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    const density = Math.min(devicePixelRatio, 1.5);
    const [w, h] = [Math.round(width * density), Math.round(height * density)];
    // Setting a canvas size clears it, even to the size it already has.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    for (const caption of captions) {
      caption.boxes = Array.from(caption.element.children, (child) => {
        const element = child as HTMLElement;
        // A paragraph's box spans the column; its words may not. Measure the words.
        const words = document.createRange();
        words.selectNodeContents(element);
        const text = element.matches('a') ? element : words;
        const halfHeight = element.offsetHeight / 2;
        return {
          halfWidth: text.getBoundingClientRect().width / 2 + (small ? 4 : 30),
          halfHeight: halfHeight + (small ? 8 : 22),
          y: element.offsetTop + halfHeight,
        };
      });
    }

    // The gap between cards is 7% of a cell; the last column has none, so edges meet the column's.
    wall.cellWidth = column.offsetWidth / (columns - 0.07);
    wall.cellHeight = wall.cellWidth * (CARD_HEIGHT / CARD_WIDTH);
    const wallWidth = wall.cellWidth * (columns - 0.07);
    const top = Math.max(small ? 76 : 72, height * 0.11);
    found.style.width = `${wallWidth}px`;
    found.style.left = `${(width - wallWidth) / 2}px`;
    found.style.top = `${top}px`;
    wall.top = top + found.offsetHeight + 34;
  }
  measure();
  void document.fonts.ready.then(() => {
    if (!signal.aborted) measure();
  });
  const resizes = new ResizeObserver(measure);
  resizes.observe(stage);
  resizes.observe(found);

  /* ---------- pointer and actions ---------- */

  const pointer = { x: -1, y: -1, driftX: 0, driftY: 0 };
  let formed = 0;

  addEventListener(
    'pointermove',
    (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    },
    { signal, passive: true },
  );

  function cardUnderPointer(): WallPlace | undefined {
    if (formed < 0.97) return undefined;
    return wallCards.find(
      (place) =>
        !place.done &&
        Math.abs(pointer.x - place.x) < wall.cellWidth / 2 &&
        Math.abs(pointer.y - place.y) < wall.cellHeight / 2,
    );
  }

  const report = () => onLeft(wallCards.filter((place) => !place.done).length);

  stage.addEventListener(
    'click',
    (event) => {
      if (event.target instanceof Element && event.target.closest('a, button')) return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      const place = cardUnderPointer();
      if (!place) return;
      place.done = true;
      report();
    },
    { signal },
  );

  /* ---------- one frame ---------- */

  let progress = 0;
  let entered = reduced || !intro ? 1 : 0;

  function frame(seconds: number, delta: number) {
    /** How far to move toward a target this frame; reduced motion goes straight there. */
    const toward = (speed: number) => (reduced ? 1 : 1 - Math.exp(-delta * speed));

    const scrolled = -flight.getBoundingClientRect().top / (flight.offsetHeight - height);
    progress = mix(progress, clamp(scrolled), toward(6));
    entered = Math.min(1, entered + delta / 2.4);
    if (pointer.x >= 0) {
      pointer.driftX = mix(pointer.driftX, pointer.x / width - 0.5, toward(6) * 0.5);
      pointer.driftY = mix(pointer.driftY, pointer.y / height - 0.5, toward(6) * 0.5);
    }

    let reading: { caption: Caption; shown: number } | null = null;
    for (const caption of captions) {
      const { element, from, to } = caption;
      const shown =
        ease(range(progress, from, from + 0.035)) * (1 - ease(range(progress, to - 0.035, to)));
      if (shown > (reading?.shown ?? 0)) reading = { caption, shown };
      element.style.opacity = String(shown);
      element.style.visibility = shown > 0.01 ? 'visible' : 'hidden';
      const through = range(progress, Math.max(0, from), to);
      element.style.transform = reduced ? '' : `scale(${0.97 + through * 0.06})`;
    }

    formed = range(progress, 0.68, 0.88);
    const foundShown = ease(range(progress, 0.82, 0.9));
    found.style.opacity = String(foundShown);
    found.style.visibility = foundShown > 0.01 ? 'visible' : 'hidden';
    stage.style.setProperty('--wall', String(ease(range(progress, 0.8, 0.88))));
    const hovered = cardUnderPointer();
    stage.style.cursor = hovered ? 'pointer' : '';

    const camera = PATH_END * range(progress, 0, 0.72) - 14 * Math.pow(1 - entered, 4);
    const loose = 1 - ease(formed);
    // Pixels per unit of 3D space at a given distance.
    const scaleAt = (depth: number) => (LENS * height) / 2 / depth;
    const wallScale = scaleAt(WALL_DEPTH);
    const wallSize = (wall.cellWidth * 0.93) / wallScale / CARD_WIDTH;

    let slot = 0;
    const visible: CardInstance[] = [];
    for (const card of cards) {
      const place = card.wall;
      if (place) {
        if (!place.done) place.slot = mix(place.slot, slot++, toward(8));
        place.gone = mix(place.gone, place.done ? 1 : 0, toward(4));
      }
      if (card.opening) {
        // Pinned to the screen's proportions, so the composition holds on any size.
        card.x = ((card.opening.across - 0.5) * width) / scaleAt(card.opening.depth);
        card.y = ((card.opening.down - 0.5) * height) / scaleAt(card.opening.depth);
      }

      const sway = reduced ? 0 : Math.sin(seconds * 0.5 + card.phase);
      let x = card.x - pointer.driftX * 1.5 * loose;
      let y = card.y + sway * 0.12 - pointer.driftY * 1.1 * loose;
      let depth = card.z - camera;
      let tiltX = card.tiltX + sway * 0.06;
      let tiltY = card.tiltY + (reduced ? 0 : Math.cos(seconds * 0.4 + card.phase) * 0.08);
      let roll = card.roll;
      let size = card.size;
      let light = clamp(1.12 - depth / 40);
      // Out of focus when very close or far away.
      let blur = clamp(depth < 3.2 ? (3.2 - depth) * 2.2 : (depth - 13) * 0.11, 0, 5);

      if (place) {
        // Snap in one after another, from the first row down.
        const settled = ease(range(formed, place.slot * 0.022, 0.62 + place.slot * 0.022));
        const columnAt = place.slot % columns;
        const row = Math.floor(Math.floor(place.slot) / columns);
        place.x = width / 2 + (columnAt - (columns - 1) / 2) * wall.cellWidth;
        place.y = wall.top + (row + 0.5) * wall.cellHeight;
        const { gone } = place;
        const lifted = hovered === place;
        x = mix(x, (place.x - width / 2) / wallScale + gone * 9, settled);
        y = mix(y, (place.y - height / 2) / wallScale - gone * 2.5, settled);
        depth = mix(depth, WALL_DEPTH - gone * 4 - (lifted ? 0.7 : 0), settled);
        tiltX = mix(tiltX, lifted ? -pointer.driftY * 0.3 : 0, settled);
        tiltY = mix(tiltY, gone * 1.4, settled);
        roll = mix(roll, gone * 0.7, settled);
        size = mix(size, wallSize, settled);
        light = mix(light, 1 - clamp(gone * 1.5 - 0.5), settled);
        blur *= 1 - settled;
      } else {
        light *= loose * clamp((depth - 0.25) / 0.9);
      }
      if (depth < 0.25) continue;

      if (reading) {
        // Fade out before touching the words being read.
        const scale = scaleAt(depth);
        const half = size * scale * 0.52;
        const gap = Math.min(
          ...reading.caption.boxes.map((box) =>
            Math.hypot(
              Math.max(0, Math.abs(x * scale) - box.halfWidth - half * CARD_WIDTH),
              Math.max(0, Math.abs(y * scale + height / 2 - box.y) - box.halfHeight - half),
            ),
          ),
        );
        light *= 1 - reading.shown * (1 - ease(clamp(gap / (small ? 24 : 50))));
      }
      if (light <= 0.01) continue;
      visible.push({ x, y, depth, tiltX, tiltY, roll, size, tile: card.tile, light, blur });
    }
    visible.sort((a, b) => b.depth - a.depth);
    layer?.draw(visible, width, height);
  }

  /* ---------- run only while on screen ---------- */

  let request = 0;
  let last = 0;
  const tick = (time: number) => {
    // After a pause (tab hidden, scrolled away) carry on rather than jump.
    const delta = Math.min(0.05, (time - last) / 1000);
    last = time;
    frame(time / 1000, delta);
    request = requestAnimationFrame(tick);
  };
  const onScreen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(request);
    if (entry?.isIntersecting) request = requestAnimationFrame(tick);
  });
  onScreen.observe(stage);

  // Phones may take the graphics memory back while the tab is in the background.
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault(), { signal });
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      layer = createCardLayer(canvas, cards.length);
    },
    { signal },
  );

  return {
    next() {
      const place = wallCards.find(({ done }) => !done);
      if (place) place.done = true;
      else for (const each of wallCards) each.done = false;
      report();
    },
    stop() {
      cancelAnimationFrame(request);
      onScreen.disconnect();
      resizes.disconnect();
      listeners.abort();
      layer?.dispose();
    },
  };
}
