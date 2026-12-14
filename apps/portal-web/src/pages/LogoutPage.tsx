import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { authService } from '../services/authService';

export function LogoutPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const destination = params.get('source') === 'student' ? '/login' : '/';
  useEffect(() => {
    // logout clears local credentials synchronously. Server revocation can
    // finish in the background without keeping the user on an extra screen.
    void authService.logout();
    navigate(destination, { replace: true });
  }, [destination, navigate]);
  return null;
}
