'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import styles from './landing.module.css';
import { SAVES } from './saves';
import { LAYOUT_QUERIES, type Scene, startScene } from './scene';

/** The further back in time, the wider the letters. */
const MEMORIES = [
  {
    when: 'Last week',
    what: 'The thread you were going to finish.',
    width: '70%',
    from: 0.17,
    to: 0.31,
  },
  {
    when: 'Last spring',
    what: 'The recipe you were going to cook.',
    width: '84%',
    from: 0.34,
    to: 0.48,
  },
  {
    when: 'Two years ago',
    what: 'The skill you were going to learn.',
    width: '98%',
    from: 0.51,
    to: 0.65,
  },
];

/** The landing page's opening. Without WebGL 2 it is just the headline, one screen tall. */
export function Flight({ cta }: { cta: { href: string; label: string } }) {
  const flight = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const found = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const [left, setLeft] = useState(SAVES.length);

  useEffect(() => {
    if (!flight.current || !stage.current || !canvas.current) return;
    if (!column.current || !found.current) return;
    const parts = {
      flight: flight.current,
      stage: stage.current,
      canvas: canvas.current,
      column: column.current,
      found: found.current,
      onLeft: setLeft,
    };
    const start = (intro: boolean) => {
      scene.current = startScene(parts, { intro });
      parts.flight.toggleAttribute('data-still', !scene.current);
    };
    const restart = () => {
      scene.current?.stop();
      setLeft(SAVES.length);
      start(false);
    };
    start(true);
    const layouts = LAYOUT_QUERIES.map((query) => matchMedia(query));
    layouts.forEach((layout) => layout.addEventListener('change', restart));
    return () => {
      layouts.forEach((layout) => layout.removeEventListener('change', restart));
      scene.current?.stop();
    };
  }, []);

  return (
    <section ref={flight} className={styles.flight}>
      <noscript>
        <style>{`.${styles.flight}{height:auto}`}</style>
      </noscript>
      <div ref={stage} className={styles.stage}>
        <canvas ref={canvas} aria-hidden />
        <div ref={column} className={styles.wrap} aria-hidden />

        <div className={`${styles.caption} ${styles.hero}`} data-from="-1" data-to="0.13">
          <h1>
            <span>
              You saved it <br />
              for later.
            </span>{' '}
            <span>
              Later never <br />
              came.
            </span>
          </h1>
          <p>
            Bookmark Captain finds everything you saved, on every app, and puts it in one inbox.
          </p>
          <Link href={cta.href} className={styles.button}>
            {cta.label}
          </Link>
        </div>

        {MEMORIES.map(({ when, what, width, from, to }) => (
          <div key={when} className={styles.caption} data-from={from} data-to={to}>
            <p className={styles.when} style={{ fontStretch: width }}>
              {when}
            </p>
            <p className={styles.what}>{what}</p>
          </div>
        ))}

        <div ref={found} className={styles.found}>
          <div>
            <h2>Here it all is.</h2>
            <p>Everything you saved, in one inbox. Click a card to mark it done.</p>
          </div>
          <div className={styles.actions}>
            <output>{left ? `${left} to go` : 'Your inbox is clear.'}</output>
            <button
              type="button"
              className={`${styles.button} ${styles.quiet}`}
              onClick={() => scene.current?.next()}
            >
              {left ? 'Mark one done' : 'Put them back'}
            </button>
            <Link href={cta.href} className={styles.button}>
              {cta.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
