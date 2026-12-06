import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { headers } from 'next/headers';
import './globals.css';
import { getSystemSettings, getUserPreferences } from '@/lib/db';
import { getSession } from '@/lib/session';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export async function generateMetadata() {
  let iconHref = '/api/site-icon';
  try {
    if (process.env.NEXT_PHASE !== 'phase-production-build') {
      await headers();
      const system = getSystemSettings();
      if (system?.site_icon_updated_at) {
        iconHref = `/api/site-icon?v=${encodeURIComponent(system.site_icon_updated_at)}`;
      }
    }
  } catch {
    iconHref = '/api/site-icon';
  }

  return {
    title: 'Home',
    description: 'Personal workspace and application portal',
    icons: {
      icon: iconHref,
      shortcut: iconHref,
      apple: iconHref,
    },
  };
}

export default async function RootLayout({ children }) {
  let initialTheme = 'dark';
  try {
    const session = await getSession();
    if (session?.sub) {
      initialTheme = getUserPreferences(session.sub).theme || 'dark';
    }
  } catch {
    // Fallback cleanly for static prerendering (e.g., /_not-found)
    initialTheme = 'dark';
  }

  return (
    <html
      lang="en"
      data-theme={initialTheme}
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-zinc-950 font-sans text-zinc-100 antialiased selection:bg-zinc-700 selection:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
