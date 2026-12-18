import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import CollegeAdminLogin from './pages/college/CollegeAdminLogin';
import CollegeAdminDashboard from './pages/college/CollegeAdminDashboard';
import CollegeStudentAssessments from './pages/college/CollegeStudentAssessments';
import AdminLogin from './pages/AdminLogin';
import StudentDashboard from './pages/StudentDashboard';
import QuizList from './pages/QuizList';
import TakeQuiz from './pages/TakeQuiz';
import QuizResult from './pages/QuizResult';
import Report from './pages/Report';
import ChatTutor from './pages/ChatTutor';
import StudyVideos from './pages/StudyVideos';
import StudyVideoWatch from './pages/StudyVideoWatch';
import AdminDashboard from './pages/AdminDashboard';
import ManageStudents from './pages/ManageStudents';
import StudentDetail from './pages/StudentDetail';
import ManageQuizzes from './pages/ManageQuizzes';
import ManageQuestions from './pages/ManageQuestions';
import ManageCategories from './pages/ManageCategories';
import ManageTopics from './pages/ManageTopics';
import StudyVerseHome from './pages/studyverse/StudyVerseHome';
import ImageToAnswer from './pages/studyverse/ImageToAnswer';
import PdfQA from './pages/studyverse/PdfQA';
import NotesGenerator from './pages/studyverse/NotesGenerator';
import QuestionGenerator from './pages/studyverse/QuestionGenerator';
import AssignmentGenerator from './pages/studyverse/AssignmentGenerator';
import InterviewPreparation from './pages/studyverse/InterviewPreparation';
import ResumeBuilder from './pages/studyverse/ResumeBuilder';
import CodeExplainer from './pages/studyverse/CodeExplainer';
import LanguageTranslator from './pages/studyverse/LanguageTranslator';
import CommunicationCoach from './pages/communication-coach/CommunicationCoach';
import CodeArena from './pages/codearena/CodeArena';
import Recommendations from './pages/Recommendations';
import Settings from './pages/Settings';
import './assets/styles.css';

function StudentLayout({ children }) {
  return (
    <div className="student-shell" style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div className="student-content" style={{ flex: 1, overflow: 'auto' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <div className="app">
        <Routes>
          <Route path="/login" element={<><Navbar /><Login /></>} />
          <Route path="/register" element={<><Navbar /><Register /></>} />
          <Route path="/forgot-password" element={<><Navbar /><ForgotPassword /></>} />
          <Route path="/college-admin/login" element={<CollegeAdminLogin />} />
          <Route path="/college-admin" element={<CollegeAdminDashboard />} />
          <Route path="/college-assessments" element={<ProtectedRoute><StudentLayout><CollegeStudentAssessments /></StudentLayout></ProtectedRoute>} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/dashboard" element={<ProtectedRoute><StudentLayout><StudentDashboard /></StudentLayout></ProtectedRoute>} />
          <Route path="/study-videos" element={<ProtectedRoute><StudentLayout><StudyVideos /></StudentLayout></ProtectedRoute>} />
          <Route path="/study-videos/watch/:videoId" element={<ProtectedRoute><StudentLayout><StudyVideoWatch /></StudentLayout></ProtectedRoute>} />
          <Route path="/videos" element={<ProtectedRoute><StudentLayout><StudyVideos /></StudentLayout></ProtectedRoute>} />
          <Route path="/quizzes" element={<ProtectedRoute><StudentLayout><QuizList /></StudentLayout></ProtectedRoute>} />
          {/* Assessment runs without the sidebar/navigation shell (full-screen mode) */}
          <Route path="/quiz/:id" element={<ProtectedRoute><TakeQuiz /></ProtectedRoute>} />
          <Route path="/quiz/result/:id" element={<ProtectedRoute><StudentLayout><QuizResult /></StudentLayout></ProtectedRoute>} />
          <Route path="/report" element={<ProtectedRoute><StudentLayout><Report /></StudentLayout></ProtectedRoute>} />
          <Route path="/tutor" element={<ProtectedRoute><StudentLayout><ChatTutor /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse" element={<ProtectedRoute><StudentLayout><StudyVerseHome /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/image-answer" element={<ProtectedRoute><StudentLayout><ImageToAnswer /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/pdf-qa" element={<ProtectedRoute><StudentLayout><PdfQA /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/notes" element={<ProtectedRoute><StudentLayout><NotesGenerator /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/questions" element={<ProtectedRoute><StudentLayout><QuestionGenerator /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/planner" element={<ProtectedRoute><StudentLayout><AssignmentGenerator /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/flashcards" element={<ProtectedRoute><StudentLayout><InterviewPreparation /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/resume" element={<ProtectedRoute><StudentLayout><ResumeBuilder /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/code" element={<ProtectedRoute><StudentLayout><CodeExplainer /></StudentLayout></ProtectedRoute>} />
          <Route path="/studyverse/translate" element={<ProtectedRoute><StudentLayout><LanguageTranslator /></StudentLayout></ProtectedRoute>} />
          <Route path="/communication-coach" element={<ProtectedRoute><StudentLayout><CommunicationCoach /></StudentLayout></ProtectedRoute>} />
          <Route path="/codearena" element={<ProtectedRoute><StudentLayout><CodeArena /></StudentLayout></ProtectedRoute>} />
          <Route path="/recommendations" element={<ProtectedRoute><StudentLayout><Recommendations /></StudentLayout></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><StudentLayout><Settings /></StudentLayout></ProtectedRoute>} />
          <Route path="/admin/dashboard" element={<ProtectedRoute adminOnly><Navbar /><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/students" element={<ProtectedRoute adminOnly><Navbar /><ManageStudents /></ProtectedRoute>} />
          <Route path="/admin/students/:id" element={<ProtectedRoute adminOnly><Navbar /><StudentDetail /></ProtectedRoute>} />
          <Route path="/admin/quizzes" element={<ProtectedRoute adminOnly><Navbar /><ManageQuizzes /></ProtectedRoute>} />
          <Route path="/admin/questions/:quizId" element={<ProtectedRoute adminOnly><Navbar /><ManageQuestions /></ProtectedRoute>} />
          <Route path="/admin/categories" element={<ProtectedRoute adminOnly><Navbar /><ManageCategories /></ProtectedRoute>} />
          <Route path="/admin/topics" element={<ProtectedRoute adminOnly><Navbar /><ManageTopics /></ProtectedRoute>} />
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
