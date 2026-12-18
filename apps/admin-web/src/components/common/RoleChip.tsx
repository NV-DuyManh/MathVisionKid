import React from 'react';
import { Chip } from '@mui/material';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import type { Role } from '../../types';

interface RoleChipProps {
  role: Role;
  size?: 'small' | 'medium';
}

export const RoleChip: React.FC<RoleChipProps> = ({ role, size = 'small' }) => {
  switch (role) {
    case 'TEACHER':
      return (
        <Chip
          icon={<SchoolOutlined sx={{ fontSize: '15px !important' }} />}
          label="Giáo viên"
          size={size}
          sx={{
            bgcolor: '#EEEBFF',
            color: '#492BC7',
            fontWeight: 700,
            borderRadius: '8px',
            '& .MuiChip-icon': { color: '#5834E8' },
          }}
        />
      );
    case 'STUDENT':
      return (
        <Chip
          icon={<PeopleOutline sx={{ fontSize: '15px !important' }} />}
          label="Học sinh"
          size={size}
          sx={{
            bgcolor: '#EDE9FE',
            color: '#4C1D95',
            fontWeight: 700,
            borderRadius: '8px',
            '& .MuiChip-icon': { color: '#5834E8' },
          }}
        />
      );
    case 'ADMIN':
      return (
        <Chip
          icon={<WorkspacePremiumOutlined sx={{ fontSize: '15px !important' }} />}
          label="Quản trị viên"
          size={size}
          sx={{
            bgcolor: '#E9E5FF',
            color: '#3C2DAB',
            fontWeight: 700,
            borderRadius: '8px',
            '& .MuiChip-icon': { color: '#492BC7' },
          }}
        />
      );
    default:
      return <Chip label={role} size={size} />;
  }
};
