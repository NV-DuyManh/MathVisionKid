import React from 'react';
import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import type { Class } from '../../types';

export interface ClassSwitcherProps {
  classes: Class[];
  value: string;
  onChange: (classId: string) => void;
  disabled?: boolean;
}

export const ClassSwitcher: React.FC<ClassSwitcherProps> = ({
  classes,
  value,
  onChange,
  disabled = false,
}) => {
  return (
    <FormControl size="small" sx={{ minWidth: { xs: 190, sm: 185 } }}>
      <InputLabel id="teacher-class-switcher-label">Lớp đang làm việc</InputLabel>
      <Select
        labelId="teacher-class-switcher-label"
        id="teacher-class-switcher"
        label="Lớp đang làm việc"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(String(e.target.value))}
        sx={{
          height: 40,
          borderRadius: '10px',
          bgcolor: '#FFFFFF',
          fontSize: '0.8125rem',
          fontWeight: 600,
        }}
      >
        <MenuItem value="">
          {classes.length > 0 ? 'Tất cả lớp được phân công' : 'Chưa có lớp học'}
        </MenuItem>
        {classes.map((cls) => (
          <MenuItem key={cls.id} value={cls.id}>
            {cls.name}
            {typeof cls.gradeLevel === 'number' ? ` · Khối ${cls.gradeLevel}` : ''}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
};

export default ClassSwitcher;
