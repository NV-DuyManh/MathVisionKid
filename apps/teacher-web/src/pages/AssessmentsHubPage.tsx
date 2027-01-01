import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  List,
  ListItem,
  ListItemText,
  Skeleton,
  Typography,
} from '@mui/material';
import AddCircleOutlined from '@mui/icons-material/AddCircleOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import TimerOutlined from '@mui/icons-material/TimerOutlined';
import RuleOutlined from '@mui/icons-material/RuleOutlined';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import EmptyState from '../components/common/EmptyState';
import { examApi } from '../services/api/examApi';

export default function AssessmentsHubPage() {
  const navigate = useNavigate();
  const [rubricsOpen, setRubricsOpen] = useState(false);

  const { data: periods = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['teacher-assessments'],
    queryFn: () => examApi.listPeriods(),
  });

  const { data: rubrics = [] } = useQuery({
    queryKey: ['teacher-rubrics'],
    queryFn: () => examApi.listRubrics(),
    enabled: rubricsOpen,
  });

  return (
    <Box>
      <PageHeader
        title="Bài kiểm tra và bài được giao"
        description="Quản lý kỳ chấm bài giấy trên lớp và bài giao làm ở nhà có giờ, dùng chung một quy trình chấm, khoanh lỗi, trả bài và phúc khảo."
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<RuleOutlined />} onClick={() => setRubricsOpen(true)}>
              Quy tắc chấm đã lưu
            </Button>
            <Button component={Link} to="/assessments/create" variant="contained" startIcon={<AddCircleOutlined />}>
              Tạo kỳ mới
            </Button>
          </Box>
        }
      />

      {isLoading && (
        <Grid container spacing={2}>
          {[1, 2, 3].map((k) => (
            <Grid key={k} size={{ xs: 12, md: 6 }}>
              <Skeleton variant="rounded" height={168} />
            </Grid>
          ))}
        </Grid>
      )}

      {isError && (
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void refetch()}>Thử lại</Button>}>
          Chưa tải được danh sách kỳ kiểm tra / bài giao có giờ.
        </Alert>
      )}

      {!isLoading && !isError && periods.length === 0 && (
        <EmptyState
          title="Chưa có bài kiểm tra hoặc bài giao có giờ"
          description="Tạo kỳ mới, tải đề và đáp án/hướng dẫn chấm (PDF, JPEG, PNG), xác nhận câu hỏi rồi nhập bài giấy hoặc mở giờ cho học sinh nộp."
          actionText="Tạo kỳ kiểm tra / giao bài"
          onAction={() => navigate('/assessments/create')}
        />
      )}

      {!isLoading && !isError && periods.length > 0 && (
        <Grid container spacing={2}>
          {periods.map((p) => {
            const isTimed = p.sourceMode === 'TIMED_HOMEWORK';
            return (
              <Grid key={p.examPeriodId} size={{ xs: 12, md: 6 }}>
                <Card
                  sx={{
                    height: '100%',
                    borderRadius: '16px',
                    border: '1px solid #E5E7EB',
                    borderTop: `3px solid ${isTimed ? '#432ED5' : '#0284C7'}`,
                    transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease, border-color 180ms ease',
                    '&:hover': {
                      transform: 'translateY(-2px)',
                      borderColor: isTimed ? '#432ED5' : '#0284C7',
                      boxShadow: '0 10px 24px -8px rgba(67, 46, 213, 0.14)',
                    },
                    '@media (prefers-reduced-motion: reduce)': {
                      transition: 'none',
                      '&:hover': { transform: 'none' },
                    },
                  }}
                >
                  <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, p: 2.5 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                      <Box>
                        <Typography variant="h6" sx={{ fontWeight: 700, color: '#171A2E' }}>
                          {p.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {p.className} · Đề v{p.publishedSpecVersion ?? 'nháp'}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        icon={isTimed ? <TimerOutlined fontSize="small" /> : <DescriptionOutlined fontSize="small" />}
                        label={isTimed ? 'Giao bài có giờ' : 'Kiểm tra trên giấy'}
                        color={isTimed ? 'primary' : 'default'}
                        variant="outlined"
                      />
                    </Box>

                    {isTimed && p.durationMinutes && (
                      <Typography variant="caption" sx={{ color: '#475569' }}>
                        Thời lượng: {p.durationMinutes} phút (+{p.uploadGraceMinutes ?? 5} phút chụp ảnh)
                        {p.lockTutorDuringWork ? ' · Khóa Chụp hỏi bài' : ''}
                      </Typography>
                    )}

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                      <Chip size="small" label={`Chưa có bài: ${p.counts.missing}`} />
                      <Chip size="small" label={`Đang chấm: ${p.counts.analyzing}`} />
                      <Chip size="small" color="warning" label={`Cần xem: ${p.counts.needsReview}`} />
                      <Chip size="small" color="info" label={`Đã chốt: ${p.counts.finalized}`} />
                      <Chip size="small" color="success" label={`Đã trả: ${p.counts.published}`} />
                    </Box>

                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 'auto', pt: 0.5 }}>
                      <Button component={Link} to={`/assessments/${encodeURIComponent(p.examPeriodId)}`} variant="contained" size="small">
                        Mở quản lý & chấm bài
                      </Button>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      <Dialog open={rubricsOpen} onClose={() => setRubricsOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Quy tắc chấm cô đã xác nhận</DialogTitle>
        <DialogContent dividers>
          {rubrics.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              Chưa có quy tắc chấm nào được lưu. Khi cô sửa điểm một lỗi lặp lại và chọn lưu làm quy tắc, quy tắc sẽ xuất hiện tại đây để tái sử dụng cho các kỳ sau.
            </Typography>
          ) : (
            <List disablePadding>
              {rubrics.map((r) => (
                <ListItem key={r.ruleId} divider>
                  <ListItemText
                    primary={`${r.title} (v${r.ruleVersion})`}
                    secondary={`Câu: ${r.questionCode || 'Chung'} · Điểm quy tắc: ${r.targetScore ?? 'Theo tiêu chí'} · Phạm vi: ${r.scopeType}`}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRubricsOpen(false)}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
