import type { TeacherService } from './TeacherService';
import { SpringTeacherService } from './SpringTeacherService';

export const AppTeacherService: TeacherService = SpringTeacherService;
