import type { MetadataRoute } from 'next';

/** Lets the app be installed on a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Bookmark Captain',
    short_name: 'Captain',
    description: 'Every post you saved, on every platform, in one inbox.',
    start_url: '/inbox',
    display: 'standalone',
    background_color: '#f6f7f9',
    theme_color: '#f6f7f9',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
