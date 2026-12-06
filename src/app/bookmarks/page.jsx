import { redirect } from 'next/navigation';
import BookmarksView from '@/components/BookmarksView';
import {
  getSystemSettings,
  getUserPreferences,
  listBookmarksByUser,
} from '@/lib/db';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function BookmarksPage() {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }

  const bookmarks = listBookmarksByUser(session.sub);
  const preferences = getUserPreferences(session.sub);
  const systemSettings = getSystemSettings();

  return (
    <BookmarksView
      session={session}
      initialBookmarks={bookmarks}
      initialPreferences={preferences}
      systemSettings={systemSettings}
    />
  );
}
