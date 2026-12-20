import { createBrowserRouter, createRoutesFromElements, Route, Navigate, RouterProvider } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { UsersPage } from './pages/UsersPage';
import { UserDetailPage } from './pages/UserDetailPage';
import { ClassesPage } from './pages/ClassesPage';
import { ClassDetailPage } from './pages/ClassDetailPage';
import { LessonsPage } from './pages/LessonsPage';
import { LessonEditorPage } from './pages/LessonEditorPage';
import { LessonPreviewPage } from './pages/LessonPreviewPage';
import { AuditPage } from './pages/AuditPage';
import { RecognitionAnalyticsPage } from './pages/RecognitionAnalyticsPage';
import { OrganizationAnalyticsPage } from './pages/OrganizationAnalyticsPage';
import { LearningAnalyticsPage } from './pages/LearningAnalyticsPage';
import { UsageAnalytics } from './pages/UsageAnalytics';
import { StatusPage } from './pages/StatusPage';
import { AdminLayout } from './components/layout/AdminLayout';
import { ProtectedRoute } from './components/common/ProtectedRoute';
const router = createBrowserRouter(createRoutesFromElements(
  <>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/auth/continue" element={<LoginPage />} />
    <Route path="/403" element={<StatusPage code="403" />} />
    <Route path="/session-expired" element={<StatusPage code="expired" />} />
    <Route path="/" element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
      <Route index element={<Navigate to="/dashboard" replace />} />
      <Route path="admin" element={<Navigate to="/dashboard" replace />} />
      <Route path="dashboard" element={<DashboardPage />} />
      <Route path="users" element={<UsersPage />} />
      <Route path="users/:userId" element={<UserDetailPage />} />
      <Route path="classes" element={<ClassesPage />} />
      <Route path="classes/:classId" element={<ClassDetailPage />} />
      <Route path="lessons" element={<LessonsPage />} />
      <Route path="lessons/new" element={<LessonEditorPage />} />
      <Route path="lessons/:lessonId/edit" element={<LessonEditorPage />} />
      <Route path="lessons/:lessonId/preview" element={<LessonPreviewPage />} />
      <Route path="audit" element={<AuditPage />} />
      <Route path="analytics/organization" element={<OrganizationAnalyticsPage />} />
      <Route path="analytics/learning" element={<LearningAnalyticsPage />} />
      <Route path="usage/analytics" element={<UsageAnalytics />} />
      <Route path="recognition/analytics" element={<RecognitionAnalyticsPage />} />
      <Route path="*" element={<StatusPage />} />
    </Route>
  </>,
));

export function App() {
  return <RouterProvider router={router} />;
}
