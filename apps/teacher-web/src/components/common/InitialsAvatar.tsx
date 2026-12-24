import React from 'react';
import { Avatar } from '@mui/material';

export interface InitialsAvatarProps {
  name?: string | null;
  size?: number;
}

function getInitials(name?: string | null): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'GV';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const InitialsAvatar: React.FC<InitialsAvatarProps> = ({ name, size = 34 }) => {
  return (
    <Avatar
      aria-hidden="true"
      sx={{
        width: size,
        height: size,
        borderRadius: '50%',
        bgcolor: '#EEEBFD',
        color: '#3B24B8',
        fontWeight: 700,
        fontSize: Math.max(12, Math.round(size * 0.4)),
      }}
    >
      {getInitials(name)}
    </Avatar>
  );
};

export default InitialsAvatar;
