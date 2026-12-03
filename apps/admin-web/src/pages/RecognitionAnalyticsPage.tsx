import { Box, Card, CardContent, Typography } from '@mui/material';
import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';

export function RecognitionAnalyticsPage() {
  return (
    <Box>
      <AdminTopbar title="Theo dõi nhận diện" />
      <PageContent>
        <PageHeader
          title="Theo dõi nhận diện AI"
          description="Theo dõi chất lượng nhận diện chữ viết tay (OCR) trên bài làm."
        />
        <Card component="section" aria-labelledby="recognition-data-heading">
          <CardContent sx={{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}>
            <Box sx={{ display: 'flex', alignItems: 'flex-start', flexDirection: { xs: 'column', sm: 'row' }, gap: 2 }}>
              <Box sx={{ display: 'grid', placeItems: 'center', width: 44, height: 44, flexShrink: 0, borderRadius: 1, bgcolor: 'var(--admin-tint)' }}>
                <InsightsOutlined color="primary" aria-hidden="true" />
              </Box>
              <Box>
                <Typography component="h2" id="recognition-data-heading" variant="h4" sx={{ mb: 0.5 }}>
                  Chưa có nguồn thống kê tổng hợp
                </Typography>
                <Typography color="text.secondary" sx={{ maxWidth: '66ch' }}>
                  Số liệu hiện có chỉ phản ánh các mẫu chữ viết tay thử nghiệm. Để báo cáo chất lượng nhận diện trên bài làm, trang này cần nguồn tổng hợp đã xác minh cho phạm vi đó.
                </Typography>
              </Box>
            </Box>
            <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 2, m: 0, mt: 2.5, pt: 2, borderTop: '1px solid var(--admin-line)' }}>
              <Box>
                <Typography component="dt" variant="subtitle1">Độ tin cậy</Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0 }}>Mức chắc chắn do mô hình báo cho kết quả nhận diện.</Typography>
              </Box>
              <Box>
                <Typography component="dt" variant="subtitle1">Độ chính xác</Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0 }}>Mức độ khớp giữa kết quả nhận diện và nhãn đã kiểm chứng.</Typography>
              </Box>
            </Box>
          </CardContent>
        </Card>
      </PageContent>
    </Box>
  );
}
