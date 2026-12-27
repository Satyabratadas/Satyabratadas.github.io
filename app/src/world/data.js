// All portfolio content for the 3D world lives here.
// Each zone becomes a landmark on the island + a panel when you "enter" it.

export const PROFILE = {
  name: 'Satyabrata Das',
  role: 'Computer Vision & ML Engineer',
  tagline: 'Real-time CV pipelines, eye tracking, and ML systems that scale.',
  location: 'Gainesville, Florida, USA (Open to Relocate)',
  email: 'satyabrata.das1312@gmail.com',
  github: 'https://github.com/Satyabratadas',
  linkedin: 'https://www.linkedin.com/in/satyabrata-lm10/',
  leetcode: 'https://leetcode.com/u/Satyabratadas10/',
  resume: '/Satyabrata_Software_engineer_resume.pdf',
  photo: '/profile_pic.jpeg',
}

export const EXPERIENCE = [
  {
    company: 'SCI-BI Software Pvt Ltd',
    role: 'Software Engineer Trainee',
    period: 'Jul 2021 – Dec 2021',
    year: '2021',
    meta: 'Internship · Chennai, India · Remote',
    bullets: [
      'Delivered Python and SSIS ETL data pipelines processing <b>10M+</b> records daily with <b>99%+</b> data accuracy.',
      'Tuned SQL queries with Prometheus/Grafana monitoring, cutting report time by <b>40%</b> and pipeline failures by <b>25%</b>.',
      'Automated ingestion workflows that eliminated <b>20 hours</b> of manual operations per week.',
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
      'Engineered a real-time WebSocket sync layer for ARC Facilities (<b>20K+ MAU</b>), reducing latency by <b>25%</b> and support tickets ~<b>30%</b> QoQ.',
      'Integrated <b>5</b> payment gateway APIs (Razorpay, Paytm, Cashfree, Braintree, Elavon) into ARC Print, cutting failed transactions by <b>15%</b>.',
      'Redesigned the data and concurrency layer with GCD multithreading, cutting load time by <b>30%</b> and eliminating UI freezes.',
      'Redesigned the Managed Print Services UI and built a SwiftUI filter interface, increasing order conversion by <b>10%</b>.',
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
      'Automated intake reconciliation with Python scripts, eliminating <b>30 hours</b> of manual data entry per week.',
      'Reduced scheduling conflicts by <b>25%</b> across <b>5,000+</b> monthly appointments through automated data validation.',
      'Administered EHR and practice-management systems for <b>20</b> clinicians and <b>10,000+</b> patient records under HIPAA.',
      'Resolved <b>2,000+</b> IT requests/month, cutting average resolution time by <b>20%</b>.',
    ],
  },
  {
    company: 'University of Florida',
    role: 'Machine Learning Research Assistant',
    period: 'Mar 2026 – May 2026',
    year: '2026',
    meta: 'Part-time · Gainesville, FL · On-site',
    bullets: [
      'Created an end-to-end Python data pipeline running MediaPipe 3D pose estimation across <b>1,000+</b> clinical patient videos.',
      'Extracted <b>3</b> biomechanical feature sets (joint angles, angular velocity, symmetry) from landmark time-series data.',
      'Trained regression models on <b>1,000+</b> recordings to predict clinician-rated severity scores, automating manual review.',
    ],
  },
  {
    company: 'Evy',
    role: 'Software Engineer, Machine Learning',
    period: 'May 2026 – Present',
    year: '2026–',
    meta: 'Part-time · Florida, USA · Remote',
    current: true,
    bullets: [
      'Owned the first production release of a real-time AI interview monitoring platform end to end, from design to deployment.',
      'Optimized the in-browser inference and deployment pipeline to sustain <b>40 FPS</b> on consumer webcams and low-end hardware.',
      'Strengthened reliability under glare, head pose, and low light via adaptive thresholding across <b>50</b> test configurations.',
      'Developed PyTorch / TensorFlow anomaly detection models over <b>3</b> real-time signal streams (gaze, iris, blink).',
    ],
    links: [['Visit evy.io', 'https://evy.io/']],
  },
  {
    company: 'University of Florida, TEA Lab',
    role: 'Graduate Research Assistant',
    period: 'Oct 2026 – Present',
    year: 'NOW',
    meta: 'Gainesville, FL · On-site',
    current: true,
    bullets: [
      'Research uncertainty quantification for 3D reconstruction, computing guaranteed camera-pose bounds for safe autonomy.',
      'Built a ground-truth benchmark with 3D rendering and reconstruction to evaluate pose-uncertainty methods, improving true-pose coverage from under <b>10%</b> to over <b>90%</b> of cameras.',
    ],
  },
]

// Same order as the classic site. The gallery in /quest/ has exactly nine frames.
export const PROJECTS = [
  {
    name: 'Albie',
    holo: 'albie',
    tag: 'Mixed Reality · Voice AI',
    image: '/Project_images/albie.webp',
    award: '1st Place Overall & Best Open Source (MLH) · Gator Hack V',
    desc: 'A Meta Quest workspace that anchors to your desk, streams live VS Code, and lets an AI agent train models, edit CAD, and draft messages by voice. It took a CIFAR-10 model from <b>60.6%</b> to <b>82%</b> accuracy by voice alone.',
    role: 'I co-built the ML module: onboarding GitHub repos for training, live training curves on the headset, and Neural Net Lab, a 3D network you can touch and Albie can fix.',
    team: 5,
    stack: ['Unity 6', 'Meta XR SDK', 'Claude Agent SDK', 'Grok Voice', 'FastAPI', 'WebRTC'],
    links: [['Devpost', 'https://devpost.com/software/albie'], ['GitHub', 'https://github.com/builtbyd3v/Albie']],
  },
  {
    name: 'PharmaGuard',
    holo: 'pharmaguard',
    tag: 'AI Agents · Atlassian',
    image: '/Project_images/pharmaguard.webp',
    desc: 'Built for Atlassian Codegeist 2026: a Forge app that turns live openFDA shortage data into hospital-to-hospital transfer plans, shown on a 3D map of <b>70</b> demo hospitals inside Jira. A Rovo agent runs a four-agent pipeline where a deterministic LP solver does the arithmetic, not the LLM, and policy checks cite Confluence and fail closed. Nothing is written until a pharmacist approves; then it creates the incident, transfer tasks and brief. <b>800+</b> automated tests.',
    role: 'I built the Rovo agent and its 8 actions, the 4 read-only MCP tools, and the Teamwork Graph panel, and set up the app.',
    team: 4,
    stack: ['Atlassian Forge', 'Rovo Agent', 'MCP', 'React Three Fiber', 'Node.js', 'Linear Programming'],
    links: [['Devpost', 'https://devpost.com/software/pharmaguard-a9hxbf'], ['GitHub', 'https://github.com/AIForge10/PharmaGuard']],
  },
  {
    name: 'PatchWarden',
    tag: 'AI Agent · Verified Fixes',
    image: '/Project_images/patchwarden.webp',
    desc: 'An agent that turns a production alert into one pull request, and only if it can prove the fix. It reproduces the failure in a fresh sandbox, writes a patch, and accepts it only when the failing test turns green, the original suite stays green and no protected test changed. <b>32</b> live runs on a demo app, <b>0</b> false positives. A person still reviews every pull request, and PatchWarden never merges.',
    role: 'I led the agent and integration side: the Nemotron client, the repair loop and model ladder, the independent verifier, the orchestrator and the review-only pull request step. I also set up the hosting and ran the evaluation.',
    stack: ['Python', 'FastAPI', 'NVIDIA Nemotron', 'E2B Sandboxes', 'Tavily', 'GitHub API'],
    links: [['GitHub', 'https://github.com/AIForge10/patchwarden'], ['Live demo', 'https://p01--patchwarden-api--smbsdvp245v8.code.run/ui/'], ['Demo video', 'https://youtu.be/-sQQZBR6b8Q']],
  },
  {
    name: 'SummarIQ',
    holo: 'summariq',
    tag: 'Research Papers · Equations',
    image: '/Project_images/SummarIQ.webp',
    desc: 'A web app that helps researchers understand scientific papers, especially the math. Give it an arXiv link or a file and it writes a summary where each sentence links back to its source. It can also compare two papers: for optimizer papers like Adam and AdamW, fixed rules instead of an AI model show which parts of the equations changed, and unclear matches are marked "not sure". It finds all <b>121</b> differences across the 7 papers it was developed on. A working prototype, not online yet.',
    stack: ['Python', 'FastAPI', 'React', 'TypeScript', 'LaTeX Parsing', 'LLM APIs', 'PostgreSQL', 'Docker', 'GitHub Actions', 'Prometheus', 'Grafana'],
    link: ['GitHub', 'https://github.com/Satyabratadas/SummarIQ'],
  },
  {
    name: 'ShipSight AI',
    holo: 'shipsight',
    tag: 'ML · Satellite CV',
    image: '/Project_images/Ship_detection.webp',
    desc: 'Ship detection on satellite imagery comparing Logistic Regression, Random Forest and Linear SVM with and without dimensionality reduction (PCA, Isomap, LLE). Random Forest + PCA was the most accurate, <b>96.88%</b> on test patches. Random Forest + Isomap scans the full scenes.',
    stack: ['Random Forest', 'Linear SVM', 'PCA', 'Isomap', 'LLE'],
    link: ['GitHub', 'https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images'],
  },
  {
    name: 'Intelligent Bistro',
    tag: 'React Native · Gemini AI',
    image: '/Project_images/intelligent-bistro.webp',
    desc: 'Full-stack mobile restaurant app: browse menus, manage a cart, and order through natural-language AI chat. Gemini parses "Add two spicy chicken sandwiches and one lemonade" into structured cart actions.',
    stack: ['React Native', 'Expo', 'TypeScript', 'Zustand', 'Node.js', 'Express', 'Gemini API'],
    link: ['GitHub', 'https://github.com/Satyabratadas/intelligent-bistro'],
  },
  {
    name: 'ARC Facilities',
    tag: 'iOS · Realtime',
    image: '/Project_images/arc_facilities.webp',
    desc: 'Enterprise iOS app enabling real-time collaboration through WebSocket-based changesets, QR code workflows, and API integrations to streamline facility document access.',
    stack: ['Swift', 'UIKit / SwiftUI', 'WebSockets', 'REST APIs', 'Core Data', 'Multithreading'],
    link: ['App Store', 'https://apps.apple.com/in/app/arc-facilities-premier/id6739283887'],
  },
  {
    name: 'ARC Print',
    tag: 'Payments · iOS',
    image: '/Project_images/arc_print.webp',
    desc: 'Production iOS e-commerce experience with payment gateway integrations and bot protection, plus MPS UI improvements and SwiftUI filters to boost checkout reliability and conversions.',
    stack: ['Swift', 'SwiftUI', 'Razorpay', 'Paytm', 'Cashfree', 'Braintree', 'reCAPTCHA'],
    link: ['App Store', 'https://apps.apple.com/in/app/arc-print/id1452827125'],
  },
  {
    name: 'WiProtect',
    tag: 'iOS · Security',
    image: '/Project_images/Wi_protect.webp',
    desc: 'Real-time iOS app that evaluates Wi-Fi security for WPA/WPA2/WPA3 networks, flags insecure configurations, and surfaces clear remediation guidance.',
    stack: ['Swift', 'UIKit', 'Mobile Security', 'Network Protocols'],
    link: ['GitHub', 'https://github.com/Satyabratadas/WiProtect'],
  },
]

export const HACKATHONS = [
  {
    name: 'Gator Hack V — Albie',
    holo: 'albie',
    result: '1st Place Overall & Best Open Source (MLH)',
    tier: 'gold',
    where: 'University of Florida & MLH · Gainesville, FL',
    bullets: [
      'Co-built the ML module on a team of five: it onboards public GitHub repos for training and took a CIFAR-10 model from <b>60.6%</b> to <b>82%</b> accuracy by voice alone.',
      'Co-built live training curves in the headset and Neural Net Lab, a 3D network you can touch, where Albie explains why training is stuck and offers a fix.',
      'As a team, we shipped a Meta Quest workspace with live VS Code over WebRTC and a Grok Voice agent that delegates to the Claude Agent SDK.',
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
    name: 'SwampHacks XII — CypressWatch',
    result: '36h · Sperry Tech PlanIT Control Challenge',
    tier: 'silver',
    where: 'University of Florida · Gainesville, FL',
    bullets: [
      'Hazard-safety platform for utility field crews across <b>60</b> Florida power plants: lightning stop-work alerts (10 mi / 30 min rule), on-site hardware buzzers, and an AI hazard score (0–10) with plain-English reasons.',
      'Built the LightGBM hazard-risk model, reaching <b>0.889</b> ROC-AUC vs. a 0.664 baseline.',
      'Built Gemini-powered bilingual (EN/ES) daily crew briefings and AI triage of crew photo reports.',
      'Built the TimescaleDB (Tiger Data) backend with Solana-anchored audit logs.',
    ],
    links: [['Devpost', 'https://devpost.com/software/cypresswatch'], ['GitHub', 'https://github.com/AIForge10/CypressWatch']],
  },
  {
    name: 'ShellHacks 2026 — Bend With Us',
    holo: 'bend',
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
    holo: 'juggleiq',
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
  { title: 'Machine Learning', color: '#f472b6', items: ['PyTorch', 'TensorFlow', 'Scikit-learn', 'OpenCV', 'MediaPipe', 'LLM APIs', 'RAG', 'Pandas', 'Pose Estimation', 'Large Language Models', 'MLOps'] },
  { title: 'Languages', color: '#60a5fa', items: ['Python', 'C++', 'TypeScript', 'JavaScript', 'SQL', 'Swift', 'Solana'] },
  { title: 'Backend & APIs', color: '#22d3ee', items: ['FastAPI', 'Node.js', 'Express.js', 'WebSockets', 'REST APIs', 'Real-time Systems', 'ETL Pipelines', 'ElevenLabs'] },
  { title: 'Cloud & Data', color: '#a78bfa', items: ['AWS', 'GCP', 'Snowflake', 'Tiger Data', 'PostgreSQL', 'MySQL', 'MongoDB', 'DigitalOcean', 'Vultr'] },
  { title: 'Frontend, Mobile & DevOps', color: '#4ade80', items: ['React', 'React Native', 'iOS (Core Data, GCD)', 'Docker', 'CI/CD', 'Git', 'Linux', 'Grafana'] },
]

export const EDUCATION = [
  {
    school: 'University of Florida',
    degree: 'M.S. in Artificial Intelligence Systems',
    period: 'Aug 2025 – May 2027',
    detail: 'GPA 3.59 / 4.0 · Herbert Wertheim College of Engineering · CISE',
  },
  {
    school: 'Guru Nanak Institute of Technology (MAKAUT)',
    degree: 'B.Tech in Computer Science & Engineering',
    period: 'Jul 2018 – Jun 2022',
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
