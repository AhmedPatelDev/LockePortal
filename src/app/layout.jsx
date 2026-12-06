import './globals.css';
import { getUserPreferences } from '@/lib/db';
import { getSession } from '@/lib/session';

export const metadata = {
  title: 'Home',
  description: 'Personal workspace and application portal',
  icons: {
    icon: '/favicon.svg',
  },
};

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
    <html lang="en" data-theme={initialTheme}>
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-zinc-700 selection:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
