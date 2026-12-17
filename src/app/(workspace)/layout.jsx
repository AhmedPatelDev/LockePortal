import { redirect } from 'next/navigation';
import WorkspaceApp from '@/components/WorkspaceApp';
import { getSession } from '@/lib/session';
import { loadWorkspaceBootstrap } from '@/lib/workspaceData';

export const dynamic = 'force-dynamic';

export default async function WorkspaceLayout({ children }) {
  const session = await getSession();
  if (!session) {
    redirect('/');
  }

  const bootstrap = loadWorkspaceBootstrap(session);

  return (
    <WorkspaceApp session={session} bootstrap={bootstrap}>
      {children}
    </WorkspaceApp>
  );
}
