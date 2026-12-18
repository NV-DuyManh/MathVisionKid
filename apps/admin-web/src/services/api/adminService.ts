import { apiClient } from './apiClient';
import type {
  AdminDashboardResponse,
  AdminUserResponse,
  CreateUserRequest,
  UpdateUserRequest,
  ResetPasswordRequest,
  ResetPasswordResponse,
  AdminClassResponse,
  CreateClassRequest,
  UpdateClassRequest,
  AssignTeacherRequest,
  AdminAuditEventResponse,
  Page,
  StudentGradeStatus,
  LessonChapterSummary,
  AdminLessonSummary,
  AdminLessonDetail,
  CreateLessonRequest,
  UpdateLessonRequest,
  PublishLessonRequest,
  HideLessonRequest,
} from '../../types';

export interface DashboardActivityDay {
  date: string;
  students: number;
  teachers: number;
  classes: number;
}

export const adminService = {
  // Dashboard
  async getDashboard(): Promise<AdminDashboardResponse> {
    const { data } = await apiClient.get<AdminDashboardResponse>('/admin/dashboard');
    return data;
  },
  async getDashboardActivity(days: 7 | 30 | 90, signal?: AbortSignal) {
    const { data } = await apiClient.get<{ days: DashboardActivityDay[] }>('/admin/dashboard/activity', {
      params: { days }, signal,
    });
    return data;
  },

  // Users
  async getUsers(params?: {
    role?: string;
    active?: boolean;
    query?: string;
    page?: number;
    size?: number;
  }): Promise<Page<AdminUserResponse>> {
    const { data } = await apiClient.get<Page<AdminUserResponse>>('/admin/users', { params });
    return data;
  },

  async getUser(userId: string): Promise<AdminUserResponse> {
    const { data } = await apiClient.get<AdminUserResponse>(`/admin/users/${userId}`);
    return data;
  },

  async getStudentGrade(userId: string, signal?: AbortSignal): Promise<StudentGradeStatus> {
    return (await apiClient.get<StudentGradeStatus>(`/admin/users/${userId}/grade`, { signal })).data;
  },

  async createUser(payload: CreateUserRequest): Promise<AdminUserResponse> {
    const { data } = await apiClient.post<AdminUserResponse>('/admin/users', payload);
    return data;
  },

  async updateUser(userId: string, payload: UpdateUserRequest): Promise<AdminUserResponse> {
    const { data } = await apiClient.patch<AdminUserResponse>(`/admin/users/${userId}`, payload);
    return data;
  },

  async disableUser(userId: string): Promise<void> {
    await apiClient.post(`/admin/users/${userId}/disable`);
  },

  async enableUser(userId: string): Promise<void> {
    await apiClient.post(`/admin/users/${userId}/enable`);
  },

  async resetPassword(
    userId: string,
    payload?: ResetPasswordRequest
  ): Promise<ResetPasswordResponse> {
    const { data } = await apiClient.post<ResetPasswordResponse>(
      `/admin/users/${userId}/reset-password`,
      payload || {}
    );
    return data;
  },

  // Classes
  async getClasses(params?: {
    query?: string;
    gradeLevel?: number;
    academicYear?: string;
    page?: number;
    size?: number;
  }): Promise<Page<AdminClassResponse>> {
    const { data } = await apiClient.get<Page<AdminClassResponse>>('/admin/classes', { params });
    return data;
  },

  async getClass(classId: string): Promise<AdminClassResponse> {
    const { data } = await apiClient.get<AdminClassResponse>(`/admin/classes/${classId}`);
    return data;
  },

  async createClass(payload: CreateClassRequest): Promise<AdminClassResponse> {
    const { data } = await apiClient.post<AdminClassResponse>('/admin/classes', payload);
    return data;
  },

  async updateClass(classId: string, payload: UpdateClassRequest): Promise<AdminClassResponse> {
    const { data } = await apiClient.patch<AdminClassResponse>(`/admin/classes/${classId}`, payload);
    return data;
  },

  async assignTeacher(classId: string, payload: AssignTeacherRequest): Promise<AdminClassResponse> {
    const { data } = await apiClient.put<AdminClassResponse>(
      `/admin/classes/${classId}/teacher`,
      payload
    );
    return data;
  },

  async addStudentToClass(classId: string, studentId: string): Promise<AdminClassResponse> {
    const { data } = await apiClient.post<AdminClassResponse>(
      `/admin/classes/${classId}/students/${studentId}`
    );
    return data;
  },

  async removeStudentFromClass(classId: string, studentId: string): Promise<AdminClassResponse> {
    const { data } = await apiClient.delete<AdminClassResponse>(
      `/admin/classes/${classId}/students/${studentId}`
    );
    return data;
  },

  // Audit
  async getAudit(params?: {
    eventType?: string;
    page?: number;
    size?: number;
  }): Promise<Page<AdminAuditEventResponse>> {
    const { data } = await apiClient.get<Page<AdminAuditEventResponse>>('/admin/audit', { params });
    return data;
  },

  // Lessons
  async getLessonChapters(gradeLevel?: number): Promise<LessonChapterSummary[]> {
    const { data } = await apiClient.get<LessonChapterSummary[]>('/admin/lessons/chapters', {
      params: gradeLevel ? { gradeLevel } : undefined,
    });
    return data;
  },

  async getLessons(params?: {
    gradeLevel?: number;
    chapterId?: string;
    status?: string;
    query?: string;
    page?: number;
    size?: number;
  }): Promise<Page<AdminLessonSummary>> {
    const { data } = await apiClient.get<Page<AdminLessonSummary>>('/admin/lessons', { params });
    return data;
  },

  async getLesson(lessonId: string): Promise<AdminLessonDetail> {
    const { data } = await apiClient.get<AdminLessonDetail>(`/admin/lessons/${lessonId}`);
    return data;
  },

  async createLesson(payload: CreateLessonRequest): Promise<AdminLessonDetail> {
    const { data } = await apiClient.post<AdminLessonDetail>('/admin/lessons', payload);
    return data;
  },

  async updateLesson(lessonId: string, payload: UpdateLessonRequest): Promise<AdminLessonDetail> {
    const { data } = await apiClient.put<AdminLessonDetail>(`/admin/lessons/${lessonId}`, payload);
    return data;
  },

  async publishLesson(lessonId: string, payload: PublishLessonRequest): Promise<AdminLessonDetail> {
    const { data } = await apiClient.post<AdminLessonDetail>(`/admin/lessons/${lessonId}/publish`, payload);
    return data;
  },

  async hideLesson(lessonId: string, payload?: HideLessonRequest): Promise<AdminLessonDetail> {
    const { data } = await apiClient.post<AdminLessonDetail>(`/admin/lessons/${lessonId}/hide`, payload || {});
    return data;
  },
};
