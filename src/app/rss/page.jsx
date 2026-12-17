import { redirect } from 'next/navigation';
import RssFeedView from '@/components/RssFeedView';
import { getSystemSettings, getUserPreferences } from '@/lib/db';
import { getRssSnapshotForUser, startRssPoller } from '@/lib/rss';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function RssPage() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }

  startRssPoller();
  const snapshot = getRssSnapshotForUser(session.sub);
  const preferences = getUserPreferences(session.sub);
  const systemSettings = getSystemSettings();

  return (
    <RssFeedView
      session={session}
      initialData={snapshot}
      initialPreferences={preferences}
      systemSettings={systemSettings}
    />
  );
}
