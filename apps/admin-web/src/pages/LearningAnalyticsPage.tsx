import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import LearningEngagement from '../components/dashboard/LearningEngagement';
import { QuizOutcomes } from '../components/dashboard/QuizOutcomes';

export function LearningAnalyticsPage() {
  return (
    <>
      <AdminTopbar title="Phân tích luyện tập" />
      <PageContent>
        <PageHeader title="Phân tích luyện tập" description="Theo dõi hành vi nộp câu trả lời Quiz và kết quả theo khối." />
        <LearningEngagement />
        <QuizOutcomes />
      </PageContent>
    </>
  );
}
