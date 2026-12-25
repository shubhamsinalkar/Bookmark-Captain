import { type Platform, platformLabel } from '@bc/shared';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Flight } from '@/components/landing/flight';
import styles from '@/components/landing/landing.module.css';
import { SearchDemo } from '@/components/landing/search-demo';
import { Wordmark } from '@/components/ui/brand';
import { PlatformLogo } from '@/components/ui/platform-logo';
import { getCurrentUser } from '@/lib/api/server';

export const metadata: Metadata = {
  title: { absolute: 'Bookmark Captain: every post you saved, in one inbox' },
};

export const viewport: Viewport = { themeColor: '#06040d' };

const SOURCES: { platform: Platform; label?: string; body: string }[] = [
  {
    platform: 'browser',
    label: 'Browser bookmarks',
    body: 'Every bookmark you add, edit or remove in Chrome.',
  },
  { platform: 'x', body: 'Your bookmarks, then each new one within seconds.' },
  { platform: 'instagram', body: 'Saved posts and reels.' },
  { platform: 'youtube', body: 'Your Watch later playlist.' },
  { platform: 'reddit', body: 'Saved posts and comments.' },
  { platform: 'linkedin', body: 'Posts you saved to read later.' },
  { platform: 'substack', body: 'Saved articles and notes.' },
  {
    platform: 'manual',
    label: 'Any other site',
    body: 'Open the page that lists your saves and click Sync this list.',
  },
];

const KEYS = [
  ['J', 'Next'],
  ['E', 'Done'],
  ['S', 'Snooze'],
  ['A', 'Archive'],
  ['Z', 'Undo'],
];

export default async function LandingPage() {
  // A marketing page must render even when the API is down; treat that as signed out.
  const user = await getCurrentUser().catch(() => null);
  const cta = user
    ? { href: '/inbox', label: 'Open your inbox' }
    : { href: '/login', label: 'Start your inbox' };

  return (
    <div className={styles.page} data-theme="dark" data-night>
      <header className={styles.header}>
        <div className={styles.wrap}>
          <Wordmark href="/" />
          <nav>
            <a href="#sources">What it collects</a>
            <Link href={cta.href}>{user ? 'Open inbox' : 'Sign in'}</Link>
          </nav>
        </div>
      </header>

      <main>
        <Flight cta={cta} />

        <section id="sources" className={styles.sources}>
          <div className={styles.wrap}>
            <h2>
              It looks everywhere
              <br />
              you hit save
            </h2>
            <ul>
              {SOURCES.map(({ platform, label, body }) => (
                <li key={platform}>
                  <PlatformLogo platform={platform} size={64} />
                  <h3>{label ?? platformLabel(platform)}</h3>
                  <p>{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={styles.proof}>
          <div className={styles.wrap}>
            <h2>
              This time,
              <br />
              you&apos;ll find it again
            </h2>
            <div className={styles.row}>
              <div>
                <h3>Search by what you remember</h3>
                <p>You don&apos;t need the title. Describe the idea and the right save comes up.</p>
              </div>
              <SearchDemo />
            </div>
            <div className={styles.row}>
              <div>
                <h3>Know what&apos;s inside first</h3>
                <p>Each save gets a short summary, its topics and how long it takes.</p>
              </div>
              <div className={styles.sheet}>
                <PlatformLogo platform="instagram" size={44} />
                <p>
                  <b>Five-minute tomato sauce</b>
                  <small>
                    Garlic, olive oil, crushed tomatoes and basil, cooked hard and fast in a wide
                    pan. One minute to watch.
                  </small>
                </p>
              </div>
            </div>
            <div className={styles.row}>
              <div>
                <h3>Clear it from the keyboard</h3>
                <p>One key for each action, and every action can be undone.</p>
              </div>
              <div className={styles.keys}>
                {KEYS.map(([key, action]) => (
                  <span key={key}>
                    <kbd>{key}</kbd>
                    {action}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className={styles.ending}>
          <h2>Later starts now</h2>
          <Link href={cta.href} className={styles.button}>
            {cta.label}
          </Link>
        </section>
      </main>
    </div>
  );
}
