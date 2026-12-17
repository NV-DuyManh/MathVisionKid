import { useState } from 'react';
import { Box, Card, CardContent, Typography } from '@mui/material';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import LearningEngagement from '../components/dashboard/LearningEngagement';
import { QuizOutcomes } from '../components/dashboard/QuizOutcomes';

export function LearningAnalyticsPage() {
  const [tab, setTab] = useState<'quiz' | 'lesson'>('quiz');

  return (
    <Box>
      <AdminTopbar title="Hoạt động học tập" />
      <PageContent>
        <PageHeader
          title="Hoạt động học tập"
          description="Theo dõi tương tác và kết quả luyện Quiz theo khối."
        />

        <Box sx={{ mb: 2.25 }}>
          <div className="mvk-seg" role="tablist" aria-label="Phạm vi hoạt động học tập">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'quiz'}
              aria-pressed={tab === 'quiz'}
              onClick={() => setTab('quiz')}
            >
              Quiz
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'lesson'}
              aria-pressed={tab === 'lesson'}
              onClick={() => setTab('lesson')}
            >
              Bài học
            </button>
          </div>
        </Box>

        {tab === 'quiz' ? (
          <>
            <LearningEngagement />
            <QuizOutcomes />
          </>
        ) : (
          <Card component="section" aria-labelledby="lesson-analytics-empty">
            <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 2,
                  p: 2.5,
                  borderRadius: '12px',
                  bgcolor: '#F5F2FF',
                  border: '1px solid #E4DAFA',
                }}
              >
                <Box
                  aria-hidden
                  sx={{
                    width: 42,
                    height: 42,
                    borderRadius: '10px',
                    bgcolor: '#EEE8FF',
                    color: '#5834E8',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MenuBookOutlined />
                </Box>
                <Box>
                  <Typography component="h2" variant="h4" id="lesson-analytics-empty" sx={{ color: '#111638', mb: 0.5 }}>
                    Chưa có số liệu theo bài học
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#4A5273', maxWidth: 680 }}>
                    Cần nguồn dữ liệu lượt bắt đầu và hoàn thành bài học từ hệ thống trước khi bật báo cáo này. Số liệu Quiz không được suy ra thành lượt học bài.
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        )}
      </PageContent>
    </Box>
  );
}
