// All portfolio content for the 3D world lives here.
// Each zone becomes a landmark on the island + a panel when you "enter" it.

export const PROFILE = {
  name: 'Satyabrata Das',
  role: 'Computer Vision & ML Engineer',
  tagline: 'Real-time CV pipelines, eye tracking, and ML systems that scale.',
  location: 'Gainesville, Florida, USA (Open to Relocate)',
  email: 'satyabratadas996@gmail.com',
  github: 'https://github.com/Satyabratadas',
  linkedin: 'https://www.linkedin.com/in/satyabrata-lm10/',
  leetcode: 'https://leetcode.com/u/Satyabratadas10/',
  resume: '/Satyabrata_Software_engineer_resume.pdf',
  photo: '/profile_pic.jpeg',
}

export const EXPERIENCE = [
  {
    company: 'SCI-BI',
    role: 'Software Trainee',
    period: 'Jul 2021 – Dec 2021',
    year: '2021',
    meta: 'Internship · Chennai, India · Remote',
    bullets: [
      'Built Python and SSIS ETL pipelines for the Mahindra Finance project, processing <b>10M+</b> records daily at <b>99%+</b> accuracy.',
      'Automated ingestion workflows that eliminated <b>20 hours</b> of manual operations per week.',
      'Optimized SQL queries and transformations, reducing report generation time by <b>40%</b>.',
      'Validated reliability across financial datasets, reducing pipeline failures by <b>25%</b>.',
    ],
  },
  {
    company: 'ARC Document Solutions',
    role: 'Intern',
    period: 'Jan 2022 – Jun 2022',
    year: '2022',
    meta: 'Internship · Kolkata, India · On-site',
    bullets: [
      'Contributed to iOS application development under senior engineers using OOP, Swift, and GitHub version control.',
    ],
  },
  {
    company: 'ARC Document Solutions',
    role: 'Software Engineer',
    period: 'Jul 2022 – Sep 2024',
    year: '2022–24',
    meta: 'Full-time · Kolkata, India · On-site',
    bullets: [
      'Engineered a real-time WebSocket sync layer for ARC Facilities (<b>20K+ MAU</b>), cutting collaboration latency by <b>25%</b> and support tickets ~<b>30%</b> QoQ.',
      'Integrated <b>5</b> payment gateways (Razorpay, Paytm, Cashfree, Braintree, Elavon) plus reCAPTCHA into ARC Print, reducing failed transactions by <b>15%</b>.',
      'Redesigned the Managed Print Services UI and built a SwiftUI filter interface, increasing order conversion by <b>10%</b>.',
      'Rebuilt the data & concurrency layer with Core Data and GCD, cutting app load time by <b>30%</b>.',
      'R&amp;D on WPA, WPA2 and WPA3 Wi-Fi security protocols for enterprise deployments.',
    ],
    links: [
      ['ARC Facilities · App Store', 'https://apps.apple.com/in/app/arc-facilities-premier/id6739283887'],
      ['ARC Print · App Store', 'https://apps.apple.com/in/app/arc-print/id1452827125'],
    ],
  },
  {
    company: 'SouthEnd Psychiatry',
    role: 'IT & Operations Contractor',
    period: 'Sep 2024 – Aug 2025',
    year: '2024–25',
    meta: 'Contract · Bronx, NY · Remote',
    bullets: [
      'Administered EHR and practice-management systems for <b>20</b> clinicians and <b>10,000+</b> patient records under HIPAA.',
      'Processed intake, scheduling and insurance workflows for <b>5,000+</b> appointments/month, reducing conflicts by <b>25%</b>.',
      'Resolved <b>2,000+</b> IT requests/month, cutting average resolution time by <b>20%</b>.',
      'Automated intake reconciliation with Python, eliminating <b>30 hours</b> of manual entry per week.',
    ],
  },
  {
    company: 'University of Florida',
    role: 'ML Research Assistant',
    period: 'Mar 2026 – May 2026',
    year: '2026',
    meta: 'Part-time · Florida, USA · On-site',
    bullets: [
      "Developed video-based kinematic analysis pipelines for Parkinson's assessment using MediaPipe 3D pose, processing <b>1,000+</b> clinical recordings.",
      'Engineered biomechanical features: joint angles, angular velocity, movement timing and left-right symmetry.',
      'Trained regression models mapping movement features to clinician-rated severity scores.',
      'Delivered a documented, reproducible codebase to the research group.',
    ],
  },
  {
    company: 'evy.io',
    role: 'Computer Vision Engineer · ML',
    period: 'May 2026 – Present',
    year: 'NOW',
    meta: 'Part-time · Florida, USA · Remote',
    current: true,
    bullets: [
      'Build real-time eye tracking, iris detection and blink detection for AI interview monitoring (Python, OpenCV, MediaPipe), sustaining <b>40 FPS</b> on consumer webcams.',
      'Improve gaze estimation under glare, off-axis head pose and low light via calibration validation and adaptive thresholding across <b>50+</b> test configurations.',
      'Develop PyTorch / TensorFlow anomaly detection models over gaze direction, iris movement and blink cadence.',
      'Engineer browser-based inference pipelines that hold frame-rate on lower-end hardware.',
      'Own the eye-tracking system end to end with the founding team, prototype → production.',
    ],
    links: [['Visit evy.io', 'https://evy.io/']],
  },
]

export const PROJECTS = [
  {
    name: 'ARC Facilities',
    tag: 'iOS · Realtime',
    image: '/Project_images/arc_facilities.png',
    desc: 'Enterprise iOS app enabling real-time collaboration through WebSocket-based changesets, QR code workflows, and API integrations to streamline facility document access.',
    stack: ['Swift', 'UIKit / SwiftUI', 'WebSockets', 'REST APIs', 'Core Data', 'Multithreading'],
    link: ['App Store', 'https://apps.apple.com/in/app/arc-facilities-premier/id6739283887'],
  },
  {
    name: 'ARC Print',
    tag: 'Payments · iOS',
    image: '/Project_images/arc_print.png',
    desc: 'Production iOS e-commerce experience with payment gateway integrations and bot protection, plus MPS UI improvements and SwiftUI filters to boost checkout reliability and conversions.',
    stack: ['Swift', 'SwiftUI', 'Razorpay', 'Paytm', 'Cashfree', 'Braintree', 'reCAPTCHA'],
    link: ['App Store', 'https://apps.apple.com/in/app/arc-print/id1452827125'],
  },
  {
    name: 'Intelligent Bistro',
    tag: 'React Native · Gemini AI',
    image: '/Project_images/intelligent-bistro.png',
    desc: 'Full-stack mobile restaurant app: browse menus, manage a cart, and order through natural-language AI chat. Gemini parses "Add two spicy chicken sandwiches and one lemonade" into structured cart actions.',
    stack: ['React Native', 'Expo', 'TypeScript', 'Zustand', 'Node.js', 'Express', 'Gemini API'],
    link: ['GitHub', 'https://github.com/Satyabratadas/intelligent-bistro'],
  },
  {
    name: 'SummarIQ',
    tag: 'NLP · Summarization',
    image: '/Project_images/SummarIQ.png',
    desc: 'LaTeX-aware scientific paper summarizer using T5/BART for section-wise summaries and equation explanations. Dockerized FastAPI backend with sub-1.4s latency and Prometheus/Grafana monitoring; 92%+ equation extraction accuracy over 200+ papers.',
    stack: ['Transformers', 'T5/BART', 'FastAPI', 'Docker', 'Prometheus', 'Grafana'],
    link: ['GitHub', 'https://github.com/Satyabratadas/SummarIQ'],
  },
  {
    name: 'ShipSight AI',
    tag: 'ML · Satellite CV',
    image: '/Project_images/Ship_detection.png',
    desc: 'Ship detection on satellite imagery comparing Logistic Regression, Random Forest and Linear SVM with and without dimensionality reduction (PCA, Isomap, LLE). Best model (Random Forest + Isomap) drives scene-level ship localization.',
    stack: ['Random Forest', 'Linear SVM', 'PCA', 'Isomap', 'LLE'],
    link: ['GitHub', 'https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images'],
  },
  {
    name: 'WiProtect',
    tag: 'iOS · Security',
    image: '/Project_images/Wi_protect.png',
    desc: 'Real-time iOS app that evaluates Wi-Fi security for WPA/WPA2/WPA3 networks, flags insecure configurations, and surfaces clear remediation guidance.',
    stack: ['Swift', 'UIKit', 'Mobile Security', 'Network Protocols'],
    link: ['GitHub', 'https://github.com/Satyabratadas/WiProtect'],
  },
  {
    name: 'Clippy 2.0',
    tag: 'Voice · Assistant',
    image: '/Project_images/Clippy_2.0.png',
    desc: 'Modular desktop voice assistant with real-time speech recognition, text-to-speech, and an extendable command framework for automating everyday tasks.',
    stack: ['Python', 'SpeechRecognition', 'pyttsx3'],
    link: ['GitHub', 'https://github.com/Satyabratadas'],
  },
]

export const HACKATHONS = [
  {
    name: 'Gator Hack V — Albie',
    result: '1st Place Overall & Best Open Source (MLH)',
    tier: 'gold',
    where: 'University of Florida & MLH · Gainesville, FL',
    bullets: [
      "Meta Quest mixed-reality workspace (Unity 6, Meta XR SDK, MRUK) that anchors to your desk, streams live VS Code over WebRTC, and lets an AI agent edit CAD, train models and draft messages by voice.",
      'Grok Voice + Claude Agent SDK delegation through a FastAPI/WebSocket hub sharing 60 tools, plus 9 parallel agents in isolated git worktrees with human-approved diffs.',
      'Boosted a CIFAR-10 model from 60.6% to <b>82%</b> accuracy by voice alone.',
    ],
    links: [['Devpost', 'https://devpost.com/software/albie'], ['GitHub', 'https://github.com/builtbyd3v/Albie']],
  },
  {
    name: 'Gator Quant Hacks 2026 — Backfill',
    result: 'Solana Track · Winner',
    tier: 'gold',
    where: 'Gator Quant Club @ UF · Gainesville, FL',
    bullets: [
      'Quant backtesting pipeline testing whether pharma suppliers outperform during FDA drug shortages, reconstructing point-in-time notices from Internet Archive snapshots back to 2014.',
      'On-chain auditability on Solana: strategy rules, cost models and dataset fingerprints frozen as SHA-256 memos for one-command tamper verification.',
    ],
    links: [['Devpost', 'https://devpost.com/software/backfill-1kpq2o'], ['GitHub', 'https://github.com/AIForge10/BackFill']],
  },
  {
    name: 'NASA GeoEMERGE Data Hackathon',
    result: 'Intermediate Track – Data Analysis · Winner',
    tier: 'gold',
    where: 'Marston Science Library @ UF · Gainesville, FL',
    bullets: [
      'Analyzed bias, missing data and contributor behavior in GLOBE Observer mosquito-habitat observations and their downstream ML impact.',
      'Proposed improvements to data-collection workflows to address spatial imbalance.',
    ],
    links: [['Devpost', 'https://devpost.com/software/placeholder-gzdnxm'], ['GitHub', 'https://github.com/Satyabratadas/GeoEmerge_hackathon']],
  },
  {
    name: 'ShellHacks 2026 — Bend With Us',
    result: '36h ML/HealthTech · Participant',
    tier: 'silver',
    where: 'Florida International University · Miami, FL',
    bullets: [
      'AI physical-therapy platform tracking joint angles and reps with on-device MediaPipe Pose, plus bilingual ElevenLabs audio coaching.',
      'FastAPI + WebSockets/SSE live telemetry, TimescaleDB hypertables (11:1 compression), Gemini-driven plan suggestions.',
    ],
    links: [['Devpost', 'https://devpost.com/software/bend-with-us'], ['GitHub', 'https://github.com/AIForge10/RehabBuddy']],
  },
  {
    name: 'Hacklytics 2026 — JuggleIQ',
    result: '48h ML/CV · Participant',
    tier: 'silver',
    where: 'Data Science @ Georgia Tech · Atlanta, GA',
    bullets: [
      'CV tool analyzing soccer juggling technique with YOLO, MediaPipe and Kalman filtering for real-time ball tracking.',
      'Led the backend ML/CV pipeline in a 4-person team, shipped in 48 hours.',
    ],
    links: [['Devpost', 'https://devpost.com/software/juggleiq'], ['GitHub', 'https://github.com/SportsAnalytics10/JuggleIQ']],
  },
]

export const SKILLS = [
  { title: 'Machine Learning', color: '#f472b6', items: ['PyTorch', 'TensorFlow', 'Scikit-learn', 'OpenCV', 'MediaPipe', 'LLM APIs', 'RAG', 'Pandas'] },
  { title: 'Languages', color: '#60a5fa', items: ['Python', 'C++', 'TypeScript', 'JavaScript', 'SQL', 'Swift', 'Solana'] },
  { title: 'Backend & APIs', color: '#22d3ee', items: ['FastAPI', 'Node.js', 'Express.js', 'WebSockets', 'REST APIs', 'Real-time Systems', 'ETL Pipelines'] },
  { title: 'Cloud & Data', color: '#a78bfa', items: ['AWS', 'GCP', 'Snowflake', 'PostgreSQL', 'MySQL', 'MongoDB', 'DigitalOcean', 'Vultr'] },
  { title: 'Frontend, Mobile & DevOps', color: '#4ade80', items: ['React', 'React Native', 'iOS (Core Data, GCD)', 'Docker', 'CI/CD', 'Git', 'Linux', 'Grafana'] },
]

export const EDUCATION = [
  {
    school: 'University of Florida',
    degree: 'M.S. in Artificial Intelligence Systems',
    period: 'Aug 2025 – May 2027',
    detail: 'Herbert Wertheim College of Engineering · CISE',
  },
  {
    school: 'Guru Nanak Institute of Technology (MAKAUT)',
    degree: 'B.Tech in Computer Science & Engineering',
    period: 'Aug 2018 – Jun 2022',
    detail: 'CGPA 8.64 / 10 · First Class with Distinction',
  },
]

// Zone layout around the island. angle in degrees (0 = north / -Z).
export const ZONES = [
  { id: 'about', title: 'Origin Core', label: 'About Me', short: 'About', color: '#22d3ee', angle: 0, icon: '◎' },
  { id: 'experience', title: 'Career Monoliths', label: 'Experience', tiny: 'Work', color: '#60a5fa', angle: 60, icon: '▮' },
  { id: 'projects', title: 'Project Gallery', label: 'Projects', color: '#a78bfa', angle: 120, icon: '▣' },
  { id: 'hackathons', title: 'Trophy Hall', label: 'Hackathons', tiny: 'Wins', color: '#fbbf24', angle: 180, icon: '♛' },
  { id: 'skills', title: 'Crystal Grove', label: 'Skills', color: '#f472b6', angle: 240, icon: '◆' },
  { id: 'contact', title: 'Signal Tower', label: 'Contact', tiny: 'Mail', color: '#4ade80', angle: 300, icon: '⌁' },
]
