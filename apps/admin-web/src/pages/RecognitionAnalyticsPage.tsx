import { Box, Card, CardContent, Typography } from '@mui/material';
import CenterFocusWeakOutlined from '@mui/icons-material/CenterFocusWeakOutlined';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';

export function RecognitionAnalyticsPage() {
  return (
    <Box>
      <AdminTopbar title="OCR & xử lý bài làm" />
      <PageContent>
        <PageHeader
          title="OCR & xử lý bài làm"
          description="Theo dõi phạm vi và chất lượng dữ liệu nhận diện chữ viết trên bài làm."
        />

        <Card component="section" aria-labelledby="recognition-data-heading">
          <CardContent sx={{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'flex-start',
                flexDirection: { xs: 'column', sm: 'row' },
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
                  display: 'grid',
                  placeItems: 'center',
                  width: 42,
                  height: 42,
                  flexShrink: 0,
                  borderRadius: '10px',
                  bgcolor: '#EEE8FF',
                  color: '#5834E8',
                }}
              >
                <CenterFocusWeakOutlined />
              </Box>
              <Box>
                <Typography component="h2" id="recognition-data-heading" variant="h4" sx={{ mb: 0.5, color: '#111638' }}>
                  Chưa có nguồn thống kê tổng hợp
                </Typography>
                <Typography variant="body2" sx={{ color: '#4A5273', maxWidth: '72ch' }}>
                  Dữ liệu hiện có phản ánh mẫu chữ viết tay thử nghiệm. Báo cáo chất lượng nhận diện trên bài làm cần nguồn tổng hợp đã xác minh cho phạm vi đó.
                </Typography>
              </Box>
            </Box>

            <Box
              component="dl"
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                gap: 2,
                m: 0,
                mt: 2.25,
              }}
            >
              <Box sx={{ p: 2, borderRadius: '10px', border: '1px solid #E1E2F5' }}>
                <Typography component="dt" variant="subtitle1" sx={{ color: '#111638', fontWeight: 700 }}>
                  Độ tin cậy
                </Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, mt: 0.5, color: '#4A5273' }}>
                  Mức chắc chắn của mô hình với kết quả nhận diện.
                </Typography>
              </Box>
              <Box sx={{ p: 2, borderRadius: '10px', border: '1px solid #E1E2F5' }}>
                <Typography component="dt" variant="subtitle1" sx={{ color: '#111638', fontWeight: 700 }}>
                  Độ chính xác
                </Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, mt: 0.5, color: '#4A5273' }}>
                  Mức độ khớp giữa kết quả nhận diện và nhãn đã kiểm chứng.
                </Typography>
              </Box>
            </Box>
          </CardContent>
        </Card>
      </PageContent>
    </Box>
  );
}
