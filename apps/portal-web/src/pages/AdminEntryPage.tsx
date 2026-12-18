import React, { useEffect, useState } from 'react';
import { Container, Alert, Button } from '@mui/material';
import { useNavigate, Link as RouterLink } from 'react-router-dom';
import { authService } from '../services/authService';
import { tokenStore } from '../services/apiClient';
import { appConfig } from '../config/runtime';

export const AdminEntryPage: React.FC = () => {
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    const handleEntry = async () => {
      if (!tokenStore.hasTokens()) {
        navigate('/login');
        return;
      }

      try {
        const user = await authService.getMe(controller.signal);
        if (controller.signal.aborted) return;
        const role = user.role ? user.role.toUpperCase().replace('ROLE_', '') : '';

        if (role !== 'ADMIN') {
          navigate(`/access-denied?target=Quản trị viên&current=${role}`);
          return;
        }

        const ticket = await authService.requestSsoTicket('ADMIN', controller.signal);
        if (controller.signal.aborted) return;

        window.location.replace(`${appConfig.adminOrigin}/auth/continue#sso=${encodeURIComponent(ticket.code)}`);
      } catch (err: any) {
        if (controller.signal.aborted) return;
        setError(err.response?.data?.message || err.message || 'Lỗi khi khởi tạo phiên làm việc Quản trị.');
      }
    };

    void handleEntry();
    return () => controller.abort();
  }, [navigate]);

  if (!error) return null;

  return (
    <Container maxWidth="sm" sx={{ py: 4 }}>
      <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>
      <Button component={RouterLink} to="/login" variant="contained">
        Đăng nhập lại
      </Button>
    </Container>
  );
};
