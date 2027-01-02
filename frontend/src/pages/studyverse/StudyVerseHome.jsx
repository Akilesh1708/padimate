import React from 'react';
import { Link } from 'react-router-dom';
import './studyverse.css';

const TOOLS = [
  {
    to: '/studyverse/image-answer',
    num: '01',
    icon: 'bi-image',
    title: 'Image-to-Answer',
    desc: 'Drop a photo, diagram or question sheet and get a step-by-step answer with explanation.',
    tags: ['Drag & drop', 'Vision AI'],
    tone: 'coral',
    span: 'wide',
  },
  {
    to: '/studyverse/pdf-qa',
    num: '02',
    icon: 'bi-file-earmark-text',
    title: 'PDF Q&A',
    desc: 'Read your PDF side by side and chat with it. Answers stay grounded in the document with page references.',
    tags: ['Document viewer', 'Page citations'],
    tone: 'emerald',
    span: 'tall',
  },
  {
    to: '/studyverse/notes',
    num: '03',
    icon: 'bi-journal-richtext',
    title: 'Notes Generator',
    desc: 'Turn any topic into Short, Medium or Detailed notes you can edit, copy and download as PDF.',
    tags: ['Short & Medium', 'PDF export'],
    tone: 'amber',
    span: '',
  },
  {
    to: '/studyverse/questions',
    num: '04',
    icon: 'bi-patch-question',
    title: 'Question Generator',
    desc: 'Build custom practice sets — Easy, Medium or Hard, MCQs and descriptive — with answers and explanations revealed separately.',
    tags: ['MCQ + written', 'Answer reveal'],
    tone: 'violet',
    span: 'wide',
  },
  {
    to: '/studyverse/planner',
    num: '05',
    icon: 'bi-file-earmark-richtext',
    title: 'Assignment Generator',
    desc: 'A professional writing studio with page count, fonts, live A4 preview, editing and clean PDF export.',
    tags: ['Live preview', 'Custom fonts'],
    tone: 'sky',
    span: '',
  },
  {
    to: '/studyverse/resume',
    num: '06',
    icon: 'bi-person-vcard',
    title: 'Resume Builder',
    desc: 'Build a resume section by section, switch between modern templates, let AI polish it and export a crisp PDF.',
    tags: ['5 templates', 'AI polish'],
    tone: 'indigo',
    span: 'tall',
  },
  {
    to: '/studyverse/code',
    num: '07',
    icon: 'bi-terminal',
    title: 'Code Explainer',
    desc: 'Paste code into a syntax-highlighted editor and get a line-by-line walkthrough in English, Tamil and Thanglish plus a breakdown table.',
    tags: ['English first', 'Tamil & Tanglish'],
    tone: 'cyan',
    span: 'wide',
  },
  {
    to: '/studyverse/flashcards',
    num: '08',
    icon: 'bi-mic',
    title: 'Interview Preparation',
    desc: 'Practise one question at a time for your role and topic — model answers, explanations and a performance report at the end.',
    tags: ['Role-based', 'Mock report'],
    tone: 'rose',
    span: '',
  },
];

function StudyVerseHome() {
  return (
    <div className="sv-home-page">
      <div className="sv-home-shell">
        <header className="sv-home-hero">
          <div className="sv-home-hero-copy">
            <span className="sv-home-eyebrow"><i className="bi bi-stars" aria-hidden="true"></i> 8 AI-powered study tools</span>
            <h1>StudyVerse</h1>
            <p>One workspace, eight specialised tools. Each one is designed for a different study moment — understanding, reading, revising, practising, writing and preparing for interviews.</p>
            <div className="sv-home-hero-actions">
              <a href="#sv-home-tools" className="sv-home-cta">
                <i className="bi bi-grid-3x3-gap" aria-hidden="true"></i> Explore tools
              </a>
              <Link to="/studyverse/notes" className="sv-home-cta is-ghost">
                <i className="bi bi-lightning-charge" aria-hidden="true"></i> Start with Notes
              </Link>
            </div>
          </div>
          <div className="sv-home-hero-art" aria-hidden="true">
            <div className="sv-home-art-card is-a"><i className="bi bi-image"></i><span>Image → Answer</span></div>
            <div className="sv-home-art-card is-b"><i className="bi bi-file-earmark-text"></i><span>Chat with PDF</span></div>
            <div className="sv-home-art-card is-c"><i className="bi bi-terminal"></i><span>Explain code</span></div>
            <div className="sv-home-art-card is-d"><i className="bi bi-person-vcard"></i><span>Build resume</span></div>
            <div className="sv-home-art-glow"></div>
          </div>
        </header>

        <div className="sv-home-strip">
          <div><strong>8</strong><span>Purpose-built tools</span></div>
          <div><strong>PDF</strong><span>Export where it matters</span></div>
          <div><strong>AI</strong><span>Real generated content</span></div>
          <div><strong>EN · தமிழ்</strong><span>Multi-language support</span></div>
        </div>

        <div className="sv-home-section-head" id="sv-home-tools">
          <h2>Choose your workspace</h2>
          <p>Every tool has its own layout and workflow — pick the one that fits what you are doing right now.</p>
        </div>

        <div className="sv-home-grid">
          {TOOLS.map((tool, index) => (
            <Link
              key={tool.to}
              to={tool.to}
              className={`sv-home-tool is-${tool.tone}${tool.span ? ` is-${tool.span}` : ''}`}
              style={{ animationDelay: `${index * 0.05}s` }}
            >
              <div className="sv-home-tool-top">
                <span className="sv-home-tool-num">{tool.num}</span>
                <span className="sv-home-tool-icon"><i className={`bi ${tool.icon}`} aria-hidden="true"></i></span>
              </div>
              <h3>{tool.title}</h3>
              <p>{tool.desc}</p>
              <div className="sv-home-tool-foot">
                <div className="sv-home-tool-tags">
                  {tool.tags.map((tag) => <span key={tag}>{tag}</span>)}
                </div>
                <span className="sv-home-tool-go" aria-hidden="true"><i className="bi bi-arrow-right"></i></span>
              </div>
            </Link>
          ))}
        </div>

        <div className="sv-home-note">
          <i className="bi bi-shield-check" aria-hidden="true"></i>
          <p>All tools run on PadiMate&apos;s existing AI backend. Your saved resumes and generated notes stay tied to your account or this device.</p>
        </div>
      </div>
    </div>
  );
}

export default StudyVerseHome;
