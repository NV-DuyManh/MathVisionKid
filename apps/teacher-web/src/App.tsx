import { useEffect, useState } from 'react';
import { createBrowserRouter, createRoutesFromElements, Link, Navigate, Outlet, Route, RouterProvider } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Typography } from '@mui/material';
import { AuthProvider } from './components/layout/AuthContext';
import Layout from './components/layout/Layout';
import AppErrorBoundary from './components/common/ErrorBoundary';
import LoginPage from './pages/LoginPage';
import ForbiddenPage from './pages/ForbiddenPage';
import DashboardPage from './pages/DashboardPage';
import ClassesPage from './pages/ClassesPage';
import ClassDetailPage from './pages/ClassDetailPage';
import StudentsPage from './pages/StudentsPage';
import StudentProfilePage from './pages/StudentProfilePage';
import LibraryPage from './pages/LibraryPage';
import AssignmentsPage from './pages/AssignmentsPage';
import AssignmentCreatePage from './pages/AssignmentCreatePage';
import AssignmentDetailPage from './pages/AssignmentDetailPage';
import AssessmentsHubPage from './pages/AssessmentsHubPage';
import AssessmentCreatePage from './pages/AssessmentCreatePage';
import AssessmentDetailPage from './pages/AssessmentDetailPage';
import AssessmentSubmissionPage from './pages/AssessmentSubmissionPage';
import QuizzesPage from './pages/QuizzesPage';
import QuizBuilderPage from './pages/QuizBuilderPage';
import BatchesPage from './pages/BatchesPage';
import BatchCreatePage from './pages/BatchCreatePage';
import BatchDetailPage from './pages/BatchDetailPage';
import ReviewQueuePage from './pages/ReviewQueuePage';
import GlobalReviewQueuePage from './pages/GlobalReviewQueuePage';
import SubmissionReviewPage from './pages/SubmissionReviewPage';
import ReportsPage from './pages/ReportsPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';

function NotFoundPage() {
  return (
    <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
      <Card sx={{ maxWidth: 440, width: '100%' }}>
        <CardContent sx={{ textAlign: 'center', p: 3 }}>
          <Typography variant="h4" sx={{ fontWeight: 800, color: '#3B24B8', mb: 1 }}>
            404
          </Typography>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
            Không tìm thấy trang
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
            Đường dẫn bạn vừa truy cập không tồn tại trong Cổng Giáo viên.
          </Typography>
          <Button component={Link} to="/dashboard" variant="contained">
            Về trang tổng quan
          </Button>
        </CardContent>
      </Card>
    </Box>
  );
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      element={
        <AuthProvider>
          <AppErrorBoundary>
            <LayoutRoot />
          </AppErrorBoundary>
        </AuthProvider>
      }
    >
      <Route path="/login" element={<LoginPage />} />
      <Route path="/auth/continue" element={<LoginPage />} />
      <Route path="/403" element={<ForbiddenPage />} />

      <Route path="/" element={<Layout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="classes" element={<ClassesPage />} />
        <Route path="classes/:id" element={<ClassDetailPage />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="students/:id" element={<StudentProfilePage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="assignments" element={<AssignmentsPage />} />
        <Route path="assignments/create" element={<AssignmentCreatePage />} />
        <Route path="assignments/:id" element={<AssignmentDetailPage />} />
        <Route path="assessments" element={<AssessmentsHubPage />} />
        <Route path="assessments/create" element={<AssessmentCreatePage />} />
        <Route path="assessments/:id" element={<AssessmentDetailPage />} />
        <Route path="assessments/:id/submissions/:subId" element={<AssessmentSubmissionPage />} />
        <Route path="quizzes" element={<QuizzesPage />} />
        <Route path="quizzes/create" element={<QuizBuilderPage />} />
        <Route path="quizzes/:id" element={<QuizBuilderPage />} />
        <Route path="review" element={<GlobalReviewQueuePage />} />
        <Route path="batches" element={<BatchesPage />} />
        <Route path="batches/create" element={<BatchCreatePage />} />
        <Route path="batches/:id" element={<BatchDetailPage />} />
        <Route path="batches/:id/review" element={<ReviewQueuePage />} />
        <Route path="submissions/:id" element={<SubmissionReviewPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Route>,
  ),
);

function LayoutRoot() {
  const [offline, setOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return (
    <>
      {offline && (
        <Alert severity="warning" sx={{ borderRadius: 0 }}>
          Kết nối mạng đang bị gián đoạn. Vui lòng kiểm tra Internet trước khi lưu dữ liệu.
        </Alert>
      )}
      <Outlet />
    </>
  );
}

export function App() {
  return <RouterProvider router={router} />;
}

export default App;
