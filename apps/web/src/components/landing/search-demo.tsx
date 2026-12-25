'use client';

import { useEffect, useRef, useState } from 'react';
import { PlatformLogo } from '@/components/ui/platform-logo';
import styles from './landing.module.css';
import { saveById } from './saves';

const IDEAS = [
  { query: 'speed up my database', save: saveById(0) },
  { query: 'something quick for dinner', save: saveById(1) },
  { query: 'have fewer calls at work', save: saveById(14) },
] as const;

const KEYSTROKE_MS = 28;

/** Search by meaning, as something to try: pick an idea, watch it typed, see the save it finds. */
export function SearchDemo() {
  const [idea, setIdea] = useState<(typeof IDEAS)[number]>(IDEAS[0]);
  const [typed, setTyped] = useState<number>(IDEAS[0].query.length);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(timer.current), []);

  function search(next: (typeof IDEAS)[number]) {
    clearInterval(timer.current);
    setIdea(next);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTyped(next.query.length);
      return;
    }
    setTyped(0);
    let count = 0;
    timer.current = setInterval(() => {
      count += 1;
      setTyped(count);
      if (count >= next.query.length) clearInterval(timer.current);
    }, KEYSTROKE_MS);
  }

  const found = typed >= idea.query.length;
  return (
    <div>
      <p className={styles.query} aria-hidden>
        <span>{idea.query.slice(0, typed)}</span>
      </p>
      <div className={`${styles.sheet} ${styles.result}`} data-found={found} aria-live="polite">
        {found && (
          <>
            <PlatformLogo platform={idea.save.platform} size={44} />
            <p>
              <b>{idea.save.title}</b>
              <small>{idea.save.by}</small>
            </p>
          </>
        )}
      </div>
      <p className={styles.tryLabel}>Try another idea</p>
      <div className={styles.ideas}>
        {IDEAS.map((option) => (
          <button
            key={option.query}
            type="button"
            aria-pressed={option === idea}
            onClick={() => search(option)}
          >
            {option.query}
          </button>
        ))}
      </div>
    </div>
  );
}
