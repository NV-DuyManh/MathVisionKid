import { createBrowserRouter, createRoutesFromElements, Navigate, Outlet, Route, RouterProvider } from 'react-router-dom';
import Layout from './components/layout/Layout';
import { AuthProvider } from './components/layout/AuthContext';
import LoginPage from './pages/LoginPage';
import ForbiddenPage from './pages/ForbiddenPage';
import DashboardPage from './pages/DashboardPage';
import ClassesPage from './pages/ClassesPage';
import ClassDetailPage from './pages/ClassDetailPage';
import AssignmentsPage from './pages/AssignmentsPage';
import AssignmentCreatePage from './pages/AssignmentCreatePage';
import BatchesPage from './pages/BatchesPage';
import BatchCreatePage from './pages/BatchCreatePage';
import BatchDetailPage from './pages/BatchDetailPage';
import ReviewQueuePage from './pages/ReviewQueuePage';
import SubmissionReviewPage from './pages/SubmissionReviewPage';
import SettingsPage from './pages/SettingsPage';
import WorkspacePlaceholderPage from './pages/WorkspacePlaceholderPage';

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route
      element={
        <AuthProvider>
          <Outlet />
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
        <Route
          path="students"
          element={
            <WorkspacePlaceholderPage
              title="Học sinh"
              description="Quản lý danh sách học sinh, hồ sơ tiến độ và lỗi thường gặp theo lớp."
              emptyTitle="Danh sách học sinh theo lớp sẽ mở ở Ngày 2"
              emptyDescription="Hiện tại bạn có thể xem danh sách học sinh trong từng lớp tại mục Lớp học."
            />
          }
        />
        <Route
          path="library"
          element={
            <WorkspacePlaceholderPage
              title="Thư viện bài"
              description="Kho bài học và bài luyện Khối 1–5 để đưa vào bài giao hoặc Quiz."
              emptyTitle="Thư viện bài dành cho giáo viên sẽ mở ở Ngày 4"
              emptyDescription="Khung điều hướng và phân quyền đã sẵn sàng cho kho bài học từ backend."
            />
          }
        />
        <Route path="assignments" element={<AssignmentsPage />} />
        <Route path="assignments/create" element={<AssignmentCreatePage />} />
        <Route
          path="quizzes"
          element={
            <WorkspacePlaceholderPage
              title="Quiz"
              description="Soạn câu hỏi trắc nghiệm và điền số theo Khối 1–5."
              emptyTitle="Trình tạo Quiz giáo viên sẽ mở ở Ngày 4"
              emptyDescription="Sau khi hoàn thiện ở Ngày 4, danh sách Quiz thật của lớp sẽ hiển thị tại đây."
            />
          }
        />
        <Route path="batches" element={<BatchesPage />} />
        <Route path="batches/create" element={<BatchCreatePage />} />
        <Route path="batches/:id" element={<BatchDetailPage />} />
        <Route path="batches/:id/review" element={<ReviewQueuePage />} />
        <Route path="submissions/:id" element={<SubmissionReviewPage />} />
        <Route
          path="reports"
          element={
            <WorkspacePlaceholderPage
              title="Kết quả học tập"
              description="Phân tích tiến bộ, bản đồ nhiệt theo chủ đề và cảnh báo sớm."
              emptyTitle="Báo cáo chi tiết sẽ mở ở Ngày 5"
              emptyDescription="Số liệu tổng hợp hằng ngày hiện có sẵn trên Trang chủ Tổng quan."
            />
          }
        />
        <Route
          path="notifications"
          element={
            <WorkspacePlaceholderPage
              title="Thông báo"
              description="Cảnh báo bài chờ duyệt, khiếu nại và tiến độ học tập."
              emptyTitle="Trung tâm thông báo sẽ hoàn thiện ở Ngày 5"
              emptyDescription="Các bài đang chờ duyệt hiện được gắn huy hiệu trực tiếp trên thanh bên và chuông thông báo."
            />
          }
        />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Route>,
  ),
);

function App() {
  return <RouterProvider router={router} />;
}

export default App;
