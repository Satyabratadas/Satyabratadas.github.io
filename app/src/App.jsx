import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownRight, FileText, Gamepad2, GraduationCap, Landmark, Trophy } from 'lucide-react'
import AmbientBackground from './components/AmbientBackground'
import StackFieldBackdrop from './components/StackFieldBackdrop'
import SectionHeader from './components/SectionHeader'
import DevAvatar from './components/DevAvatar'
import SmoothScroll from './components/SmoothScroll'
import IntroSplash from './components/IntroSplash'
import ScrollProgress from './components/ScrollProgress'
import NavBar from './components/NavBar'
import ProximityText from './components/ProximityText'
import HighlightCard from './components/HighlightCard'
import EducationSection from './components/EducationSection'
import Contact from './classic/Contact'
import CountUp from './classic/CountUp'
import Hackathons from './classic/Hackathons'
import LeetCode from './classic/LeetCode'
import { ModeStrip } from './classic/ModeSwitcher'
import Projects from './classic/Projects'
import Research from './classic/Research'
import Skills from './classic/Skills'
import { useClassicMotion } from './classic/motion'
import './App.css'
import './classic/classic.css'

const loadDialog = () => import('./classic/ProjectDialog')
const ProjectDialog = lazy(loadDialog)

const DEFAULT_LEET_STATS = {
  totalSolved: 197,
  easySolved: 107,
  mediumSolved: 80,
  hardSolved: 10,
  ranking: 912886,
  totalQuestions: 4152,
  totalEasy: 982,
  totalMedium: 2166,
  totalHard: 1004,
  loading: false,
}

const getInitialLeetStats = () => {
  try {
    const cached = localStorage.getItem('satyabrata_leetcode_stats')
    if (cached) {
      const parsed = JSON.parse(cached)
      if (parsed && typeof parsed.totalSolved === 'number') {
        return { ...DEFAULT_LEET_STATS, ...parsed, loading: false }
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_LEET_STATS
}

function App() {
  const [isNavOpen, setIsNavOpen] = useState(false)
  const [leetStats, setLeetStats] = useState(getInitialLeetStats)
  const [leetLive, setLeetLive] = useState(false)
  const [openProject, setOpenProject] = useState(null)
  const rootRef = useRef(null)
  useClassicMotion(rootRef)

  // The detail view and its data are fetched when someone reaches for the button
  const nearProject = useCallback(() => {
    loadDialog()
  }, [])
  const closeProject = useCallback(() => setOpenProject(null), [])

  useEffect(() => {
    let isMounted = true

    const fetchLeetCodeData = async () => {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 7000)

      try {
        const res = await fetch('https://alfa-leetcode-api.onrender.com/userProfile/Satyabratadas10', {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (data && typeof data.totalSolved === 'number' && isMounted) {
          const updated = {
            totalSolved: data.totalSolved,
            easySolved: data.easySolved ?? DEFAULT_LEET_STATS.easySolved,
            mediumSolved: data.mediumSolved ?? DEFAULT_LEET_STATS.mediumSolved,
            hardSolved: data.hardSolved ?? DEFAULT_LEET_STATS.hardSolved,
            ranking: data.ranking ?? DEFAULT_LEET_STATS.ranking,
            totalQuestions: data.totalQuestions ?? DEFAULT_LEET_STATS.totalQuestions,
            totalEasy: data.totalEasy ?? DEFAULT_LEET_STATS.totalEasy,
            totalMedium: data.totalMedium ?? DEFAULT_LEET_STATS.totalMedium,
            totalHard: data.totalHard ?? DEFAULT_LEET_STATS.totalHard,
            loading: false,
          }
          setLeetStats(updated)
          setLeetLive(true)
          try {
            localStorage.setItem('satyabrata_leetcode_stats', JSON.stringify(updated))
          } catch {
            // ignore
          }
        }
      } catch (err) {
        if (isMounted && err.name !== 'AbortError') {
          try {
            const fbRes = await fetch('https://alfa-leetcode-api.onrender.com/Satyabratadas10/solved')
            if (isMounted) setLeetLive(fbRes.ok)
            if (fbRes.ok) {
              const fbData = await fbRes.json()
              if (fbData && typeof fbData.solvedProblem === 'number' && isMounted) {
                setLeetStats((prev) => {
                  const updated = {
                    ...prev,
                    totalSolved: fbData.solvedProblem,
                    easySolved: fbData.easySolved ?? prev.easySolved,
                    mediumSolved: fbData.mediumSolved ?? prev.mediumSolved,
                    hardSolved: fbData.hardSolved ?? prev.hardSolved,
                  }
                  try {
                    localStorage.setItem('satyabrata_leetcode_stats', JSON.stringify(updated))
                  } catch {
                    // ignore
                  }
                  return updated
                })
              }
            }
          } catch {
            // retain fallback/cached stats
            if (isMounted) setLeetLive(false)
          }
        }
      } finally {
        clearTimeout(timeoutId)
      }
    }

    fetchLeetCodeData()

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchLeetCodeData()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    const intervalId = setInterval(fetchLeetCodeData, 5 * 60 * 1000)

    return () => {
      isMounted = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      clearInterval(intervalId)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.add('dark')
    try {
      localStorage.removeItem('portfolio_theme')
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (window.location.hash) {
      const scrollToHash = () => {
        // By id: a hash such as #/x is not a valid selector and would throw
        const el = document.getElementById(window.location.hash.slice(1));
        if (el) {
          // Measured from the page, since cards sit inside positioned sections; 70 clears the header
          window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70);
        }
      };
      scrollToHash();
      const timer = setTimeout(scrollToHash, 400);
      return () => clearTimeout(timer);
    }
  }, [])

  return (
    <SmoothScroll>
      {/* Sagar Gupta Signature Intro Splash Curtain */}
      <IntroSplash />
      {/* Reading Progress Line */}
      <ScrollProgress />
      {/* Sagar Gupta Minimalist Ambient Background & Lateral Floating Rails */}
      <AmbientBackground />
      <StackFieldBackdrop />

      <div className="portfolio" ref={rootRef}>
        {/* Sagar Gupta Fixed Full-Width Navigation Bar */}
        <NavBar isNavOpen={isNavOpen} setIsNavOpen={setIsNavOpen} />

        <main>
          {/* Sagar Gupta Centered Hero Section */}
          <section id="home" className="sagar-hero-section">
            {/* Dynamic Proximity Font-Weight Headline */}
            <h1 className="sagar-hero-headline">
              Hi, I&apos;m <span className="font-signature">Satyabrata Das</span>.{' '}
              <ProximityText text="I take ML research from the lab to real users." accentWord="users" />
            </h1>

            <p className="sagar-hero-subtitle">
              Computer Vision &amp; ML Engineer at Evy, researcher at UF&apos;s TEA Lab.
              <span className="sagar-hero-availability">Open to Machine Learning &amp; Systems roles.</span>
            </p>

            <a
              href="#hackathons"
              className="sagar-latest-ticker"
              title="View recent hackathon wins"
            >
              <span className="sagar-latest-badge">LATEST</span>
              <span>🏆 1st Place at Gator Hack V · Solana Track Winner at Gator Quant Hacks 2026 ↗</span>
            </a>

            <div className="sagar-hero-actions">
              <a className="sagar-btn-primary" href="#projects">
                <span>Explore Projects</span>
                <ArrowDownRight size={18} />
              </a>
              <a
                className="sagar-btn-outline"
                href="/Satyabrata_Software_engineer_resume.pdf"
                target="_blank"
                rel="noreferrer"
              >
                <span>Resume</span>
                <FileText size={16} />
              </a>
            </div>

            <div className="sagar-social-row">
              <a
                href="https://github.com/Satyabratadas"
                target="_blank"
                rel="noreferrer"
                className="sagar-social-tile"
                aria-label="GitHub Profile"
                title="GitHub"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
              </a>
              <a
                href="https://www.linkedin.com/in/satyabrata-lm10/"
                target="_blank"
                rel="noreferrer"
                className="sagar-social-tile"
                aria-label="LinkedIn Profile"
                title="LinkedIn"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/></svg>
              </a>
              <a
                href="https://leetcode.com/u/Satyabratadas10/"
                target="_blank"
                rel="noreferrer"
                className="sagar-social-tile"
                aria-label="LeetCode Profile"
                title="LeetCode"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z"/>
                </svg>
              </a>
              <a
                href="mailto:satyabrata.das1312@gmail.com"
                className="sagar-social-tile"
                aria-label="Email Satyabrata"
                title="Email"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
              </a>
            </div>

            {/* Sagar Mouse Scroll Hint */}
            <a
              href="#about"
              className="sagar-mouse-scroll"
              aria-label="Scroll to About"
            >
              <div className="sagar-mouse-shape">
                <div className="sagar-mouse-wheel animate-scroll-hint" />
              </div>
              <span className="sagar-mouse-label">SCROLL</span>
            </a>
          </section>

          {/* About Section with Sagar Gupta 01 / Header, Orbital DevAvatar & Highlight Cards */}
          <section id="about" className="about">
            <SectionHeader
              number="01"
              eyebrow="Computer Vision & Machine Learning Engineer"
              title="About"
              accentWord="me"
              sectionId="about"
            />

            <div className="sagar-about-grid">
              <div className="sagar-about-left">
                <DevAvatar />
              </div>

              {/* Short bio, key numbers, then what the other sections don't cover */}
              <div className="sagar-about-right">
                <div className="about-content" style={{ padding: 0 }}>
                  <p>
                    I&apos;m completing my M.S. in AI Systems at the University of Florida. In the TEA Lab, I research uncertainty in 3D reconstruction so autonomous systems can trust their camera poses. At Evy, I owned the first production release of a real-time AI interview monitoring platform, built on gaze, iris, and blink tracking.
                  </p>
                  <p>
                    Before AI, I spent 2+ years at ARC Document Solutions building real-time sync, payments, and iOS features. I&apos;m based in Gainesville, FL, and open to relocating.
                  </p>

                  <div className="about-stats">
                    <div className="stat">
                      <CountUp className="stat-number" text="40 FPS" />
                      <span className="stat-label">Real-time gaze tracking at Evy</span>
                    </div>
                    <div className="stat">
                      <CountUp className="stat-number" text="20,000+" />
                      <span className="stat-label">Monthly active users supported</span>
                    </div>
                    <div className="stat">
                      <CountUp className="stat-number" text="10M+" />
                      <span className="stat-label">Daily records processed (ETL)</span>
                    </div>
                    <div className="stat">
                      <CountUp className="stat-number" text="25%" />
                      <span className="stat-label">Collaboration latency reduced</span>
                    </div>
                  </div>
                </div>

                <div className="sagar-highlight-card-grid">
                  <HighlightCard
                    icon={GraduationCap}
                    color="#06b6d4"
                    title="Research Focus"
                    body="AI safety, applied deep learning, and robust computer vision systems."
                  />
                  <HighlightCard
                    icon={Trophy}
                    color="#f59e0b"
                    title="Hackathons &amp; Problem Solving"
                    body={
                      <>
                        <strong>3 hackathon wins</strong>, including 1st place at Gator Hack V, and <strong>{leetStats.totalSolved}</strong> LeetCode problems solved.
                      </>
                    }
                  />
                </div>
              </div>
            </div>
          </section>

        {/* Education Section with Sitting Mascot Avatar on Header Rule & Sagar Timeline Cards */}
        <EducationSection leetSolved={leetStats.totalSolved} />

        {/* Academic Presentation Section */}
        <section id="presentation" className="section">
          <div className="section-header">
            <h2>Academic presentation</h2>
            <p className="section-subtitle">
              Sharing applied AI/ML work with faculty and peers at UF.
            </p>
          </div>

          <article className="info-card">
            <div className="info-card-top">
              <h3>Poster Presentation — AI/ML Course Project</h3>
              <span className="pill">University of Florida</span>
            </div>
            <p className="muted">
              Presented an AI/ML coursework project, covering end‑to‑end problem formulation,
              model design, and evaluation.
            </p>
            <ul className="bullets">
              <li>Delivered a formal poster presentation of an AI/ML project, articulating the problem formulation, model design, evaluation metrics, and results to faculty and peers.</li>
            </ul>
          </article>
          <Research />
        </section>

        <Skills>
          <LeetCode stats={leetStats} live={leetLive} />
        </Skills>

        {/* Experience Section */}
        <section id="experience" className="section">
          <SectionHeader
            number="04"
            eyebrow="Work History"
            title="Where I've"
            accentWord="worked"
            sectionId="experience"
          />

          <div className="timeline progress-rail">
            <article id="role-tea" className="timeline-item is-current">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <div className="timeline-title-wrap">
                    <h3>University of Florida, TEA Lab</h3>
                    <span className="live-status-badge">
                      <span className="live-status-ping"></span>
                      Current Role
                    </span>
                  </div>
                  <span className="pill">Oct 2026 – Present · Gainesville, FL · On-site</span>
                </div>
                <p className="muted">Graduate Research Assistant</p>
                <ul className="bullets">
                  <li>
                    Research uncertainty quantification for 3D reconstruction, computing guaranteed camera-pose bounds
                    for safe autonomy.
                  </li>
                  <li>
                    Built a ground-truth benchmark with 3D rendering and reconstruction to evaluate pose-uncertainty
                    methods, improving true-pose coverage from under <strong>10%</strong> to over <strong>90%</strong> of
                    cameras.
                  </li>
                </ul>
              </div>
            </article>

            <article id="role-evy" className="timeline-item is-current">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <div className="timeline-title-wrap">
                    <a
                      href="https://evy.io/"
                      target="_blank"
                      rel="noreferrer"
                      className="timeline-company-title-link"
                      title="Visit evy.io"
                    >
                      <h3>Evy</h3>
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="timeline-external-icon">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <line x1="10" y1="14" x2="21" y2="3"></line>
                      </svg>
                    </a>
                    <span className="live-status-badge">
                      <span className="live-status-ping"></span>
                      Current Role
                    </span>
                  </div>
                  <span className="pill">May 2026 – Present · Part-time · Florida, USA · Remote</span>
                </div>
                <p className="muted">Software Engineer, Machine Learning</p>
                <ul className="bullets">
                  <li>
                    Owned the first production release of a real-time AI interview monitoring platform end to end,
                    from design to deployment.
                  </li>
                  <li>
                    Optimized the in-browser inference and deployment pipeline to sustain <strong>40 FPS</strong> on
                    consumer webcams and low-end hardware.
                  </li>
                  <li>
                    Strengthened reliability under glare, head pose, and low light via adaptive thresholding across{' '}
                    <strong>50</strong> test configurations.
                  </li>
                  <li>
                    Developed PyTorch/TensorFlow anomaly detection models over <strong>3</strong> real-time signal
                    streams (gaze, iris, blink).
                  </li>
                </ul>
                <div className="timeline-actions">
                  <a
                    href="https://evy.io/"
                    target="_blank"
                    rel="noreferrer"
                    className="timeline-link-pill"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="2" y1="12" x2="22" y2="12"></line>
                      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                    </svg>
                    Visit evy.io
                    <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: '2px', opacity: 0.8 }}>
                      <path d="M7 17l9.2-9.2M17 17V8H8" />
                    </svg>
                  </a>
                </div>
              </div>
            </article>

            <article id="role-ufml" className="timeline-item">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <h3>University of Florida</h3>
                  <span className="pill">Mar 2026 – May 2026 · Part-time · Gainesville, FL · On-site</span>
                </div>
                <p className="muted">Machine Learning Research Assistant</p>
                <ul className="bullets">
                  <li>
                    Created an end-to-end Python data pipeline running MediaPipe 3D pose estimation across{' '}
                    <strong>1,000+</strong> clinical patient videos.
                  </li>
                  <li>
                    Extracted <strong>3</strong> biomechanical feature sets (joint angles, angular velocity, symmetry)
                    from landmark time-series data.
                  </li>
                  <li>
                    Trained regression models on <strong>1,000+</strong> recordings to predict clinician-rated severity
                    scores, automating manual review.
                  </li>
                </ul>
              </div>
            </article>

            <article id="role-southend" className="timeline-item">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <h3>SouthEnd Psychiatry</h3>
                  <span className="pill">Sep 2024 – Aug 2025 · Contract · Bronx, NY · Remote</span>
                </div>
                <p className="muted">IT &amp; Operations Contractor</p>
                <ul className="bullets">
                  <li>
                    Automated intake reconciliation with Python scripts, eliminating <strong>30 hours</strong> of manual
                    data entry per week.
                  </li>
                  <li>
                    Reduced scheduling conflicts by <strong>25%</strong> across <strong>5,000+</strong> monthly
                    appointments through automated data validation.
                  </li>
                  <li>
                    Administered EHR and practice-management systems for a telehealth psychiatry group, supporting{' '}
                    <strong>20</strong> clinicians and <strong>10,000+</strong> patient records under strict HIPAA
                    confidentiality requirements.
                  </li>
                  <li>
                    Resolved <strong>2,000+</strong> IT support requests per month across telehealth and EHR platforms,
                    cutting average resolution time by <strong>20%</strong>.
                  </li>
                </ul>
              </div>
            </article>

            <article id="role-arc" className="timeline-item">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <h3>ARC Document Solutions</h3>
                  <span className="pill">Jul 2022 – Sep 2024 · Full-time · Kolkata, India · On-site</span>
                </div>
                <p className="muted">Software Engineer</p>
                <ul className="bullets">
                  <li>
                    Engineered a real-time WebSocket sync layer for ARC Facilities (<strong>20K+</strong> MAU), reducing
                    latency by <strong>25%</strong> and support tickets ~<strong>30%</strong> QoQ.
                  </li>
                  <li>
                    Integrated <strong>5</strong> payment gateway APIs (Razorpay, Paytm, Cashfree, Braintree, Elavon) into
                    ARC Print, cutting failed transactions by <strong>15%</strong>.
                  </li>
                  <li>
                    Redesigned the data and concurrency layer with GCD multithreading, cutting load time by{' '}
                    <strong>30%</strong> and eliminating UI freezes.
                  </li>
                  <li>
                    Redesigned the Managed Print Services UI and built a SwiftUI filter interface, increasing order
                    conversion by <strong>10%</strong>.
                  </li>
                  <li>
                    Conducted R&amp;D on WPA, WPA2, and WPA3 Wi-Fi security protocols, evaluating authentication and
                    encryption trade-offs to strengthen device protection across enterprise deployments.
                  </li>
                </ul>
                <div className="timeline-actions">
                  <a
                    href="https://apps.apple.com/in/app/arc-facilities-premier/id6739283887"
                    target="_blank"
                    rel="noreferrer"
                    className="timeline-link-pill"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.47c.61-.75 1.04-1.8 1.01-2.87-.96.04-2.09.65-2.73 1.4-.56.65-.99 1.7-1.02 2.76 1.07.08 2.14-.54 2.74-1.29z"/>
                    </svg>
                    ARC Facilities on App Store
                  </a>
                  <a
                    href="https://apps.apple.com/in/app/arc-print/id1452827125"
                    target="_blank"
                    rel="noreferrer"
                    className="timeline-link-pill"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.47c.61-.75 1.04-1.8 1.01-2.87-.96.04-2.09.65-2.73 1.4-.56.65-.99 1.7-1.02 2.76 1.07.08 2.14-.54 2.74-1.29z"/>
                    </svg>
                    ARC Print on App Store
                  </a>
                </div>
              </div>
            </article>

            <article id="role-arc-intern" className="timeline-item">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <h3>ARC Document Solutions</h3>
                  <span className="pill">Jan 2022 – Jun 2022 · Internship · Kolkata, India · On-site</span>
                </div>
                <p className="muted">Intern</p>
                <ul className="bullets">
                  <li>
                    Contributed to iOS application development and software engineering under senior engineers,
                    utilizing Object-Oriented Programming (OOP), Swift, and GitHub version control.
                  </li>
                </ul>
              </div>
            </article>

            <article id="role-scibi" className="timeline-item">
              <div className="timeline-marker" />
              <div className="timeline-card">
                <div className="timeline-top">
                  <h3>SCI-BI Software Pvt Ltd</h3>
                  <span className="pill">Jul 2021 – Dec 2021 · Internship · Chennai, India · Remote</span>
                </div>
                <p className="muted">Software Engineer Trainee</p>
                <ul className="bullets">
                  <li>
                    Delivered Python and SSIS ETL data pipelines processing <strong>10M+</strong> records daily with{' '}
                    <strong>99%+</strong> data accuracy.
                  </li>
                  <li>
                    Tuned SQL queries with Prometheus/Grafana monitoring, cutting report time by <strong>40%</strong> and
                    pipeline failures by <strong>25%</strong>.
                  </li>
                  <li>
                    Automated ingestion workflows that eliminated <strong>20 hours</strong> of manual operations per week,
                    freeing the analyst team to focus on insights over data entry.
                  </li>
                </ul>
              </div>
            </article>
          </div>
        </section>

        <Hackathons onOpen={setOpenProject} onNear={nearProject} />
        <Projects onOpen={setOpenProject} onNear={nearProject} />
        <ModeStrip />
        <Contact />
      </main>

      {/* Sagar Gupta Style Minimalist Footer */}
      <footer className="sagar-footer">
        <div>
          Designed &amp; Developed by{' '}
          <span className="sagar-footer-signature">Satyabrata Das</span>
        </div>
        <div className="footer-legal">
          Code under the <a href="https://github.com/Satyabratadas/Satyabratadas.github.io/blob/master/LICENSE" target="_blank" rel="noreferrer">MIT License</a>. Personal content © Satyabrata Das.
        </div>
        <a href="#home" className="footer-top">Back to top <span aria-hidden="true">↑</span></a>
        <div className="footer-modes">
          <a className="world-entry-link" href="/world/"><Gamepad2 size={14} aria-hidden="true" /> <span>Drive through the 3D world</span></a>
          <a className="world-entry-link" href="/quest/"><Landmark size={14} aria-hidden="true" /> <span>Walk the ancient quest</span></a>
        </div>
      </footer>
    </div>
    {openProject && (
      <Suspense fallback={null}>
        <ProjectDialog key={openProject} id={openProject} onClose={closeProject} />
      </Suspense>
    )}
    </SmoothScroll>
  )
}

export default App
