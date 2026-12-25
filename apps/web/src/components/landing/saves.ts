import type { KnownPlatform } from '@bc/shared';
import type { Artwork } from './paint-card';

/** A made-up saved post, shown on the landing and sign-in pages. */
export interface Save {
  id: number;
  platform: KnownPlatform;
  by: string;
  title: string;
  art: Artwork;
  /** The cover's main colour, 0–359. */
  hue: number;
}

const ROWS: [KnownPlatform, string, string, Artwork, number][] = [
  ['x', '@dbweekly', 'How we cut our Postgres p99 from 800 ms to 40 ms', 'code', 212],
  ['instagram', '@pastaathome', 'Five-minute tomato sauce', 'plate', 12],
  ['youtube', 'Interface Notes', 'Typography for interfaces, in twenty minutes', 'type', 45],
  ['reddit', 'r/balconygardening', 'My balcony after one summer', 'plant', 130],
  ['substack', 'Keeper of the Light', 'Letters from a lighthouse', 'sea', 205],
  ['browser', 'developer.mozilla.org', 'CSS container queries', 'boxes', 228],
  ['youtube', 'Slow Rails', 'Kyoto by night train', 'night', 262],
  ['linkedin', 'Mara Lindqvist', 'What I ask in every design interview', 'arcs', 200],
  ['instagram', '@oakandnail', 'A cabin made from one fallen oak', 'cabin', 28],
  ['reddit', 'r/vscode', 'Which VS Code setting could you not live without?', 'code', 255],
  ['browser', 'mechanicalthings.example', 'How a mechanical watch works', 'gears', 40],
  ['x', '@tinyshells', 'Ten shell commands I use every day', 'code', 160],
  ['substack', 'Slow Pages', 'The case for reading slowly', 'hills', 18],
  ['youtube', 'Weekend Skills', 'Learn to juggle in a weekend', 'balls', 330],
  ['linkedin', 'Jonas Okafor', 'How we halved our meetings', 'chart', 190],
];

export const SAVES: Save[] = ROWS.map(([platform, by, title, art, hue], id) => ({
  id,
  platform,
  by,
  title,
  art,
  hue,
}));

/** `SAVES` are looked up by fixed ids; a missing one is a typo worth failing on. */
export function saveById(id: number): Save {
  const save = SAVES[id];
  if (!save) throw new Error(`No sample save ${id}`);
  return save;
}
