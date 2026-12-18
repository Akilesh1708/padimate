import React from 'react';
import { Link } from 'react-router-dom';

const tools = [
  { emoji: '🖼️', icon: 'bi-image', title: 'Image-to-Answer', desc: 'Ask a question about any image and get an instant AI answer.', to: '/studyverse/image-answer', color: '#EF4444' },
  { emoji: '📄', icon: 'bi-file-earmark-text', title: 'PDF Q&A', desc: 'Chat with your PDFs and get answers with page references.', to: '/studyverse/pdf-qa', color: '#10B981' },
  { emoji: '📝', icon: 'bi-journal-text', title: 'Notes Generator', desc: 'Turn any topic into crisp, structured revision notes.', to: '/studyverse/notes', color: '#F59E0B' },
  { emoji: '❓', icon: 'bi-question-square', title: 'Question Generator', desc: 'Generate MCQs with explanations for exam practice.', to: '/studyverse/questions', color: '#8B5CF6' },
  { emoji: '📝', icon: 'bi-file-earmark-text', title: 'Assignment Generator', desc: 'Generate assignments based on topic and subject with introduction, examples and conclusion.', to: '/studyverse/planner', color: '#10B981' },
  { emoji: '💼', icon: 'bi-briefcase', title: 'Interview Preparation', desc: 'Technical and HR interview preparation with questions, answers and mock practice.', to: '/studyverse/flashcards', color: '#EF4444' },
  { emoji: '📄', icon: 'bi-file-person', title: 'Resume Builder', desc: 'Create a professional resume from scratch with AI assistance, templates, live preview, and PDF download.', to: '/studyverse/resume', color: '#6366F1' },
  { emoji: '💻', icon: 'bi-code-slash', title: 'Code Explainer', desc: 'Understand code line by line in English, Tamil or both.', to: '/studyverse/code', color: '#06B6D4' },
];

function StudyVerseHome() {
  return (
    <div className="min-vh-100 py-4" style={{ background: '#FFFFFF' }}>
      <div className="container">
        {/* Header */}
        <div className="card sv-page-header-card mb-4">
          <div className="sv-page-gradient p-4 p-md-5 text-white rounded-4">
            <div className="d-flex align-items-center gap-3 mb-3">
              <div className="sv-page-icon">
                <i className="bi bi-rocket-takeoff" style={{ fontSize: 24 }}></i>
              </div>
              <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', fontSize: 11 }}>8 AI tools in one place</span>
            </div>
            <h2 className="fw-bold mb-2" style={{ fontSize: 28 }}>🚀 StudyVerse</h2>
            <p className="mb-0" style={{ fontSize: 14, opacity: 0.92, maxWidth: 720 }}>
              Your all-in-one AI-powered learning workspace. Explore smart tools to learn, practice and improve your skills.
            </p>
          </div>
        </div>

        <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
          <h5 className="fw-bold mb-0" style={{ fontSize: 16 }}>Explore the toolkit</h5>
          <span style={{ fontSize: 12, color: '#6b7280' }}><i className="bi bi-lightning-charge me-1" style={{ color: '#F59E0B' }}></i>Pick a tool to get started</span>
        </div>

        {/* Card Grid */}
        <div className="row g-4">
          {tools.map((tool, index) => (
            <div className="col-12 col-sm-6 col-lg-4" key={tool.to}>
              <Link to={tool.to} className="sv-card-link" style={{ animationDelay: `${index * 0.05}s` }}>
                <div className="card sv-tool-card h-100 d-flex flex-column">
                  <div className="d-flex align-items-start justify-content-between mb-3">
                    <div className="sv-tool-icon" style={{ background: tool.color }}>
                      <i className={`bi ${tool.icon}`} style={{ fontSize: 21 }}></i>
                    </div>
                    <i className="bi bi-arrow-up-right" style={{ color: 'rgba(255,255,255,0.5)', fontSize: 16 }}></i>
                  </div>
                  <h6 className="fw-bold mb-1" style={{ fontSize: 14.5, color: '#fff' }}>{tool.emoji} {tool.title}</h6>
                  <p className="mb-0 flex-grow-1" style={{ fontSize: 12.5, color: '#D1D5DB', lineHeight: 1.5 }}>{tool.desc}</p>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default StudyVerseHome;
