/** Shared Tailwind class sets, so controls look identical across the app. */

const pressable = 'transition-[background-color,border-color,color,transform] active:scale-[0.98]';

const button = `inline-flex items-center justify-center gap-2 rounded-full px-4.5 py-2 text-sm font-[650] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${pressable}`;

export const buttonPrimary = `${button} bg-ink text-surface hover:bg-ink/85`;

export const buttonAccent = `${button} bg-accent text-surface hover:bg-accent/90`;

export const buttonSecondary = `${button} bg-quiet text-ink hover:bg-quiet-hover`;

export const buttonGhost =
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-ink-soft transition-colors hover:bg-sunken hover:text-ink disabled:opacity-50';

export const buttonDanger =
  'inline-flex items-center gap-1.5 rounded-full bg-danger-wash px-3 py-1.5 text-[13px] font-semibold text-danger transition-colors hover:bg-danger hover:text-surface disabled:opacity-50';

/** Round, icon-only. Always pair with an `aria-label`. */
export const iconButton =
  'inline-grid size-8 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-sunken hover:text-ink disabled:opacity-50';

export const input =
  'w-full rounded-xl border border-rule-strong bg-surface px-3.5 py-2.5 text-[15px] text-ink transition outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-accent focus:ring-4 focus:ring-accent/15';

/** Plain surface panel. Use for one grouped thing per page, not for every item. */
export const panel = 'rounded-2xl border border-rule bg-surface shadow-card';

/** Floating layer: menus and popovers. */
export const floating =
  'rounded-2xl border border-rule-strong bg-surface p-1.5 shadow-float animate-pop';

export const menuItem =
  'flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-sm text-ink transition-colors outline-none hover:bg-sunken focus-visible:bg-sunken';

/** Small secondary line under a heading. */
export const hint = 'text-sm text-ink-soft';

export const pageTitle = 'type-display text-[clamp(2.5rem,4.4vw,3.75rem)] leading-[1.05]';
