import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { TimeSlotsProvider } from "@/contexts/TimeSlotsContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { DashboardLayout } from "@/components/DashboardLayout";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Grades from "./pages/Grades";
import Absences from "./pages/Absences";
import Schedule from "./pages/Schedule";
import Homework from "./pages/Homework";
import Messages from "./pages/Messages";
import TeacherStats from "./pages/TeacherStats";
import Lessons from "./pages/Lessons";
import Remarks from "./pages/Remarks";
import AdminUsers from "./pages/AdminUsers";
import AdminClasses from "./pages/AdminClasses";
import AdminSubjects from "./pages/AdminSubjects";
import AdminSchedule from "./pages/AdminSchedule";
import AdminTerms from "./pages/AdminTerms";
import AdminEditRequests from "./pages/AdminEditRequests";
import AdminRoles from "./pages/AdminRoles";
import AdminCurriculum from "./pages/AdminCurriculum";
import Curriculum from "./pages/Curriculum";
import MyLesson from "./pages/MyLesson";
import AdminTopics from "./pages/AdminTopics";
import AdminSchedules from "./pages/AdminSchedules";
import StudentTopics from "./pages/StudentTopics";
import SchoolInfo from "./pages/SchoolInfo";
import ClassView from "./pages/ClassView";
import TeacherSchoolStats from "./pages/TeacherSchoolStats";
import TeacherClassesStats from "./pages/TeacherClassesStats";
import TeacherTeachersStats from "./pages/TeacherTeachersStats";
import TeacherStudentsStats from "./pages/TeacherStudentsStats";
import StudentProfile from "./pages/StudentProfile";
import TeacherProfile from "./pages/TeacherProfile";
import AdminStudents from "./pages/AdminStudents";
import AdminStudentEdit from "./pages/AdminStudentEdit";
import Register from "./pages/Register";
import AdminSchoolInfo from "./pages/AdminSchoolInfo";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const Protected = ({ el, roles }: { el: JSX.Element; roles?: any[] }) => (
  <ProtectedRoute allowedRoles={roles}><DashboardLayout>{el}</DashboardLayout></ProtectedRoute>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster position="top-right" richColors />
      <BrowserRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
        <TimeSlotsProvider>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={<Protected el={<Dashboard />} />} />
            <Route path="/grades" element={<Protected el={<Grades />} />} />
            <Route path="/absences" element={<Protected el={<Absences />} />} />
            <Route path="/remarks" element={<Protected el={<Remarks />} />} />
            <Route path="/schedule" element={<Protected el={<Schedule />} />} />
            <Route path="/homework" element={<Protected el={<Homework />} />} />
            <Route path="/messages" element={<Protected el={<Messages />} />} />
            <Route path="/my-lesson" element={<Protected el={<MyLesson />} roles={["teacher", "admin"]} />} />
            <Route path="/lessons" element={<Protected el={<Lessons />} roles={["teacher", "admin"]} />} />
            <Route path="/teacher/stats" element={<Protected el={<TeacherStats />} roles={["teacher", "admin"]} />} />
            <Route path="/teacher/students-stats" element={<Protected el={<TeacherStudentsStats />} roles={["teacher"]} />} />
            <Route path="/teacher/classes-stats" element={<Protected el={<TeacherClassesStats />} roles={["teacher"]} />} />
            <Route path="/teacher/teachers-stats" element={<Protected el={<TeacherTeachersStats />} roles={["teacher"]} />} />
            <Route path="/teacher/school-stats" element={<Protected el={<TeacherSchoolStats />} roles={["teacher"]} />} />
            <Route path="/school-info" element={<Protected el={<SchoolInfo />} roles={["teacher", "admin", "student", "parent"]} />} />
            <Route path="/class/:id" element={<Protected el={<ClassView />} roles={["teacher", "admin"]} />} />
            <Route path="/student/:id" element={<Protected el={<StudentProfile />} roles={["student", "teacher", "admin"]} />} />
            <Route path="/admin/students" element={<Protected el={<AdminStudents />} roles={["admin"]} />} />
            <Route path="/admin/student/:id" element={<Protected el={<AdminStudentEdit />} roles={["admin", "teacher"]} />} />
            <Route path="/admin/users" element={<Protected el={<AdminUsers />} roles={["admin", "teacher"]} />} />
            <Route path="/teacher-profile/:id" element={<Protected el={<TeacherProfile />} roles={["admin", "teacher", "student"]} />} />
            <Route path="/admin/classes" element={<Protected el={<AdminClasses />} roles={["admin"]} />} />
            <Route path="/admin/subjects" element={<Protected el={<AdminSubjects />} roles={["admin"]} />} />
            <Route path="/admin/schedule" element={<Protected el={<AdminSchedule />} roles={["admin"]} />} />
            <Route path="/admin/schedules" element={<Protected el={<AdminSchedules />} roles={["admin"]} />} />
            <Route path="/admin/curriculum" element={<Protected el={<AdminCurriculum />} roles={["admin"]} />} />
            <Route path="/admin/school" element={<Protected el={<AdminSchoolInfo />} roles={["admin"]} />} />
            <Route path="/admin/terms" element={<Protected el={<AdminTerms />} roles={["admin"]} />} />
            <Route path="/admin/edit-requests" element={<Protected el={<AdminEditRequests />} roles={["admin"]} />} />
            <Route path="/admin/roles" element={<Protected el={<AdminRoles />} roles={["admin"]} />} />
            <Route path="/curriculum" element={<Protected el={<Curriculum />} />} />
            <Route path="/admin/topics" element={<Protected el={<AdminTopics />} roles={["admin"]} />} />
            <Route path="/topics" element={<Protected el={<StudentTopics />} />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
        </TimeSlotsProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
