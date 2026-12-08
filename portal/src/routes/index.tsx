import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute, RedirectHome } from './ProtectedRoute';
import { FullPageSpinner } from '@/components/common/States';
import { managementNav, studentNav } from '@/features/auth/navigation';

// Route-level code splitting keeps the first load small on mobile networks.
const AuthLayout = lazy(() => import('@/layouts/AuthLayout'));
const ManagementLayout = lazy(() => import('@/layouts/ManagementLayout'));
const StudentLayout = lazy(() => import('@/layouts/StudentLayout'));
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage'));
const lz = (f: () => Promise<{ default: React.ComponentType }>) => lazy(f);
const DashboardPage = lz(() => import('@/pages/management/DashboardPage'));
const CatalogPage = lz(() => import('@/pages/management/CatalogPage'));
const CoursesPage = lz(() => import('@/pages/management/CoursesPage'));
const FacultyPage = lz(() => import('@/pages/management/FacultyPage'));
const StudentsPage = lz(() => import('@/pages/management/StudentsPage'));
const EnrollmentsPage = lz(() => import('@/pages/management/EnrollmentsPage'));
const MaterialsPage = lz(() => import('@/pages/management/MaterialsPage'));
const EnquiriesPage = lz(() => import('@/pages/management/EnquiriesPage'));
const PaymentsPage = lz(() => import('@/pages/management/PaymentsPage'));
const BrowseCoursesPage = lz(() => import('@/pages/student/BrowseCoursesPage'));
const MyCoursesPage = lz(() => import('@/pages/student/MyCoursesPage'));
const CourseDetailPage = lz(() => import('@/pages/student/CourseDetailPage'));
const ClassesPage = lz(() => import('@/pages/student/ClassesPage'));
const SchedulePage = lz(() => import('@/pages/management/SchedulePage'));
const AttendancePage = lz(() => import('@/pages/management/AttendancePage'));
const AttendanceViewPage = lz(() => import('@/pages/student/AttendanceViewPage'));
const TestsPage = lz(() => import('@/pages/student/TestsPage'));
const TakeTestPage = lz(() => import('@/pages/student/TakeTestPage'));
const ResultPage = lz(() => import('@/pages/student/ResultPage'));
const PerformancePage = lz(() => import('@/pages/student/PerformancePage'));
const QuestionBankPage = lz(() => import('@/pages/management/QuestionBankPage'));
const MgmtTestsPage = lz(() => import('@/pages/management/TestsPage'));
const StudentPerformancePage = lz(() => import('@/pages/management/StudentPerformancePage'));
const AnnouncementsPage = lz(() => import('@/pages/management/MiscPages').then((m) => ({ default: m.AnnouncementsPage })));
const MyStudentsPage = lz(() => import('@/pages/management/MiscPages').then((m) => ({ default: m.MyStudentsPage })));
const ReportsPage = lz(() => import('@/pages/management/MiscPages').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lz(() => import('@/pages/management/MiscPages').then((m) => ({ default: m.SettingsPage })));
const StudentMaterialsPage = lz(() => import('@/pages/student/StudentExtras').then((m) => ({ default: m.StudentMaterialsPage })));
const StudentAnnouncementsPage = lz(() => import('@/pages/student/StudentExtras').then((m) => ({ default: m.StudentAnnouncementsPage })));
const PaymentHistoryPage = lz(() => import('@/pages/student/PaymentHistoryPage'));
const StudentOverview = lazy(() => import('@/pages/student/StudentOverview'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const ModulePlaceholder = lazy(() => import('@/pages/ModulePlaceholder'));
const NotFound = lazy(() => import('@/pages/NotFound'));

const placeholders = (items: typeof managementNav, base: string) =>
  [...new Set(items.filter((i) => i.phase && i.to !== base).map((i) => i.to))].map((to) => <Route key={to} path={to} element={<ModulePlaceholder />} />);

export default function AppRoutes() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        <Route path="/" element={<RedirectHome />} />
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>

        <Route element={<ProtectedRoute roles={['admin', 'teacher', 'staff']} />}>
          <Route element={<ManagementLayout />}>
            <Route path="/management" element={<DashboardPage />} />
            <Route path="/management/students" element={<StudentsPage />} />
            <Route path="/management/faculty" element={<FacultyPage />} />
            <Route path="/management/courses" element={<CoursesPage />} />
            <Route path="/management/my-courses" element={<CoursesPage />} />
            <Route path="/management/batches" element={<CoursesPage />} />
            <Route path="/management/subjects" element={<CatalogPage />} />
            <Route path="/management/enrollments" element={<EnrollmentsPage />} />
            <Route path="/management/materials" element={<MaterialsPage />} />
            <Route path="/management/enquiries" element={<EnquiriesPage />} />
            <Route path="/management/payments" element={<PaymentsPage />} />
            <Route path="/management/question-bank" element={<QuestionBankPage />} />
            <Route path="/management/tests" element={<MgmtTestsPage />} />
            <Route path="/management/performance" element={<StudentPerformancePage />} />
            <Route path="/management/announcements" element={<AnnouncementsPage />} />
            <Route path="/management/my-students" element={<MyStudentsPage />} />
            <Route path="/management/reports" element={<ReportsPage />} />
            <Route path="/management/settings" element={<SettingsPage />} />
            <Route path="/management/schedule" element={<SchedulePage />} />
            <Route path="/management/attendance" element={<AttendancePage />} />
            <Route path="/management/profile" element={<ProfilePage />} />
            {placeholders(managementNav, '/management')}
          </Route>
        </Route>

        <Route element={<ProtectedRoute roles={['student']} />}>
          <Route element={<StudentLayout />}>
            <Route path="/student" element={<StudentOverview />} />
            <Route path="/student/browse" element={<BrowseCoursesPage />} />
            <Route path="/student/courses" element={<MyCoursesPage />} />
            <Route path="/student/courses/:id" element={<CourseDetailPage />} />
            <Route path="/student/classes" element={<ClassesPage />} />
            <Route path="/student/timetable" element={<ClassesPage />} />
            <Route path="/student/payments" element={<PaymentHistoryPage />} />
            <Route path="/student/materials" element={<StudentMaterialsPage />} />
            <Route path="/student/announcements" element={<StudentAnnouncementsPage />} />
            <Route path="/student/attendance" element={<AttendanceViewPage />} />
            <Route path="/student/tests" element={<TestsPage />} />
            <Route path="/student/tests/take/:testId" element={<TakeTestPage />} />
            <Route path="/student/tests/result/:attemptId" element={<ResultPage />} />
            <Route path="/student/performance" element={<PerformancePage />} />
            <Route path="/student/profile" element={<ProfilePage />} />
            {placeholders(studentNav, '/student')}
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
