import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { type AuthMode, PasswordAuthForm } from '@/components/password-auth-form';
import { SaveCard } from '@/components/landing/save-card';
import { BrandMark } from '@/components/ui/brand';
import { GoogleLogo } from '@/components/ui/google-logo';
import { buttonSecondary, hint } from '@/components/ui/styles';
import { getAuthProviders, getCurrentUser } from '@/lib/api/server';
import { PUBLIC_API_URL } from '@/lib/config';

export const viewport: Viewport = { themeColor: '#06040d' };

/** Sample saves drifting above the headline. The angles match the landing page's opening. */
const CARDS = [
  { id: 1, place: 'top-[7%] left-[7%] w-[31%] -rotate-7' },
  { id: 6, place: 'top-[27%] left-[46%] w-[24%] rotate-5' },
  { id: 8, place: '-top-[6%] right-[5%] w-[27%] rotate-6' },
];

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}): Promise<Metadata> {
  const { mode } = await searchParams;
  return { title: mode === 'signup' ? 'Create account' : 'Sign in' };
}

const ERROR_MESSAGES: Record<string, string> = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in failed. Please try again.',
  google_unavailable: 'Google sign-in is not available right now.',
  invalid_state: 'Your sign-in session expired. Please try again.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; mode?: string | string[] }>;
}) {
  if (await getCurrentUser()) redirect('/inbox');

  const [{ error, mode: modeParam }, providers] = await Promise.all([
    searchParams,
    getAuthProviders(),
  ]);
  const mode: AuthMode = modeParam === 'signup' ? 'signup' : 'signin';
  const errorMessage =
    typeof error === 'string'
      ? (ERROR_MESSAGES[error] ?? 'Sign-in failed. Please try again.')
      : null;

  return (
    <main
      data-theme="dark"
      data-night
      className="grid min-h-dvh bg-[#06040d] text-ink lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
    >
      {/* Picks up where the landing page's last screen leaves off. */}
      <section
        aria-hidden
        className="relative hidden overflow-hidden bg-[radial-gradient(90%_70%_at_40%_100%,#5b45d6,var(--color-haze)_62%,transparent)] lg:block"
      >
        {CARDS.map(({ id, place }) => (
          <SaveCard key={id} id={id} className={`absolute h-auto shadow-lift ${place}`} />
        ))}
        <p className="absolute inset-x-12 bottom-14 type-display text-[clamp(4rem,8vw,8.5rem)] leading-[0.9]">
          Later
          <br />
          starts now
        </p>
      </section>

      <section className="mx-auto flex w-full max-w-114 flex-col px-5 py-7">
        <Link href="/" className="inline-flex items-center gap-2.5 self-start font-semibold">
          <BrandMark />
          Bookmark Captain
        </Link>
        <div className="my-auto py-10">
          <header className="mb-9">
            <h1 className="type-display text-[clamp(2.6rem,4vw,3.3rem)] leading-[0.95] text-balance">
              {mode === 'signup' ? 'Create your account' : 'Sign in to Bookmark Captain'}
            </h1>
            <p className="mt-4 text-ink-soft">
              {mode === 'signup'
                ? 'Bring every saved post, from every platform, into one inbox.'
                : 'Every post you saved, on every platform, in one inbox.'}
            </p>
          </header>

          <div className="space-y-6">
            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-danger/25 bg-danger-wash px-3.5 py-2.5 text-sm text-danger"
              >
                {errorMessage}
              </p>
            )}

            {providers.google && (
              <a
                href={new URL('/auth/google', PUBLIC_API_URL).toString()}
                className={`${buttonSecondary} h-12 w-full gap-2.5 text-[15px]`}
              >
                <GoogleLogo />
                Continue with Google
              </a>
            )}

            {providers.google && providers.password && (
              <div className="flex items-center gap-3 text-xs text-ink-soft">
                <span className="h-px flex-1 bg-rule" />
                or
                <span className="h-px flex-1 bg-rule" />
              </div>
            )}

            {providers.password && <PasswordAuthForm key={mode} mode={mode} />}

            {!providers.google && !providers.password && (
              <p className={`${hint} text-center`}>No sign-in method is configured.</p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
