import { useRef, useState } from 'react'
import { ChartColumn, Check, CodeXml, Copy, Mail, MailCheck, MapPin, Send, Trophy } from 'lucide-react'
import SectionHeader from '../components/SectionHeader'
import { GithubIcon, LinkedinIcon } from '../components/BrandIcons'

const EMAIL = 'satyabrata.das1312@gmail.com'
const EMPTY = { name: '', email: '', message: '' }

const CHECK = {
  name: (v) => (v.trim() ? '' : 'Enter your name.'),
  email: (v) => (/^\S+@\S+\.\S+$/.test(v.trim()) ? '' : v.trim() ? 'This address looks incomplete. It should look like ada@example.com.' : 'Enter your email address so I can reply.'),
  message: (v) => (v.trim() ? '' : 'Write a short message.'),
}

function Field({ multiline, name, label, state, onChange, onBlur, error, ...rest }) {
  const id = `contact-${name}`
  const Tag = multiline ? 'textarea' : 'input'
  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <Tag
        id={id}
        name={name}
        value={state[name]}
        onChange={(e) => onChange(name, e.target.value)}
        onBlur={() => onBlur(name)}
        required
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...rest}
      />
      {error && <p id={`${id}-error`} className="form-error">{error}</p>}
    </div>
  )
}

const LINKS = [
  { tone: 'blue', icon: <Mail size={18} />, label: 'Email', value: EMAIL, href: `mailto:${EMAIL}` },
  { tone: 'cyan', icon: <LinkedinIcon />, label: 'LinkedIn', value: 'linkedin.com/in/satyabrata-lm10', href: 'https://www.linkedin.com/in/satyabrata-lm10/' },
  { tone: 'green', icon: <GithubIcon />, label: 'GitHub', value: 'github.com/Satyabratadas', href: 'https://github.com/Satyabratadas' },
]

export default function Contact() {
  const [state, setState] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [sent, setSent] = useState(false)
  const [copied, setCopied] = useState('')
  const formRef = useRef(null)

  const change = (name, value) => {
    setState((s) => ({ ...s, [name]: value }))
    // Once a field has been marked, clear the mark as soon as it is right
    if (errors[name]) setErrors((e) => ({ ...e, [name]: CHECK[name](value) }))
  }
  const blur = (name) => {
    if (state[name]) setErrors((e) => ({ ...e, [name]: CHECK[name](state[name]) }))
  }

  const submit = (e) => {
    e.preventDefault()
    const found = Object.fromEntries(Object.keys(CHECK).map((k) => [k, CHECK[k](state[k])]))
    setErrors(found)
    const first = Object.keys(found).find((k) => found[k])
    if (first) {
      formRef.current.elements[first].focus()
      return
    }
    const subject = encodeURIComponent(`Portfolio Inquiry from ${state.name}`)
    const body = encodeURIComponent(`Name: ${state.name}\nEmail: ${state.email}\n\nMessage:\n${state.message}`)
    window.open(`mailto:${EMAIL}?subject=${subject}&body=${body}`, '_blank')
    setSent(true)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${EMAIL}\n\n${state.message}\n\n${state.name}\n${state.email}`)
      setCopied('Copied')
    } catch {
      setCopied('Copying was blocked by the browser')
    }
  }

  return (
    <section id="contact" className="contact">
      <SectionHeader number="07" eyebrow="Get in Touch" title="Let's create something" accentWord="extraordinary" sectionId="contact" />

      <div className="sagar-contact-grid">
        <div className="sagar-contact-reachout-cards">
          <p className="contact-lead">
            Whether you have an opportunity in computer vision, real-time ML systems, or just want to connect, my inbox is always open.
          </p>
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={l.href}
              className={`sagar-contact-card contact-card-${l.tone}`}
              {...(l.href.startsWith('http') && { target: '_blank', rel: 'noreferrer' })}
            >
              <div className="sagar-contact-card-icon">{l.icon}</div>
              <div className="sagar-contact-card-info">
                <span className="sagar-contact-card-label">{l.label}</span>
                <span className="sagar-contact-card-val">{l.value}</span>
              </div>
              <span className="sagar-contact-card-arrow" aria-hidden="true">↗</span>
            </a>
          ))}
          <div className="sagar-contact-card contact-card-amber is-static">
            <div className="sagar-contact-card-icon"><MapPin size={18} /></div>
            <div className="sagar-contact-card-info">
              <span className="sagar-contact-card-label">Location</span>
              <span className="sagar-contact-card-val">Gainesville, Florida, USA (Open to Relocate)</span>
            </div>
          </div>

          <div className="contact-direct-channels">
            <span className="channels-title">Other Platforms:</span>
            <div className="channels-list">
              <a href="https://leetcode.com/u/Satyabratadas10/" target="_blank" rel="noreferrer" className="channel-pill"><CodeXml size={14} aria-hidden="true" /> LeetCode</a>
              <a href="https://www.kaggle.com/satyabratadas10" target="_blank" rel="noreferrer" className="channel-pill"><ChartColumn size={14} aria-hidden="true" /> Kaggle</a>
              <a href="https://devpost.com/satyabratadas996?ref_content=user-portfolio&ref_feature=portfolio&ref_medium=global-nav" target="_blank" rel="noreferrer" className="channel-pill"><Trophy size={14} aria-hidden="true" /> Devpost</a>
            </div>
          </div>
        </div>

        <div className="contact-card info-card">
          {sent ? (
            <div className="form-success-message" role="status">
              <MailCheck size={34} aria-hidden="true" />
              <h3>Your message is ready to send</h3>
              <p>Your email app should have opened with everything filled in. Press send there and it reaches me.</p>
              <p>Nothing opened? Copy the message and send it to {EMAIL}.</p>
              <div className="form-after">
                <button type="button" className="sagar-btn-outline" onClick={copy}>
                  {copied === 'Copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  <span aria-live="polite">{copied || 'Copy the message'}</span>
                </button>
                <button
                  type="button"
                  className="sagar-btn-primary"
                  onClick={() => {
                    setState(EMPTY)
                    setCopied('')
                    setSent(false)
                  }}
                >
                  Write another message
                </button>
              </div>
            </div>
          ) : (
            <form className="contact-form" onSubmit={submit} noValidate ref={formRef}>
              <Field name="name" label="Full name" type="text" autoComplete="name" placeholder="Ada Lovelace" state={state} onChange={change} onBlur={blur} error={errors.name} />
              <Field name="email" label="Email Address" type="email" autoComplete="email" placeholder="ada@example.com" state={state} onChange={change} onBlur={blur} error={errors.email} />
              <Field multiline name="message" label="Your Message" rows="4" placeholder="Hi Satyabrata, I'd love to discuss an AI/ML opportunity or project..." state={state} onChange={change} onBlur={blur} error={errors.message} />
              <p className="form-disclaimer">I&apos;ll never share your data with anyone else. This opens your email app with the message filled in.</p>
              <button type="submit" className="sagar-btn-primary contact-submit-btn">Send Message <Send size={16} aria-hidden="true" /></button>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
