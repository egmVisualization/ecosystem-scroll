import { useRef, useState } from 'react'
import { VIEWS, LEVELS, PLURAL, assessments, headline, levelCounts } from './mapData'
import ResponsiveLevelBars from './LevelBars'
import ResponsiveAssessmentMap from './AssessmentMap'
import './App.css'

export default function App() {
  const [view, setView] = useState('All')
  const mapSectionRef = useRef(null)

  // Clicking a bar shows that level on the map and scrolls down to it
  function showLevel(level) {
    setView(level)
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    mapSectionRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <main className="story">
      {/* ===== Opening ===== */}
      <header className="story-header">
        <h1>Local news ecosystem assessments</h1>
        <p className="lede">
          Since {headline.firstYear}, Impact Architects has studied how people get local news
          and information in cities, counties, states, and multi-county regions across the
          United States.
        </p>
      </header>

      {/* ===== Headline numbers ===== */}
      <section className="numbers" aria-label="At a glance">
        <div className="number">
          <span className="figure">{headline.assessments}</span>
          <span className="figure-label">ecosystem assessments</span>
          {headline.inProgress > 0 && (
            <span className="figure-note">including {headline.inProgress} in progress</span>
          )}
        </div>
        <div className="number">
          <span className="figure">{headline.clients}</span>
          <span className="figure-label">clients</span>
        </div>
        <div className="number">
          <span className="figure">{headline.states}</span>
          <span className="figure-label">states</span>
          {headline.includesDC && <span className="figure-note">plus Washington, D.C.</span>}
        </div>
      </section>

      {/* ===== Bar chart ===== */}
      <section className="story-section">
        <h2>Assessments by geographic level</h2>
        <p className="section-note">
          Regions combine several counties, sometimes across state lines. Select a bar to see
          those places on the map.
        </p>
        <ResponsiveLevelBars
          data={levelCounts}
          selected={LEVELS.includes(view) ? view : null}
          onSelect={showLevel}
        />
      </section>

      {/* ===== Map ===== */}
      <section className="story-section" ref={mapSectionRef}>
        <h2>Where we’ve worked</h2>

        <div className="view-toggle" role="group" aria-label="Map view">
          {VIEWS.map(v => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {PLURAL[v]}
            </button>
          ))}
        </div>

        <ResponsiveAssessmentMap view={view} />

        {/* The full list: readable on any screen, and usable without a mouse */}
        <details className="assessment-list">
          <summary>See all {assessments.length} assessments as a list</summary>
          {LEVELS.map(level => (
            <div key={level} className="list-group">
              <h3>{PLURAL[level]}</h3>
              <ul>
                {assessments
                  .filter(a => a.level === level)
                  .sort((a, b) => a.area.localeCompare(b.area))
                  .map(a => (
                    <li key={a.id}>
                      <span>{a.area}</span>
                      <span className="list-meta">
                        {a.reportUrl && (
                          <a href={a.reportUrl} target="_blank" rel="noopener"
                            aria-label={`Read the ${a.area} report (opens in a new tab)`}>
                            Report
                          </a>
                        )}
                        <span className="list-when">{a.status === 'In progress' ? 'In progress' : a.year}</span>
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </details>
      </section>
    </main>
  )
}