import { useEffect, useRef, useState } from 'react'
import SectionHeader from '../components/SectionHeader'
import { SKILLS_DICT, TECH_STACK_CATEGORIES } from '../data/skillsData'
import { PLACES, SKILL_LINKS } from './skillLinks'

export default function Skills({ children }) {
  const [active, setActive] = useState('python')
  const timer = useRef(0)
  const chosen = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Hovering previews a skill until one is clicked; after that only another click changes it.
  // Crossing a chip on the way to somewhere else changes nothing.
  const hover = (name) => {
    if (chosen.current) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setActive(name), 160)
  }
  const leave = () => clearTimeout(timer.current)

  const skill = SKILLS_DICT[active]
  const places = (SKILL_LINKS[active] ?? []).map((key) => PLACES[key])

  return (
    <section id="skills" className="section">
      <SectionHeader number="03" eyebrow="Skills & Technologies" title="Technical" accentWord="arsenal" sectionId="skills" />

      <div className="active-skill-spotlight" role="region" aria-label="Selected skill details" aria-live="polite">
        <div className="active-skill-spotlight-content" key={active}>
          {skill.icon && (
            <div className="active-skill-icon-wrapper" style={{ borderColor: skill.color || 'var(--primary)' }}>
              <img src={skill.icon} alt="" width="32" height="32" className={`active-skill-spotlight-icon ${skill.monoIcon ? 'icon-mono' : ''}`} />
            </div>
          )}
          <div className="active-skill-info">
            <div className="active-skill-title-row">
              <h3>{skill.label}</h3>
              <span className="active-skill-category-badge">{skill.category}</span>
            </div>
            <p className="active-skill-description">{skill.shortDescription}</p>
          </div>
          {places.length > 0 && (
            <ul className="skill-places" aria-label={`Where I used ${skill.label}`}>
              {places.map((p, i) => (
                <li key={p.href} style={{ '--i': i }}>
                  <a href={p.href}><span>{p.kind}</span>{p.label}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="skills-grid skills-five-grid">
        {TECH_STACK_CATEGORIES.map((cat) => (
          <article key={cat.title} className="info-card skill-category-card">
            <h3>{cat.title}</h3>
            <div className="chips">
              {cat.skills.map(({ name, label }) => {
                const data = SKILLS_DICT[name]
                const isActive = active === name
                return (
                  <button
                    key={name}
                    type="button"
                    className={`chip interactive-chip ${isActive ? 'is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => {
                      leave()
                      chosen.current = true
                      setActive(name)
                    }}
                    onMouseEnter={() => hover(name)}
                    onMouseLeave={leave}
                  >
                    {data?.icon && (
                      <img
                        src={data.icon}
                        alt=""
                        width="14"
                        height="14"
                        loading="lazy"
                        className={`chip-icon ${data.monoIcon ? 'icon-mono' : ''}`}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                      />
                    )}
                    <span>{label}</span>
                  </button>
                )
              })}
            </div>
          </article>
        ))}
      </div>
      {children}
    </section>
  )
}
