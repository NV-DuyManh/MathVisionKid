import { useOutletContext } from 'react-router-dom';
import type { UserProfile } from '../services/authService';
import { AdminEntryPage } from './AdminEntryPage';
import { LandingPage } from './LandingPage';

export function RootPage() {
  const { user } = useOutletContext<{ user: UserProfile | null }>();
  return user?.role === 'ADMIN' ? <AdminEntryPage /> : <LandingPage />;
}
