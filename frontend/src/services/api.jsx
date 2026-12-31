import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
});

api.interceptors.request.use((config) => {
  // Token may live in localStorage (Remember Me) or sessionStorage
  // (default login) - check both, otherwise authenticated endpoints
  // like CodeArena stats receive no Authorization header and 401.
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("user");

      if (window.location.pathname !== "/login") {
        // Remember where the user was headed so login can return there
        // (e.g. /codearena) instead of always landing on the dashboard.
        try { sessionStorage.setItem("redirect_after_login", window.location.pathname); } catch (e) { /* storage unavailable */ }
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (data) => api.post("/auth/login", data),
  register: (data) => api.post("/auth/register", data),
  forgotPassword: (data) => api.post("/auth/forgot-password", data),
  resetPassword: (data) => api.post("/auth/reset-password", data),
  adminLogin: (data) => api.post("/auth/admin/login", data),
};

export const studentAPI = {
  getDashboard: (id) => api.get(`/student/dashboard/${id}`),
  getProgress: (id) => api.get(`/student/progress/${id}`),
  analyze: (id) => api.post(`/student/analyze/${id}`),
  getLevel: (id) => api.get(`/student/level/${id}`),
  getCognitiveProfile: (id) =>
    api.get(`/student/cognitive-profile/${id}`),
  getPrediction: (id) => api.get(`/student/prediction/${id}`),
  getExplanation: (id) => api.get(`/student/explain/${id}`),
  getLearningPath: (id) =>
    api.get(`/student/learning-path/${id}`),
  generateLearningPath: (id) =>
    api.post(`/student/learning-path/generate/${id}`),
  getGamification: (id) =>
    api.get(`/student/gamification/${id}`),
  getNotifications: (id) =>
    api.get(`/student/notifications/${id}`),
  markNotificationRead: (id) =>
    api.put(`/student/notifications/mark-read/${id}`),
  markAllNotificationsRead: (id) =>
    api.put(`/student/notifications/mark-all-read/${id}`),
  chat: (data) => api.post("/student/chat", data),
  listChats: (studentId) => api.get(`/student/chats?student_id=${studentId}`),
  createChat: (data) => api.post("/student/chats", data),
  getChat: (sessionId) => api.get(`/student/chats/${sessionId}`),
  updateChat: (sessionId, data) => api.put(`/student/chats/${sessionId}`, data),
  deleteChat: (sessionId) => api.delete(`/student/chats/${sessionId}`),
  deleteAllChats: (studentId) => api.delete(`/student/chats/all/${studentId}`),
  sendMessage: (sessionId, message) => api.post(`/student/chats/${sessionId}/messages`, { message }),
  // AI Tutor upgrades: images, projects, library, documents
  generateImage: (data) => api.post('/student/tutor/generate-image', data, { timeout: 600000 }),
  listTutorImages: (studentId) => api.get(`/student/tutor-images?student_id=${studentId}`),
  deleteTutorImage: (imageId) => api.delete(`/student/tutor-images/${imageId}`),
  listTutorProjects: (studentId) => api.get(`/student/tutor-projects?student_id=${studentId}`),
  createTutorProject: (data) => api.post('/student/tutor-projects', data),
  deleteTutorProject: (projectId) => api.delete(`/student/tutor-projects/${projectId}`),
  listTutorLibrary: (studentId) => api.get(`/student/tutor-library?student_id=${studentId}`),
  saveTutorLibraryItem: (data) => api.post('/student/tutor-library', data),
  deleteTutorLibraryItem: (itemId) => api.delete(`/student/tutor-library/${itemId}`),
  extractTutorDocument: (formData) => api.post('/student/tutor-extract', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 }),
  transcribeAudio: (formData) => api.post('/student/tutor-transcribe', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
  getAdaptiveQuiz: (studentId, quizId, count) =>
    api.get(`/student/adaptive-quiz/${studentId}`, {
      params: {
        quiz_id: quizId,
        count,
      },
    }),
  getRecommendations: (id) =>
    api.get(`/student/recommendations/${id}`),
  youtubeSearch: (data) =>
    api.post('/student/youtube-search', data),
  getYoutubeDefaults: () =>
    api.get('/student/youtube-defaults'),
  // Video platform persistence
  listVideoHistory: () => api.get('/student/video-history'),
  saveVideoHistory: (data) => api.post('/student/video-history', data),
  listWatchLater: () => api.get('/student/watch-later'),
  toggleWatchLater: (data) => api.post('/student/watch-later', data),
  listFavoriteVideos: () => api.get('/student/favorite-videos'),
  toggleFavoriteVideo: (data) => api.post('/student/favorite-videos', data),
  listSearchHistory: () => api.get('/student/search-history'),
  saveSearchHistory: (data) => api.post('/student/search-history', data),
  clearSearchHistory: () => api.delete('/student/search-history/clear'),
};

export const quizAPI = {
  getAll: () => api.get("/quiz/all"),
  getById: (id, config) => api.get(`/quiz/${id}`, config),
  submit: (id, data) =>
    api.post(`/quiz/${id}/submit`, data),
  begin: (id, data, config) =>
    api.post(`/quiz/${id}/begin`, data, config),
  recordViolation: (id, data) =>
    api.post(`/quiz/${id}/violation`, data),
};

export const adminAPI = {
  getDashboard: () => api.get("/admin/dashboard"),
  getStudents: () => api.get("/admin/students"),
  getStudentDetail: (id) =>
    api.get(`/admin/students/${id}`),
  deleteStudent: (id) =>
    api.delete(`/admin/students/${id}`),
  createQuiz: (data) =>
    api.post("/admin/quiz/create", data),
  updateQuiz: (id, data) =>
    api.put(`/admin/quiz/${id}`, data),
  deleteQuiz: (id) =>
    api.delete(`/admin/quiz/${id}`),
  addQuestion: (data) =>
    api.post("/admin/question/add", data),
  updateQuestion: (id, data) =>
    api.put(`/admin/question/${id}`, data),
  deleteQuestion: (id) =>
    api.delete(`/admin/question/${id}`),
  getQuizQuestions: (id) =>
    api.get(`/admin/quiz/${id}/questions`),
  getTopics: () => api.get("/admin/topics"),
  addTopic: (data) =>
    api.post("/admin/topics", data),
  deleteTopic: (id) =>
    api.delete(`/admin/topics/${id}`),
  getAiInsights: () =>
    api.get("/admin/ai-insights"),
  getCategories: () => api.get("/admin/categories"),
  addCategory: (data) =>
    api.post("/admin/categories", data),
  updateCategory: (id, data) =>
    api.put(`/admin/categories/${id}`, data),
  deleteCategory: (id) =>
    api.delete(`/admin/categories/${id}`),
};

export const reportAPI = {
  download: (studentId) =>
    `${API_BASE_URL}/report/${studentId}`,
};

export const studyverseAPI = {
  imageAnswer: (formData) => api.post('/studyverse/image-answer', formData),
  pdfQA: (formData) => api.post('/studyverse/pdf-qa', formData),
  notes: (data) => api.post('/studyverse/notes', data),
  questions: (data) => api.post('/studyverse/questions', data),
  planner: (data) => api.post('/studyverse/planner', data),
  savePlan: (data) => api.post('/studyverse/plans', data),
  listPlans: () => api.get('/studyverse/plans'),
  deletePlan: (id) => api.delete(`/studyverse/plans/${id}`),
  skillRoadmap: (data) => api.post('/studyverse/skills', data),
  flashcards: (data) => api.post('/studyverse/flashcards', data),
  resumeAnalyze: (formData) => api.post('/studyverse/resume', formData),
  resumeAI: (data) => api.post('/studyverse/resume-builder/ai', data),
  saveResume: (data) => api.post('/studyverse/resumes', data),
  listResumes: () => api.get('/studyverse/resumes'),
  deleteResume: (id) => api.delete(`/studyverse/resumes/${id}`),
  codeExplain: (data) => api.post('/studyverse/code', data),
  translate: (data) => api.post('/studyverse/translate', data),
  assignmentGenerate: (data) => api.post('/studyverse/assignment-generate', data),
  interviewPrepare: (data) => api.post('/studyverse/interview-prepare', data),
  translationHistory: () => api.get('/studyverse/translation-history'),
  deleteTranslationHistory: (id) => api.delete(`/studyverse/translation-history/${id}`),
  clearTranslationHistory: () => api.delete('/studyverse/translation-history/clear'),
};

// Communication Coach API - independent module
export const communicationCoachAPI = {
  chat: (data) => api.post('/communication-coach/personality-chat', data),
  feedback: (data) => api.post('/communication-coach/feedback', data),
  analyzeSpeech: (data) => api.post('/communication-coach/analyze-speech', data),
  debate: (data) => api.post('/communication-coach/debate', data),
  saveHistory: (data) => api.post('/communication-coach/history', data),
  listHistory: (type) => api.get('/communication-coach/history', { params: type ? { type } : {} }),
  deleteHistory: (id) => api.delete(`/communication-coach/history/${id}`),
};

// CodeArena API - independent module
export const codeArenaAPI = {
  listProblems: (params) => api.get('/codearena/problems', { params }),
  getProblem: (slug) => api.get(`/codearena/problems/${slug}`),
  run: (data) => api.post('/codearena/run', data),
  submit: (data) => api.post('/codearena/submit', data),
  stats: () => api.get('/codearena/stats'),
  startAssessment: (data) => api.post('/codearena/assessments', data),
  recordViolation: (assessmentId, data) => api.post(`/codearena/assessments/${assessmentId}/violation`, data),
};

// College Assessment System API (multi-tenant, role-based)
export const collegeAPI = {
  publicColleges: () => api.get('/college/public-colleges'),
  listColleges: () => api.get('/college/colleges'),
  createCollege: (data) => api.post('/college/colleges', data),
  updateCollege: (id, data) => api.put(`/college/colleges/${id}`, data),
  deleteCollege: (id) => api.delete(`/college/colleges/${id}`),
  listAdmins: (params) => api.get('/college/admins', { params }),
  createAdminAccount: (data) => api.post('/college/admins', data),
  listStudents: (params) => api.get('/college/students', { params }),
  createStudent: (data) => api.post('/college/students', data),
  updateStudent: (id, data) => api.put(`/college/students/${id}`, data),
  deleteStudent: (id) => api.delete(`/college/students/${id}`),
  searchStudent: (email) => api.get('/college/students/search', { params: { email } }),
  assignStudent: (id, data) => api.put(`/college/students/${id}/assign`, data),
  listQuestions: (params) => api.get('/college/questions', { params }),
  createQuestion: (data) => api.post('/college/questions', data),
  updateQuestion: (id, data) => api.put(`/college/questions/${id}`, data),
  deleteQuestion: (id) => api.delete(`/college/questions/${id}`),
  uploadQuestions: (formData) => api.post('/college/questions/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
  parseQuestionUpload: (formData) => api.post('/college/questions/parse-upload', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
  listProgrammingQuestions: (params) => api.get('/college/programming-questions', { params }),
  createProgrammingQuestion: (data) => api.post('/college/programming-questions', data),
  updateProgrammingQuestion: (id, data) => api.put(`/college/programming-questions/${id}`, data),
  deleteProgrammingQuestion: (id) => api.delete(`/college/programming-questions/${id}`),
  parseProgrammingUpload: (formData) => api.post('/college/programming-questions/parse-upload', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 180000 }),
  importProgrammingQuestions: (data) => api.post('/college/programming-questions/import', data, { timeout: 180000 }),
  downloadProgrammingTemplate: () => api.get('/college/programming-questions/sample-template', { responseType: 'blob', timeout: 60000 }),
  downloadQuestionTemplate: () => api.get('/college/questions/sample-template', { responseType: 'blob', timeout: 60000 }),
  listProgrammingQuestions: (params) => api.get('/college/programming-questions', { params }),
  createProgrammingQuestion: (data) => api.post('/college/programming-questions', data),
  updateProgrammingQuestion: (id, data) => api.put(`/college/programming-questions/${id}`, data),
  deleteProgrammingQuestion: (id) => api.delete(`/college/programming-questions/${id}`),
  listAssessments: (params) => api.get('/college/assessments', { params }),
  createAssessment: (data) => api.post('/college/assessments', data),
  getAssessment: (id) => api.get(`/college/assessments/${id}`),
  updateAssessment: (id, data) => api.put(`/college/assessments/${id}`, data),
  deleteAssessment: (id) => api.delete(`/college/assessments/${id}`),
  assessmentResults: (id) => api.get(`/college/assessments/${id}/results`),
  assessmentProgress: (id) => api.get(`/college/assessments/${id}/student-progress`),
  assessmentStudentResult: (id, studentId) => api.get(`/college/assessments/${id}/student-result/${studentId}`),
  analytics: (params) => api.get('/college/analytics', { params }),
  exportResults: (id, format) => api.get(`/college/assessments/${id}/export`, { params: { format }, responseType: 'blob', timeout: 120000 }),
  studentAssessments: () => api.get('/college/student/assessments'),
  studentAssessment: (id) => api.get(`/college/student/assessments/${id}`),
  startStudentAttempt: (id) => api.post(`/college/student/assessments/${id}/start`, {}),
  submitStudentAssessment: (id, data) => api.post(`/college/student/assessments/${id}/submit`, data, { timeout: 600000 }),
  runStudentCode: (id, data) => api.post(`/college/student/assessments/${id}/run`, data, { timeout: 120000 }),
  recordStudentViolation: (id, data) => api.post(`/college/student/assessments/${id}/violation`, data, { timeout: 30000 }),
};

export default api;