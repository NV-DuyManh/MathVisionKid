import { Card, CardContent } from '@mui/material';
import PageHeader from '../components/common/PageHeader';
import EmptyState from '../components/common/EmptyState';

export interface WorkspacePlaceholderPageProps {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
}

export default function WorkspacePlaceholderPage({
  title,
  description,
  emptyTitle,
  emptyDescription,
}: WorkspacePlaceholderPageProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <Card>
        <CardContent>
          <EmptyState title={emptyTitle} description={emptyDescription} />
        </CardContent>
      </Card>
    </div>
  );
}
