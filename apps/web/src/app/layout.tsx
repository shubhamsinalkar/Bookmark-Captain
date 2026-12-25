import type { Metadata, Viewport } from 'next';
import { Archivo } from 'next/font/google';
import type { ReactNode } from 'react';
import { themeScript } from '@/lib/theme';
import { Providers } from './providers';
import './globals.css';

// One family for everything. Its width axis does the work a second typeface would: narrow and
// heavy for headings, normal for reading.
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' });

export const metadata: Metadata = {
  title: { default: 'Bookmark Captain', template: '%s · Bookmark Captain' },
  description: 'Every post you saved, on every platform, in one inbox.',
};

export const viewport: Viewport = {
  themeColor: '#0a0716',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script sets `data-theme` on <html> before React hydrates.
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
