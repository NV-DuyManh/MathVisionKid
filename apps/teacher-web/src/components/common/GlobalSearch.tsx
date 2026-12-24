import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Dialog,
  DialogContent,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AppTeacherService } from '../../services/api/ServiceLocator';
import type { Assignment, Batch, Class, TeacherQuizSummary, TeacherStudentSummary } from '../../types';

export interface GlobalSearchProps {
  classes: Class[];
  batches: Batch[];
}

export const GlobalSearch: React.FC<GlobalSearchProps> = ({ classes, batches }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  const { data: students = [] } = useQuery<TeacherStudentSummary[]>({
    queryKey: ['teacher-search-students'],
    queryFn: () => AppTeacherService.getStudents(),
    enabled: open,
    staleTime: 90_000,
  });

  const { data: assignments = [] } = useQuery<Assignment[]>({
    queryKey: ['teacher-search-assignments'],
    queryFn: () => AppTeacherService.getAssignments(),
    enabled: open,
    staleTime: 90_000,
  });

  const { data: quizzes = [] } = useQuery<TeacherQuizSummary[]>({
    queryKey: ['teacher-search-quizzes'],
    queryFn: () => AppTeacherService.getQuizzes(),
    enabled: open,
    staleTime: 90_000,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const safeClasses = Array.isArray(classes) ? classes : [];
    const safeBatches = Array.isArray(batches) ? batches : [];
    const classHits = safeClasses
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 5)
      .map((c) => ({
        id: `cls-${c.id}`,
        label: c.name.startsWith('Lớp ') ? c.name : `Lớp ${c.name}`,
        sub: `${c.studentCount} học sinh`,
        path: `/classes/${encodeURIComponent(c.id)}`,
      }));

    const batchHits = safeBatches
      .filter((b) => !q || (b.assignmentTitle || '').toLowerCase().includes(q) || (b.className || '').toLowerCase().includes(q))
      .slice(0, 5)
      .map((b) => {
        const bid = b.batchId || b.id || '';
        return {
          id: `batch-${bid}`,
          label: b.assignmentTitle || 'Đợt duyệt bài',
          sub: `${b.className || 'Lớp'} · ${b.pendingReviewCount ?? b.reviewRequiredCount ?? 0} bài chờ`,
          path: bid ? `/batches/${encodeURIComponent(bid)}` : '/batches',
        };
      });

    const safeStudents = Array.isArray(students) ? students : [];
    const safeAssignments = Array.isArray(assignments) ? assignments : [];
    const safeQuizzes = Array.isArray(quizzes) ? quizzes : [];

    const studentHits = safeStudents
      .filter((s) => !q || (s.displayName || '').toLowerCase().includes(q) || (s.email || '').toLowerCase().includes(q))
      .slice(0, 4)
      .map((s) => ({
        id: `stu-${s.studentId}`,
        label: s.displayName || s.email,
        sub: `Học sinh · ${s.classes.map((c) => c.className).join(', ')}`,
        path: `/students/${encodeURIComponent(s.studentId)}`,
      }));

    const assignmentHits = safeAssignments
      .filter((a) => !q || a.title.toLowerCase().includes(q))
      .slice(0, 4)
      .map((a) => {
        const aid = a.assignmentId || a.id || '';
        return {
          id: `assign-${aid}`,
          label: a.title,
          sub: `Bài giao${a.className ? ` · ${a.className}` : ''}`,
          path: aid ? `/assignments/${encodeURIComponent(aid)}` : '/assignments',
        };
      });

    const quizHits = safeQuizzes
      .filter((qz) => !q || qz.title.toLowerCase().includes(q))
      .slice(0, 4)
      .map((qz) => ({
        id: `quiz-${qz.quizId}`,
        label: qz.title,
        sub: `Quiz · ${qz.questionCount} câu`,
        path: `/quizzes/${encodeURIComponent(qz.quizId)}`,
      }));

    return [...classHits, ...studentHits, ...assignmentHits, ...quizHits, ...batchHits];
  }, [assignments, batches, classes, query, quizzes, students]);

  return (
    <>
      <Box
        component="button"
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Tìm kiếm toàn cục (Ctrl+K)"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          minHeight: 40,
          px: 1.5,
          minWidth: { xs: 40, sm: 200, md: 240 },
          borderRadius: '10px',
          border: '1px solid #E6E8F0',
          bgcolor: '#F6F7FB',
          color: '#5B6078',
          fontFamily: 'inherit',
          fontSize: '0.8125rem',
          cursor: 'pointer',
          textAlign: 'left',
          '&:hover': { borderColor: '#4A2BD0', bgcolor: '#FFFFFF' },
        }}
      >
        <SearchIcon sx={{ fontSize: 18, color: '#5B6078', flexShrink: 0 }} aria-hidden="true" />
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Tìm lớp, bài làm…
        </Box>
        <Box
          component="kbd"
          sx={{
            display: { xs: 'none', md: 'inline-block' },
            px: 0.75,
            py: 0.15,
            borderRadius: '6px',
            border: '1px solid #E6E8F0',
            bgcolor: '#FFFFFF',
            fontSize: '0.7rem',
            fontFamily: 'inherit',
            color: '#5B6078',
          }}
        >
          Ctrl+K
        </Box>
      </Box>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        maxWidth="sm"
        fullWidth
        aria-label="Tìm kiếm nhanh trong Cổng Giáo viên"
        slotProps={{ transition: { onEntered: () => inputRef.current?.focus() } }}
      >
        <DialogContent sx={{ p: 2 }}>
          <TextField
            inputRef={inputRef}
            fullWidth
            size="small"
            placeholder="Tìm lớp học, bài làm đang chờ duyệt…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label="Đóng tìm kiếm" size="small" onClick={() => setOpen(false)}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          <Box sx={{ mt: 1.5, maxHeight: 320, overflowY: 'auto' }}>
            {results.length > 0 ? (
              <List disablePadding>
                {results.map((item) => (
                  <ListItemButton
                    key={item.id}
                    onClick={() => {
                      setOpen(false);
                      setQuery('');
                      navigate(item.path);
                    }}
                  >
                    <ListItemText primary={item.label} secondary={item.sub} />
                  </ListItemButton>
                ))}
              </List>
            ) : (
              <Typography variant="body2" sx={{ py: 3, textAlign: 'center', color: '#5B6078' }}>
                {query.trim()
                  ? 'Không tìm thấy lớp hoặc bài làm phù hợp.'
                  : 'Chưa có lớp hoặc bài làm nào trong tài khoản.'}
              </Typography>
            )}
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default GlobalSearch;
