import './globals.css';

export const metadata = {
  title: 'LockePortal',
  description: 'Self-hosted OIDC Authentication & Control Plane Portal',
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-zinc-700 selection:text-zinc-100">
        {children}
      </body>
    </html>
  );
}
