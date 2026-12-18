import React from 'react';

const has = (value) => String(value || '').trim().length > 0;

const filled = (items) => (Array.isArray(items) ? items.filter((item) => (
  item && Object.values(item).some((value) => String(value || '').trim())
)) : []);

const toList = (value) => {
  if (Array.isArray(value)) return value.map((item) => String(item || '').trim()).filter(Boolean);
  return String(value || '')
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
};

const textLines = (value) => String(value || '')
  .split(/\r?\n/)
  .map((line) => line.replace(/^[-*•]\s*/, '').trim())
  .filter(Boolean);

function Lines({ value, className = '' }) {
  const lines = textLines(value);
  if (!lines.length) return null;
  if (lines.length === 1) return <p className={className}>{lines[0]}</p>;
  return (
    <ul className={`sv-r-list ${className}`}>
      {lines.map((line, index) => <li key={index}>{line}</li>)}
    </ul>
  );
}

function SectionTitle({ children, className = '' }) {
  return <h2 className={`sv-r-section-title ${className}`}>{children}</h2>;
}

function Contact({ personal }) {
  const items = [
    personal.email,
    personal.phone,
    personal.location,
    personal.linkedin,
    personal.github,
    personal.portfolio,
  ].filter(has);
  if (!items.length) return null;
  return (
    <div className="sv-r-contact">
      {items.map((item, index) => <span key={index}>{item}</span>)}
    </div>
  );
}

function SkillsBlock({ skills }) {
  const groups = [
    ['Programming Languages', skills.programmingLanguages],
    ['Frameworks', skills.frameworks],
    ['Databases', skills.databases],
    ['Tools & Technologies', skills.tools],
    ['Other Technical Skills', skills.otherTechnicalSkills],
  ].map(([label, value]) => [label, toList(value)]).filter(([, values]) => values.length);
  if (!groups.length) return null;
  return (
    <div className="sv-r-skills">
      {groups.map(([label, values]) => (
        <div className="sv-r-skill-row" key={label}>
          <span className="sv-r-skill-label">{label}:</span>
          <span className="sv-r-skill-values">
            {values.map((value, index) => <span className="sv-r-skill-tag" key={index}>{value}</span>)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// PROFESSIONAL TWO-COLUMN TEMPLATE
// ============================================================

function TwoColumnTemplate({ data, fontFamily = 'Arial', fontSize = 11 }) {
  const personal = data?.personal || {};
  const profile = data?.profile || {};
  const education = filled(data?.education);
  const skills = data?.skills || {};
  const projects = filled(data?.projects);
  const experiences = filled(data?.experiences);
  const workshops = filled(data?.workshops);
  const awards = filled(data?.awards);
  const softSkills = data?.softSkills || [];

  const name = has(personal.fullName) ? personal.fullName : 'Your Name';
  const title = has(personal.professionalTitle) ? personal.professionalTitle : 'Professional Title';

  const renderContactItem = (label, value, icon) => {
    if (!has(value)) return null;
    return (
      <div key={label} className="tc-contact-item">
        <span className="tc-contact-icon">{icon}</span>
        <span className="tc-contact-value">{value}</span>
      </div>
    );
  };

  const renderSection = (title, icon, content) => {
    if (!content || (Array.isArray(content) && content.length === 0)) return null;
    return (
      <section key={title} className="tc-section">
        <div className="tc-section-header">
          <span className="tc-section-icon">{icon}</span>
          <span className="tc-section-title-text">{title}</span>
        </div>
        <div className="tc-section-body">{content}</div>
      </section>
    );
  };

  const contactItems = [
    renderContactItem('email', personal.email, '✉'),
    renderContactItem('phone', personal.phone, '☎'),
    renderContactItem('location', personal.location, '📍'),
    renderContactItem('linkedin', personal.linkedin, '🔗'),
    renderContactItem('github', personal.github, '🐙'),
    renderContactItem('portfolio', personal.portfolio, '🌐'),
  ].filter(Boolean);

  return (
    <div className="tc-resume-doc" style={{ fontFamily, fontSize: `${fontSize}px` }}>
      <header className="tc-header">
        <div className="tc-header-content">
          <h1 className="tc-name">{name}</h1>
          <div className="tc-title">{title}</div>
          <div className="tc-contact">{contactItems}</div>
        </div>
      </header>
      <div className="tc-columns">
        {/* LEFT COLUMN */}
        <div className="tc-column-left">
          {renderSection('Profile', '👤', (
            <div className="tc-content-block">
              {has(profile.professionalSummary) && (
                <p className="tc-paragraph">{profile.professionalSummary}</p>
              )}
              {has(profile.careerObjective) && (
                <div className="tc-mt-2">
                  <p className="tc-paragraph">{profile.careerObjective}</p>
                </div>
              )}
            </div>
          ))}
          {education.length > 0 && (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">🎓</span>
                <span className="tc-section-title-text">Education</span>
              </div>
              <div className="tc-section-body">
                {education.map((item, index) => (
                  <div key={index} className="tc-entry">
                    {has(item.degree) || has(item.department) && (
                      <div className="tc-entry-title">{item.degree || item.department || 'Degree'}</div>
                    )}
                    {has(item.college) && <div className="tc-entry-sub">{item.college}</div>}
                    {has(item.department) && <div className="tc-entry-sub">{item.department}</div>}
                    {has(item.year) || has(item.cgpa) && (
                      <div className="tc-entry-meta">{[item.year, item.cgpa].filter(has).join(' • ')}</div>
                    )}
                    {has(item.schoolName) && <div className="tc-entry-sub">{item.schoolName}</div>}
                    {has(item.higherSecondaryDetails) && (
                      <div className="tc-paragraph tc-small">{item.higherSecondaryDetails}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
          {awards.length > 0 && (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">🏆</span>
                <span className="tc-section-title-text">Awards & Certifications</span>
              </div>
              <div className="tc-section-body">
                {awards.map((item, index) => (
                  <div key={index} className="tc-entry tc-entry-compact">
                    <div className="tc-entry-title">{item.certificateName || 'Certification'}</div>
                    {has(item.organization) && <div className="tc-entry-sub">{item.organization}</div>}
                    {has(item.year) && <div className="tc-entry-meta">{item.year}</div>}
                  </div>
                ))}
              </div>
            </section>
          )}
          <div className="tc-section">
            <div className="tc-section-header">
              <span className="tc-section-icon">🛠</span>
              <span className="tc-section-title-text">Technical Skills</span>
            </div>
            <div className="tc-section-body">
              <SkillsBlock skills={skills} />
            </div>
          </div>
          {softSkills.some((s) => s && s.level) && (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">💪</span>
                <span className="tc-section-title-text">Soft Skills</span>
              </div>
              <div className="tc-section-body">
                <div className="tc-soft-skills">
                  {softSkills.filter((s) => s && s.level).map((item, index) => (
                    <div key={index} className="tc-soft-skill">
                      <span className="tc-soft-name">{item.name}</span>
                      <span className="tc-soft-level">{item.level}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <div className="tc-column-right">
          {has(profile.professionalSummary) || has(profile.careerObjective) ? null : (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">👤</span>
                <span className="tc-section-title-text">Profile</span>
              </div>
              <div className="tc-section-body">
                <div className="tc-content-block">
                  {has(profile.professionalSummary) && <p className="tc-paragraph">{profile.professionalSummary}</p>}
                  {has(profile.careerObjective) && <p className="tc-paragraph">{profile.careerObjective}</p>}
                </div>
              </div>
            </section>
          )}
          {workshops.length > 0 && (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">🎯</span>
                <span className="tc-section-title-text">Workshops & Hackathons</span>
              </div>
              <div className="tc-section-body">
                {workshops.map((item, index) => (
                  <div key={index} className="tc-entry">
                    <div className="tc-entry-title">{item.eventName || 'Event'}</div>
                    {has(item.organizer) && <div className="tc-entry-sub">{item.organizer}</div>}
                    {has(item.participationDetails) && <div className="tc-entry-meta">{item.participationDetails}</div>}
                    {has(item.achievements) && (
                      <div className="tc-paragraph tc-small">{item.achievements}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
          {projects.length > 0 && (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">💻</span>
                <span className="tc-section-title-text">Projects</span>
              </div>
              <div className="tc-section-body">
                {projects.map((item, index) => (
                  <div key={index} className="tc-entry">
                    <div className="tc-entry-title">{item.title || 'Project'}</div>
                    {has(item.technologies) && <div className="tc-entry-meta">{item.technologies}</div>}
                    {has(item.link) && <div className="tc-entry-sub tc-link">{item.link}</div>}
                    {has(item.description) && <p className="tc-paragraph tc-small">{item.description}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
          {experiences.length > 0 && (
            <section className="tc-section">
              <div className="tc-section-header">
                <span className="tc-section-icon">💼</span>
                <span className="tc-section-title-text">Experience</span>
              </div>
              <div className="tc-section-body">
                {experiences.map((item, index) => (
                  <div key={index} className="tc-entry">
                    <div className="tc-entry-title">{item.role || 'Role'}</div>
                    {has(item.company) && <div className="tc-entry-sub">{item.company}</div>}
                    {has(item.duration) && <div className="tc-entry-meta">{item.duration}</div>}
                    {has(item.description) && (
                      <div className="tc-paragraph tc-small">{textLines(item.description).map((line, i) => <li key={i}>{line}</li>)}</div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      <footer className="tc-footer">Built with PadiMate StudyVerse</footer>
    </div>
  );
}

// ============================================================
// SINGLE COLUMN TEMPLATES (Modern, ATS, Fresher, Developer)
// ============================================================

function ResumeTemplatePreview({ data, template = 'two-column', fontFamily = 'Arial', fontSize = 11 }) {
  if (template === 'two-column') {
    return <TwoColumnTemplate data={data} fontFamily={fontFamily} fontSize={fontSize} />;
  }

  const personal = data?.personal || {};
  const profile = data?.profile || {};
  const skills = data?.skills || {};
  const education = filled(data?.education);
  const projects = filled(data?.projects);
  const experiences = filled(data?.experiences);
  const workshops = filled(data?.workshops);
  const awards = filled(data?.awards);
  const softSkills = data?.softSkills || [];
  const languages = filled(data?.languages || []);

  const name = has(personal.fullName) ? personal.fullName : 'Your Name';
  const title = has(personal.professionalTitle) ? personal.professionalTitle : 'Professional Title';

  const renderSection = (title, icon, content) => {
    if (!content || (Array.isArray(content) && content.length === 0)) return null;
    return (
      <section key={title} className="sv-r-section">
        <SectionTitle>{title}</SectionTitle>
        <div className="sv-r-section-body">{content}</div>
      </section>
    );
  };

  const renderObjective = () => has(profile.careerObjective) && (
    <section className="sv-r-section" key="objective">
      <SectionTitle>Career Objective</SectionTitle>
      <p className="sv-r-paragraph">{profile.careerObjective}</p>
    </section>
  );

  const renderSummary = () => has(profile.professionalSummary) && (
    <section className="sv-r-section" key="summary">
      <SectionTitle>Professional Summary</SectionTitle>
      <p className="sv-r-paragraph">{profile.professionalSummary}</p>
    </section>
  );

  const renderEducation = () => education.length > 0 && (
    <section className="sv-r-section sv-r-education" key="education">
      <SectionTitle>Education</SectionTitle>
      {education.map((item, index) => (
        <div className="sv-r-entry" key={index}>
          <div className="sv-r-entry-head">
            <div>
              <h3 className="sv-r-entry-title">{item.degree || item.department || 'Degree'}</h3>
              <div className="sv-r-entry-sub">{[item.college, item.department].filter(has).join(' • ')}</div>
              {has(item.schoolName) && <div className="sv-r-entry-sub">{item.schoolName}</div>}
            </div>
            <div className="sv-r-entry-meta">{[item.year, item.cgpa].filter(has).join(' • ')}</div>
          </div>
          {has(item.higherSecondaryDetails) && (
            <div className="sv-r-block">
              <span className="sv-r-inline-label">Higher Secondary: </span>
              <Lines value={item.higherSecondaryDetails} />
            </div>
          )}
        </div>
      ))}
    </section>
  );

  const renderSkills = () => {
    const hasSkills = ['programmingLanguages', 'frameworks', 'databases', 'tools', 'otherTechnicalSkills']
      .some((key) => toList(skills[key]).length > 0);
    if (!hasSkills) return null;
    return (
      <section className="sv-r-section" key="skills">
        <SectionTitle>Technical Skills</SectionTitle>
        <div className="sv-r-skills">
          {[
            ['Programming Languages', skills.programmingLanguages],
            ['Frameworks', skills.frameworks],
            ['Databases', skills.databases],
            ['Tools & Technologies', skills.tools],
            ['Other Technical Skills', skills.otherTechnicalSkills],
          ].map(([label, value]) => {
            const vals = toList(value);
            if (!vals.length) return null;
            return (
              <div className="sv-r-skill-row" key={label}>
                <span className="sv-r-skill-label">{label}:</span>
                <span className="sv-r-skill-values">
                  {vals.map((value, index) => <span className="sv-r-skill-tag" key={index}>{value}</span>)}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  const renderProjects = () => projects.length > 0 && (
    <section className="sv-r-section" key="projects">
      <SectionTitle>Projects</SectionTitle>
      {projects.map((item, index) => (
        <div className="sv-r-entry" key={index}>
          <div className="sv-r-entry-head">
            <h3 className="sv-r-entry-title">{item.title || 'Project'}</h3>
            {has(item.technologies) && <div className="sv-r-entry-meta">{item.technologies}</div>}
            {has(item.link) && <div className="sv-r-entry-sub tc-link">{item.link}</div>}
          </div>
          {has(item.description) && <p className="sv-r-paragraph">{item.description}</p>}
        </div>
      ))}
    </section>
  );

  const renderExperience = () => experiences.length > 0 && (
    <section className="sv-r-section" key="experiences">
      <SectionTitle>Internship / Experience</SectionTitle>
      {experiences.map((item, index) => (
        <div className="sv-r-entry" key={index}>
          <div className="sv-r-entry-head">
            <div>
              <h3 className="sv-r-entry-title">{item.role || 'Role'}</h3>
              <div className="sv-r-entry-sub">{item.company}</div>
            </div>
            {has(item.duration) && <div className="sv-r-entry-meta">{item.duration}</div>}
          </div>
          <Lines value={item.description} />
        </div>
      ))}
    </section>
  );

  const renderWorkshops = () => workshops.length > 0 && (
    <section className="sv-r-section" key="workshops">
      <SectionTitle>Workshops & Hackathons</SectionTitle>
      {workshops.map((item, index) => (
        <div className="sv-r-entry" key={index}>
          <h3 className="sv-r-entry-title">{item.eventName || 'Event'}</h3>
          {has(item.organizer) && <div className="sv-r-entry-sub">{item.organizer}</div>}
          {has(item.participationDetails) && <div className="sv-r-entry-meta">{item.participationDetails}</div>}
          {has(item.achievements) && <p className="sv-r-paragraph tc-small">{item.achievements}</p>}
        </div>
      ))}
    </section>
  );

  const renderAwards = () => awards.length > 0 && (
    <section className="sv-r-section" key="awards">
      <SectionTitle>Awards & Certifications</SectionTitle>
      {awards.map((item, index) => (
        <div className="sv-r-entry sv-r-entry-compact" key={index}>
          <div className="sv-r-entry-head">
            <div>
              <h3 className="sv-r-entry-title">{item.certificateName || 'Certification'}</h3>
              {has(item.organization) && <div className="sv-r-entry-sub">{item.organization}</div>}
            </div>
            {has(item.year) && <div className="sv-r-entry-meta">{item.year}</div>}
          </div>
        </div>
      ))}
    </section>
  );

  const renderSoftSkills = () => {
    const filledSoft = softSkills.filter((s) => s && s.level);
    if (filledSoft.length === 0) return null;
    return (
      <section className="sv-r-section" key="softSkills">
        <SectionTitle>Soft Skills</SectionTitle>
        <div className="sv-r-skills">
          {filledSoft.map((item, index) => (
            <div className="sv-r-skill-row" key={index}>
              <span className="sv-r-skill-label">{item.name}:</span>
              <span className="sv-r-skill-values">
                <span className="sv-r-skill-tag">{item.level}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    );
  };

  const sections = [
    renderSummary(),
    renderObjective(),
    renderEducation(),
    renderSkills(),
    renderProjects(),
    renderExperience(),
    renderWorkshops(),
    renderAwards(),
    renderSoftSkills(),
  ];

  const isFresher = template === 'fresher';
  const ordered = isFresher
    ? [renderObjective(), renderSummary(), renderEducation(), renderSkills(), renderProjects(), renderExperience(), renderWorkshops(), renderAwards(), renderSoftSkills()]
    : sections;

  return (
    <div className={`sv-resume-doc sv-resume-template-${template}`} style={{ fontFamily, fontSize: `${fontSize}px` }}>
      <header className="sv-r-header">
        <div className="sv-r-header-main">
          <h1 className="sv-r-name">{name}</h1>
          <div className="sv-r-title">{title}</div>
          <Contact personal={personal} />
        </div>
      </header>
      <div className="sv-r-body">
        {ordered.filter(Boolean)}
        {!education.length && !projects.length && !experiences.length && !has(profile?.professionalSummary) && !has(profile?.careerObjective) && (
          <div className="sv-r-empty">Start filling in your details to see the live preview.</div>
        )}
      </div>
      <footer className="sv-r-footer">Built with PadiMate StudyVerse</footer>
    </div>
  );
}

export default ResumeTemplatePreview;
