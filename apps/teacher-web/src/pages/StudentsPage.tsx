import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  Pagination,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class, TeacherStudentSummary } from '../types';
import { DataTable, type DataTableColumn } from '../components/common/DataTable';
import ErrorState from '../components/common/ErrorState';
import FilterBar from '../components/common/FilterBar';
import PageHeader from '../components/common/PageHeader';

const PAGE_SIZE = 15;

export default function StudentsPage() {
  const navigate = useNavigate();
  const [students, setStudents] = useState<TeacherStudentSummary[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [classId, setClassId] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'displayName' | 'submissionCount' | 'averageScorePercent'>('displayName');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cls, list] = await Promise.all([
        AppTeacherService.getClasses({ archived: 'active' }),
        AppTeacherService.getStudents({
          classId: classId || undefined,
          gradeLevel: gradeLevel ? Number(gradeLevel) : undefined,
          q: search.trim() || undefined,
        }),
      ]);
      setClasses(cls);
      setStudents(list);
      setPage(1);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được danh sách học sinh.');
    } finally {
      setLoading(false);
    }
  }, [classId, gradeLevel, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const sorted = useMemo(() => {
    const arr = [...students];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'submissionCount') {
        cmp = a.submissionCount - b.submissionCount;
      } else if (sortKey === 'averageScorePercent') {
        cmp = (a.averageScorePercent ?? -1) - (b.averageScorePercent ?? -1);
      } else {
        cmp = (a.displayName || '').localeCompare(b.displayName || '', 'vi');
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [sortDir, sortKey, students]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paged = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleSort = (key: string) => {
    if (key === sortKey) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key as typeof sortKey);
      setSortDir('asc');
    }
  };

  const columns: DataTableColumn<TeacherStudentSummary>[] = [
    {
      key: 'displayName',
      label: 'Học sinh',
      sortable: true,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700, color: '#171A2E' }}>
            {row.displayName || row.email}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.email}
          </Typography>
        </Box>
      ),
    },
    {
      key: 'classes',
      label: 'Lớp học',
      render: (row) => (
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
          {row.classes.map((c) => (
            <Chip key={c.classId} label={c.className} size="small" variant="outlined" />
          ))}
        </Box>
      ),
    },
    {
      key: 'submissionCount',
      label: 'Bài nộp',
      align: 'right',
      sortable: true,
      render: (row) => `${row.submissionCount} (${row.reviewedCount} đã chốt)`,
    },
    {
      key: 'averageScorePercent',
      label: 'Điểm TB',
      align: 'right',
      sortable: true,
      render: (row) => (row.averageScorePercent != null ? `${row.averageScorePercent}%` : '–'),
    },
    {
      key: 'pendingReviewCount',
      label: 'Chờ duyệt',
      align: 'right',
      render: (row) =>
        row.pendingReviewCount > 0 ? (
          <Chip size="small" color="warning" label={`${row.pendingReviewCount} bài`} />
        ) : (
          '0'
        ),
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (row) => (
        <Button
          component={RouterLink}
          to={`/students/${encodeURIComponent(row.studentId)}`}
          size="small"
          onClick={(e) => e.stopPropagation()}
        >
          Xem hồ sơ
        </Button>
      ),
    },
  ];

  return (
    <Box>
      <PageHeader
        title="Học sinh"
        description="Danh sách học sinh thuộc các lớp bạn phụ trách, tiến độ nộp bài và điểm trung bình thực tế."
        actions={
          <Button component={RouterLink} to="/classes" variant="outlined">
            Quản lý lớp học
          </Button>
        }
      />

      <FilterBar>
        <TextField
          size="small"
          label="Tìm tên hoặc email học sinh"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 230, flex: { xs: '1 1 100%', sm: '0 1 260px' } }}
        />
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="students-class-filter">Lọc theo lớp</InputLabel>
          <Select
            labelId="students-class-filter"
            label="Lọc theo lớp"
            value={classId}
            onChange={(e) => setClassId(String(e.target.value))}
          >
            <MenuItem value="">Tất cả lớp</MenuItem>
            {classes.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel id="students-grade-filter">Khối lớp</InputLabel>
          <Select
            labelId="students-grade-filter"
            label="Khối lớp"
            value={gradeLevel}
            onChange={(e) => setGradeLevel(String(e.target.value))}
          >
            <MenuItem value="">Tất cả khối</MenuItem>
            {[1, 2, 3, 4, 5].map((g) => (
              <MenuItem key={g} value={String(g)}>
                Khối {g}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </FilterBar>

      {error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={paged}
            rowKey={(r) => r.studentId}
            loading={loading}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={handleSort}
            onRowClick={(r) => navigate(`/students/${encodeURIComponent(r.studentId)}`)}
            emptyTitle="Chưa có học sinh nào"
            emptyDescription="Hãy thêm học sinh trong trang chi tiết lớp học hoặc duyệt yêu cầu tham gia bằng mã lớp."
          />
          {totalPages > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 2 }}>
              <Pagination count={totalPages} page={page} onChange={(_, p) => setPage(p)} color="primary" />
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
