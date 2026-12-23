import { Box, Button, Card, CardContent, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { appConfig } from '../config/runtime';

export default function ForbiddenPage() {
  const location = useLocation();
  const actualRole = (location.state as { actualRole?: string } | null)?.actualRole;

  const targetHint =
    actualRole === 'STUDENT'
      ? { label: 'Chuyển sang Cổng Học sinh', href: `${appConfig.portalOrigin}/study/` }
      : actualRole === 'ADMIN'
        ? { label: 'Chuyển sang Cổng Quản trị', href: `${appConfig.portalOrigin}/admin` }
        : null;

  return (
    <Box className="teacher-session-screen" sx={{ p: 2 }}>
      <Card sx={{ maxWidth: 460, width: '100%' }}>
        <CardContent sx={{ p: 3.5, textAlign: 'center' }}>
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: '14px',
              bgcolor: '#FDE7E4',
              color: '#B42318',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              mb: 2,
            }}
          >
            <LockOutlinedIcon aria-hidden="true" />
          </Box>
          <Typography variant="h1" sx={{ mb: 1 }}>
            Không có quyền truy cập (403)
          </Typography>
          <Typography variant="body2" sx={{ mb: 3 }}>
            Cổng Giáo viên chỉ dành cho tài khoản có vai trò Giáo viên được quản trị viên cấp quyền.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 1.5 }}>
            {targetHint && (
              <Button component="a" href={targetHint.href} variant="contained">
                {targetHint.label}
              </Button>
            )}
            <Button component={RouterLink} to="/login" variant="outlined">
              Đăng nhập tài khoản khác
            </Button>
            <Button component="a" href={appConfig.portalOrigin} variant="text">
              Về Cổng chung
            </Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
