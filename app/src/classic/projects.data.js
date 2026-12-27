// What the detail view shows for each project. Every statement comes from the project's own repository
// (named in `source`) or from the card on this page. Kept out of the main download: it loads with the dialog.

export const PROJECTS = {
  albie: {
    name: 'Albie',
    kind: 'Mixed-reality workspace for engineers on Meta Quest',
    award: '1st Place Overall and Best Open Source (MLH), Gator Hack V',
    problem:
      'Training a model means juggling an editor, a terminal, charts and documentation. Albie puts them around your desk in a headset and lets you run them by talking.',
    approach:
      'The headset is only a view. One FastAPI hub on the laptop owns all state and talks to it over a single WebSocket. The voice model calls about 60 tools directly and hands slow work, such as reading or changing code, to Claude agents, so the conversation never waits.',
    mine: 'I co-built the ML module in a team of five: onboarding GitHub repositories for training, live training curves on the headset, and Neural Net Lab.',
    results: [
      ['60 tools', 'the voice agent can call directly'],
      ['~11 s', 'for Albie to fix a stuck spiral classifier, from 52% to 92%'],
      ['5 people', 'at Gator Hack V'],
    ],
    stack: ['Unity 6', 'Meta XR SDK', 'Python', 'FastAPI', 'WebSockets', 'WebRTC', 'PyTorch', 'Grok Voice Agent API', 'Claude Agent SDK', 'build123d', 'RocketPy'],
    links: [['Devpost', 'https://devpost.com/software/albie'], ['GitHub', 'https://github.com/builtbyd3v/Albie'], ['Demo video', 'https://youtu.be/28D1QIcsdzI']],
    video: { id: '28D1QIcsdzI', poster: '/Project_images/albie.webp' },
    source: 'builtbyd3v/Albie',
    demo: 'albie',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'quest', at: [1, 2], label: 'Quest headset', sub: 'Unity app', text: 'Panels, Albie and the microphone. It shows state but owns none: with the hub off, every panel still runs on mock data.' },
        { id: 'hub', at: [2, 2], label: 'FastAPI hub', sub: 'one process, one socket', text: 'Runs on the laptop. One WebSocket carries events and audio to the headset, and every module below plugs into it.' },
        { id: 'grok', at: [3, 1], label: 'Grok Voice Agent', sub: 'speech to speech', text: 'Holds one live session, so you can pause or interrupt. It calls quick tools itself and delegates anything slow.' },
        { id: 'claude', at: [4, 1], label: 'Claude Agent SDK', sub: 'code and questions', text: 'Reads the repository, changes code and answers deeper questions in the background. You approve every code change.' },
        { id: 'ml', at: [3, 2], label: 'ML module', sub: 'forge-sdk', mine: true, text: 'Point it at a repository and it classifies the model, framework and training file with a confidence score, asks when unsure, and writes a small adapter.' },
        { id: 'train', at: [4, 2], label: 'Live training', sub: 'PyTorch run', mine: true, text: 'The adapter streams the run, epoch by epoch, to curves around you. Ask what to improve and Albie diagnoses it, makes a change and retrains.' },
        { id: 'cad', at: [3, 3], label: 'CAD module', sub: 'build123d, RocketPy', text: 'A spoken edit sets numbers in a parametric part, which rebuilds with its stability and flight figures.' },
        { id: 'bridge', at: [2, 3], label: 'Screen bridge', sub: 'WebRTC', text: 'Streams the real VS Code, extensions included, into the headset, with JPEG frames as the fallback.' },
      ],
      edges: [['quest', 'hub'], ['hub', 'grok'], ['grok', 'claude'], ['hub', 'ml'], ['ml', 'train'], ['hub', 'cad'], ['hub', 'bridge'], ['bridge', 'quest']],
    },
  },

  pharmaguard: {
    name: 'PharmaGuard',
    kind: 'Drug-shortage operations for hospital pharmacies, inside Jira',
    award: 'Built for Atlassian Codegeist 2026',
    problem:
      'A drug shortage reaches every hospital in a health system at once, and each pharmacy works out alone who has stock to spare and whether policy allows a transfer.',
    approach:
      'Four agents share the work, and the language model never does the arithmetic. A linear program computes the plan, policy checks cite the exact Confluence section and block when a page is broken, and nothing is written until a pharmacist approves.',
    mine: 'In a team of four I built the Rovo agent and its 8 actions, the 4 read-only MCP tools and the Teamwork Graph panel, and set up the app.',
    results: [
      ['8 actions', 'on the Rovo agent, three of them behind a confirmation card'],
      ['800+', 'automated tests'],
      ['70', 'synthetic hospitals across all 50 states'],
    ],
    stack: ['Atlassian Forge', 'Rovo agents', 'MCP', 'Node.js', 'openFDA', 'Linear programming', 'React', 'React Three Fiber', 'Confluence', 'Jira Service Management'],
    links: [['Devpost', 'https://devpost.com/software/pharmaguard-a9hxbf'], ['GitHub', 'https://github.com/AIForge10/PharmaGuard'], ['Demo video', 'https://youtu.be/x_zTx4f8rk4']],
    video: { id: 'x_zTx4f8rk4', poster: '/Project_images/pharmaguard.webp' },
    source: 'AIForge10/PharmaGuard',
    demo: 'pharmaguard',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'fda', at: [1, 1], label: 'openFDA feed', sub: 'read every hour', text: 'Live drug-shortage records. If the feed cannot be read, an archived snapshot takes over and the app says so.' },
        { id: 'policy', at: [1, 3], label: 'Confluence policies', sub: 'transfer, cold chain', text: 'The hospital\'s own rules.' },
        { id: 'rovo', at: [1, 2], label: 'Rovo agent', sub: '8 actions, 4 MCP tools', mine: true, text: 'Answers questions such as "Which hospital runs out next?" with sources. MCP clients can ask the same questions and propose a plan, but never approve one.' },
        { id: 'scout', at: [2, 1], label: 'Inventory Scout', sub: 'days of supply', text: 'Matches shortages to the formulary and works out how many days each hospital has left.' },
        { id: 'verify', at: [2, 3], label: 'Policy Verifier', sub: 'fails closed', text: 'Allows or blocks each route and cites the section. A broken policy page cannot switch a safety rule off.' },
        { id: 'solve', at: [3, 2], label: 'Optimizer', sub: 'linear program', text: 'Moves whole cases only, never takes a donor below its safety stock, and never uses a blocked route. The same inputs always give the same plan.' },
        { id: 'human', at: [4, 2], label: 'Pharmacist approves', sub: 'in Rovo or on the map', text: 'The gate. Before this point the app has only read data and proposed a plan.' },
        { id: 'write', at: [4, 3], label: 'Jira and Confluence', sub: 'incident, tasks, brief', text: 'After approval the coordinator opens the incident, adds one linked task per transfer and writes the brief.' },
        { id: 'graph', at: [4, 1], label: 'Teamwork Graph panel', sub: 'linked work', mine: true, text: 'Shows the work linked to each incident.' },
      ],
      edges: [['fda', 'scout'], ['policy', 'verify'], ['scout', 'solve'], ['verify', 'solve'], ['rovo', 'scout'], ['rovo', 'verify'], ['solve', 'human'], ['human', 'write'], ['human', 'graph']],
    },
  },

  summariq: {
    name: 'SummarIQ',
    kind: 'Helps researchers understand scientific papers, especially the math',
    award: 'Working prototype, not online yet',
    problem: 'Reading papers takes time, many summary tools lose the math, and their claims are hard to check.',
    approach:
      'A language model writes the prose and must cite numbered passages of the paper. The math is left to fixed rules: they match symbols only when both papers give evidence, compare the update rules term by term, and mark unclear matches "not sure".',
    mine: 'My own project: reading LaTeX and PDF papers, the source check on summaries, the equation comparison and its answer key, the API and the page.',
    results: [
      ['121 of 121', 'differences found on the 21 pairs in its answer key, none wrong. Those 7 papers were used during development, so expect less on others'],
      ['3 ways', 'to use it: summarize a paper, compare any two, or compare the equations of two optimizer papers'],
      ['No AI model', 'needed to compare equations from arXiv links or LaTeX files'],
    ],
    limits: [
      'The equation comparison works only for optimizer papers, and refuses many it has not seen.',
      'Summaries can be wrong, so check important claims against the source.',
      'From PDFs, the model copies equations from page images and can make mistakes.',
    ],
    stack: ['React', 'TypeScript', 'Tailwind', 'KaTeX', 'Vite', 'Python', 'FastAPI', 'LaTeX parsing', 'pdfminer', 'Tesseract OCR', 'Gemini or any OpenAI-compatible API', 'Postgres', 'SQLite', 'Docker', 'GitHub Actions', 'Prometheus', 'Grafana'],
    links: [['GitHub', 'https://github.com/Satyabratadas/SummarIQ'], ['Video of the first version', 'https://youtu.be/uZSs3ksrZ98']],
    video: { id: 'uZSs3ksrZ98', poster: '/Project_images/SummarIQ-first-version.webp', note: 'This shows the first version. The page and the equation comparison are new since then.' },
    sourceNote: 'This describes the current version. The code is public at Satyabratadas/SummarIQ.',
    demo: 'summariq',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'page', at: [1, 1], label: 'Page', sub: 'React in the browser', text: 'Paste an arXiv link or upload a file. Click a sentence of the summary to read the passage it came from.' },
        { id: 'gate', at: [1, 2], label: 'Gateway', sub: 'what may pass', text: 'Lets only the allowed routes through, and limits the upload size and the number of jobs.' },
        { id: 'api', at: [1, 3], label: 'API', sub: 'FastAPI', text: 'Looks for a saved result first, so a paper that was already processed is not processed again. New work counts towards a daily limit.' },
        { id: 'read', at: [2, 2], label: 'Reading', sub: 'LaTeX or PDF', text: 'Turns the paper into numbered passages and equations, in a separate process with a time limit. Scanned pages go through OCR.' },
        { id: 'sum', at: [3, 1], label: 'Summarize', sub: 'language model', text: 'Writes the main result, contributions, method, results, limitations and key equations, and cites passage numbers.' },
        { id: 'cite', at: [4, 1], label: 'Source check', sub: 'every sentence', text: 'Flags sentences that cite no passage, or whose numbers are not in the passage they cite.' },
        { id: 'diff', at: [3, 3], label: 'Compare equations', sub: 'fixed rules', text: 'Matches symbols by what each paper says they mean, writes both update rules in one notation and compares them term by term. If it cannot, it shows two summaries side by side.' },
        { id: 'num', at: [4, 3], label: 'Number check', sub: 'where possible', text: 'Runs both rules on the same numbers. This is how it finds that AdamW equals Adam when λ = 0 and η = 1.' },
        { id: 'store', at: [4, 2], label: 'Storage', sub: 'Postgres or SQLite', text: 'Keeps finished results: Postgres online, SQLite on a local machine.' },
      ],
      edges: [['page', 'gate'], ['gate', 'api'], ['api', 'read'], ['read', 'sum'], ['read', 'diff'], ['sum', 'cite'], ['diff', 'num'], ['cite', 'store'], ['num', 'store']],
    },
  },

  shipsight: {
    name: 'ShipSight AI',
    kind: 'Finding ships in satellite images with classical machine learning',
    award: 'Course project, University of Florida',
    problem:
      'A satellite scene is large and mostly empty sea. The question was how far classical models get on it, and what shrinking the features first does to accuracy and speed.',
    approach:
      'Three classifiers were trained on 80 by 80 pixel patches, each on raw pixels and after PCA, Isomap and LLE. To search a whole scene, a window slides across it and the chosen model judges each patch.',
    mine: 'My own course project: the experiments, the evaluation and the scene scanner.',
    results: [
      ['96.88%', 'of 800 test patches classified correctly by Random Forest with PCA, the most accurate combination'],
      ['94.25%', 'by Random Forest with Isomap, the model used on full scenes'],
      ['3 × 4', 'classifiers and feature sets compared'],
    ],
    stack: ['Python', 'Scikit-learn', 'Random Forest', 'Logistic Regression', 'Linear SVM', 'PCA', 'Isomap', 'LLE', 'NumPy'],
    links: [['GitHub', 'https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images']],
    source: 'Satyabratadas/Ship_Detection_Using_Satellite_Images',
    demo: 'shipsight',
    diagram: {
      columns: 5,
      nodes: [
        { id: 'scene', at: [1, 1], label: 'Satellite scene', mine: true, text: 'A full image, far larger than anything the model was trained on.' },
        { id: 'patch', at: [2, 1], label: 'Sliding window', sub: '80 px, step 40', mine: true, text: 'Cuts the scene into overlapping 80 by 80 patches, so a ship on one border sits inside the next.' },
        { id: 'iso', at: [3, 1], label: 'Isomap', sub: '19,200 → 10', mine: true, text: 'Reduces every patch to 10 numbers that keep neighbouring patches close together.' },
        { id: 'rf', at: [4, 1], label: 'Random Forest', sub: '100 trees', mine: true, text: 'Votes ship or no ship for each patch. Trees are at most 20 levels deep.' },
        { id: 'map', at: [5, 1], label: 'Overlay', sub: 'flagged patches', mine: true, text: 'Patches voted "ship" are shaded red on the scene.' },
      ],
      edges: [['scene', 'patch'], ['patch', 'iso'], ['iso', 'rf'], ['rf', 'map']],
    },
  },

  bistro: {
    name: 'Intelligent Bistro',
    kind: 'Ordering food by writing what you want',
    award: 'Open-source app',
    problem: 'Ordering by chat only works if free text ends up as an exact cart, even when the language model is wrong or unavailable.',
    approach:
      'The model never touches the cart. It returns a small list of typed actions, which the backend matches to real menu items. If it fails, a rule-based parser answers instead.',
    mine: 'My own project: the mobile app, the backend and the intent parsing.',
    results: [
      ['4 actions', 'the model may ask for: add, remove, change the quantity, clear the cart'],
      ['2 parsers', 'Gemini first, fixed rules as the fallback'],
    ],
    stack: ['React Native', 'Expo', 'TypeScript', 'Zustand', 'Node.js', 'Express', 'Google Gemini API'],
    links: [['GitHub', 'https://github.com/Satyabratadas/intelligent-bistro']],
    source: 'Satyabratadas/intelligent-bistro',
    diagram: {
      columns: 5,
      nodes: [
        { id: 'chat', at: [1, 1], label: 'Chat message', sub: 'Expo app', mine: true, text: 'For example: "Add two spicy chicken sandwiches and one lemonade."' },
        { id: 'api', at: [2, 1], label: 'Express API', mine: true, text: 'Receives the message and holds the menu.' },
        { id: 'gem', at: [3, 1], label: 'Gemini', sub: 'intent', mine: true, text: 'Turns the sentence into actions, each with an item and a quantity.' },
        { id: 'rules', at: [3, 2], label: 'Rule-based parser', sub: 'fallback', mine: true, text: 'Takes over when the model gives nothing usable, so ordering keeps working.' },
        { id: 'json', at: [4, 1], label: 'Typed actions', sub: 'JSON', mine: true, text: 'Matched against real menu items before anything changes.' },
        { id: 'cart', at: [5, 1], label: 'Cart', sub: 'Zustand store', mine: true, text: 'Applies the actions. The same store serves the buttons, so both ways of ordering agree.' },
      ],
      edges: [['chat', 'api'], ['api', 'gem'], ['api', 'rules'], ['gem', 'json'], ['rules', 'json'], ['json', 'cart']],
    },
  },

  patchwarden: {
    name: 'PatchWarden',
    kind: 'An incident-response agent that has to prove its fix',
    award: 'Open source, Apache 2.0',
    problem:
      'A coding agent will happily claim a bug is fixed. For an unattended agent the hard part is not writing a patch, it is knowing whether to believe it.',
    approach:
      'The model proposes and trusted code decides. A fix counts only if, in a fresh sandbox at the exact commit, the failing test turns green, the original suite stays green and no protected test file changed. A person reviews every pull request.',
    mine: 'I led the agent and integration side, from the first Nemotron tests to the hosted demo and the submission.',
    built: [
      ['Foundation', 'The repository, the Python environment with pinned dependencies, and the day-one Nemotron tests that shaped the design.'],
      ['Model client', 'Nebius Token Factory with retries, token caps, a model health check and a replay cache.'],
      ['Repair', 'The context reader, the diagnosis and patch prompts, the bounded repair loop and the model ladder.'],
      ['Proof', 'The baseline check and the independent verifier.'],
      ['Orchestration', 'The orchestrator with its secondary repair loop, and the review-only GitHub pull request step.'],
      ['Delivery', 'The demo target repository, E2B and Northflank hosting, the evaluation, the demo video and the submission.'],
    ],
    results: [
      ['32 live runs', 'on a seeded checkout app, with every fix verified'],
      ['0', 'false positives across those runs'],
      ['6 of 6', 'alerts with only a stack trace, reproduced by a test the model wrote'],
    ],
    stack: ['Python', 'FastAPI', 'NVIDIA Nemotron', 'Nebius Token Factory', 'E2B sandboxes', 'Tavily', 'pytest', 'SQLite', 'GitHub API', 'Northflank'],
    links: [['GitHub', 'https://github.com/AIForge10/patchwarden'], ['Live demo', 'https://p01--patchwarden-api--smbsdvp245v8.code.run/ui/'], ['Demo video', 'https://youtu.be/-sQQZBR6b8Q']],
    video: { id: '-sQQZBR6b8Q', poster: '/Project_images/patchwarden.webp' },
    sourceNote: 'The architecture and results come from the public repository AIForge10/patchwarden.',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'alert', at: [1, 1], label: 'Signed alert', sub: 'exact commit', text: 'Accepted only with a valid signature, an allowed repository and a full commit hash.' },
        { id: 'repro', at: [2, 1], label: 'Reproduce', sub: 'test must fail', text: 'If the alert carries only a stack trace, the model writes the failing test. It is accepted only if it crashes at the file and line the alert names, then it is locked.' },
        { id: 'patch', at: [3, 1], label: 'Patch', sub: 'Nemotron', mine: true, text: 'The model sees the real failure and the files it names. It may change application code only, in at most three attempts.' },
        { id: 'verify', at: [4, 1], label: 'Verify', sub: 'fresh sandbox', mine: true, text: 'Failing test green, original suite green, protected files unchanged. A rejection goes back as feedback, and the next attempt can use a larger model.' },
        { id: 'challenge', at: [4, 2], label: 'Challenge', sub: 'look for a second bug', text: 'Runs scenarios from a human-written catalogue. A second bug is reported only if it repeats and a known-good version passes the same scenario.' },
        { id: 'evidence', at: [3, 2], label: 'Evidence', sub: 'hashes, exit codes', text: 'Commit, patch and test hashes, commands, models and sources, all recorded by trusted code and never copied from model output.' },
        { id: 'pr', at: [2, 2], label: 'Pull request', sub: 'for a person', mine: true, text: 'Holds the fix, the new regression test and the evidence. PatchWarden never merges.' },
      ],
      edges: [['alert', 'repro'], ['repro', 'patch'], ['patch', 'verify'], ['verify', 'patch'], ['verify', 'challenge'], ['challenge', 'evidence'], ['evidence', 'pr']],
    },
  },

  backfill: {
    name: 'Backfill',
    kind: 'Do drug suppliers outperform during a shortage?',
    award: 'Winner, Solana Track, Gator Quant Hacks 2026',
    problem: 'A backtest is easy to fool: by using what was only known later, by testing until something works, or by changing the rules after the result.',
    approach:
      'Shortage notices are rebuilt from Internet Archive captures, so each trade sees only what was public that day. The rules, inputs and results are frozen, and their fingerprint is written to Solana.',
    mine: 'I engineered the backtesting pipeline and architected the on-chain audit layer.',
    results: [
      ['18,218', 'archived FDA page snapshots, 2014 to 2026'],
      ['9 of 9', 'pre-registered variants lost money, and all are published. The one positive rule was chosen after seeing results and is not statistically significant'],
      ['10 files', 'covered by the on-chain fingerprint'],
    ],
    stack: ['Python', 'Pandas', 'Solana', 'Snowflake', 'TimescaleDB', 'Gemini API', 'Webull OpenAPI', 'Vultr'],
    links: [['Devpost', 'https://devpost.com/software/backfill-1kpq2o'], ['GitHub', 'https://github.com/AIForge10/BackFill'], ['Demo video', 'https://youtu.be/mngZNkjJhEY']],
    video: { id: 'mngZNkjJhEY', poster: '/Project_images/backfill.webp' },
    source: 'AIForge10/BackFill',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'fda', at: [1, 1], label: 'FDA pages', sub: 'Internet Archive', text: 'What the FDA page said on each day, not what it says now.' },
        { id: 'price', at: [1, 2], label: 'Daily prices', sub: 'Webull', text: 'Cached with hashes, so every rerun reads the same numbers.' },
        { id: 'signal', at: [2, 1], label: 'Signals', sub: 'who can still supply', text: 'Turns pages into shortage events and evidence that a supplier still had the drug.' },
        { id: 'test', at: [3, 1], label: 'Backtest', sub: 'hedge, costs, caps', text: 'Simulates each trade with a market hedge, trading costs and position limits.' },
        { id: 'freeze', at: [4, 1], label: 'Frozen release', sub: 'SHA-256', text: 'Hypothesis, rules, inputs and results are hashed together.' },
        { id: 'chain', at: [4, 2], label: 'Solana memo', sub: 'devnet', text: 'Proves the files existed unchanged at that time. It does not make an earlier backtest out-of-sample.' },
        { id: 'dash', at: [3, 2], label: 'Dashboard', sub: 'verify now', text: 'Recomputes the fingerprint and compares it with the one on chain.' },
      ],
      edges: [['fda', 'signal'], ['price', 'test'], ['signal', 'test'], ['test', 'freeze'], ['freeze', 'chain'], ['chain', 'dash']],
    },
  },

  cypresswatch: {
    name: 'CypressWatch',
    kind: 'One hazard score per job site for utility crews',
    award: 'SwampHacks XII, Sperry Tech PlanIT Control Challenge',
    problem: 'Weather, lightning, flood, fire and wildlife data live in different places. A crew in the field needs one answer, and needs it before the lightning arrives.',
    approach:
      'Code decides the facts and Gemini writes the words. The score comes from a trained model, stop-work comes from fixed rules, and every generated sentence is checked against the facts before anyone sees it.',
    mine: 'I built the LightGBM hazard model, the Gemini briefings and photo triage, and the TimescaleDB backend with Solana-anchored audit logs.',
    results: [
      ['0.889', 'ROC AUC on 2023 and 2024, against 0.664 for a month-only baseline'],
      ['188,448', 'site-days of history across 60 Florida plants'],
      ['~4 s', 'to triage a crew photo'],
    ],
    stack: ['Python', 'LightGBM', 'SHAP', 'FastAPI', 'TimescaleDB', 'Gemini API', 'Solana', 'React', 'Vultr'],
    links: [['Devpost', 'https://devpost.com/software/cypresswatch'], ['GitHub', 'https://github.com/AIForge10/CypressWatch']],
    source: 'AIForge10/CypressWatch',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'data', at: [1, 1], label: 'Weather and lightning', sub: '60 plant sites', text: 'Forecasts, storm history and live lightning for every site, refreshed every 15 minutes.' },
        { id: 'db', at: [2, 1], label: 'TimescaleDB', sub: '10 years', mine: true, text: 'Stores the history that the model learns from and the live readings it scores.' },
        { id: 'model', at: [3, 1], label: 'Hazard model', sub: 'LightGBM', mine: true, text: 'Trained on 2015 to 2021 and tested on later years, so it never sees the future. SHAP values give the reasons for each score.' },
        { id: 'gem', at: [4, 1], label: 'Gemini', sub: 'words only', mine: true, text: 'Explains the score and writes the daily briefing in English and Spanish. Numbers that are not in the facts are rejected.' },
        { id: 'stop', at: [2, 2], label: 'Stop-work engine', sub: '10 miles, 30 minutes', text: 'A strike within ten miles stops work and starts a countdown on the phone and on a buzzer at the site.' },
        { id: 'crew', at: [3, 2], label: 'Crew and supervisor apps', text: 'The crew reports hazards with photos, and the supervisor confirms them.' },
        { id: 'chain', at: [4, 2], label: 'Safety ledger', sub: 'Solana', mine: true, text: 'Decisions are anchored on chain, so the safety record can be checked by every company on the project.' },
      ],
      edges: [['data', 'db'], ['db', 'model'], ['model', 'gem'], ['data', 'stop'], ['stop', 'crew'], ['gem', 'crew'], ['crew', 'chain']],
    },
  },

  bend: {
    name: 'Bend With Us',
    kind: 'Home physical therapy that measures the joint',
    award: 'ShellHacks 2026, participant',
    problem: 'Between clinic visits nobody measures how far a joint bends, so the therapist works from guesses.',
    approach:
      'The camera stays private: pose tracking runs in the browser and only angles, repetitions and pain scores leave the device. Gemini may draft a change to the plan, clinical rules can veto it, and the therapist approves it.',
    mine: 'Built in a team of four. My part is described on the card: the angle and repetition tracking platform and its FastAPI backend with live telemetry.',
    results: [
      ['5 joints', 'knee, hip, shoulder, elbow and wrist'],
      ['11 : 1', 'compression of the stored angle data'],
      ['0 frames', 'of video leave the device'],
    ],
    stack: ['React', 'MediaPipe Pose', 'FastAPI', 'WebSockets', 'Server-sent events', 'TimescaleDB', 'Gemini API', 'ElevenLabs'],
    links: [['Devpost', 'https://devpost.com/software/bend-with-us'], ['GitHub', 'https://github.com/AIForge10/RehabBuddy'], ['Demo video', 'https://youtu.be/U5zFyfAhQO4']],
    video: { id: 'U5zFyfAhQO4', poster: '/Project_images/bend-with-us.webp' },
    source: 'AIForge10/RehabBuddy',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'cam', at: [1, 1], label: 'Camera', sub: 'stays on the device', text: 'Any webcam or phone. The app checks placement, framing and light first.' },
        { id: 'pose', at: [2, 1], label: 'MediaPipe Pose', sub: 'in the browser', text: 'Finds the body landmarks on the device, so video never has to be sent.' },
        { id: 'angle', at: [3, 1], label: 'Joint angle and reps', text: 'Measures the angle at the joint.' },
        { id: 'voice', at: [4, 1], label: 'Voice coach', sub: 'ElevenLabs', text: 'Counts aloud in English or Spanish, and stops at once when the patient says it hurts.' },
        { id: 'api', at: [3, 2], label: 'FastAPI', sub: 'WebSocket in, SSE out', text: 'Receives angles as they happen and passes them to the therapist\'s live view.' },
        { id: 'db', at: [2, 2], label: 'TimescaleDB', sub: 'every angle frame', text: 'Keeps each session, so the range of motion can be followed over weeks.' },
        { id: 'plan', at: [1, 2], label: 'Therapist decides', sub: 'Gemini drafts', text: 'A suggested plan cites the patient\'s own numbers and reaches the patient only after approval.' },
      ],
      edges: [['cam', 'pose'], ['pose', 'angle'], ['angle', 'voice'], ['angle', 'api'], ['api', 'db'], ['db', 'plan']],
    },
  },

  juggleiq: {
    name: 'JuggleIQ',
    kind: 'A soccer juggling coach that watches the ball',
    award: 'Hacklytics 2026, participant',
    problem: 'A ball in a phone video is small, fast and often hidden, so a detector alone loses it exactly when the touch happens.',
    approach:
      'YOLO finds the ball, and a Kalman filter carries it through frames where the detector sees nothing. A touch is the moment the ball turns and starts to rise, matched to the nearest foot from MediaPipe.',
    mine: 'I led the backend machine-learning and computer-vision pipeline in a team of four.',
    results: [
      ['48 hours', 'from idea to working prototype'],
      ['12 frames', 'the filter may bridge before it gives up'],
    ],
    stack: ['Python', 'YOLO', 'MediaPipe', 'OpenCV', 'Kalman filter', 'FastAPI', 'React'],
    links: [['Devpost', 'https://devpost.com/software/juggleiq'], ['GitHub', 'https://github.com/SportsAnalytics10/JuggleIQ'], ['Demo video', 'https://youtu.be/s3JzzzPyIjI']],
    video: { id: 's3JzzzPyIjI' },
    source: 'SportsAnalytics10/JuggleIQ',
    diagram: {
      columns: 4,
      nodes: [
        { id: 'video', at: [1, 1], label: 'Uploaded video', text: 'A short clip from the browser, sent to a FastAPI server on a GPU.' },
        { id: 'yolo', at: [2, 1], label: 'YOLO', sub: 'ball detection', mine: true, text: 'Looks for the ball in every frame.' },
        { id: 'kalman', at: [3, 1], label: 'Kalman filter', sub: 'position, speed', mine: true, text: 'Smooths the path and predicts it while the ball is hidden.' },
        { id: 'pose', at: [2, 2], label: 'MediaPipe', sub: 'legs and feet', mine: true, text: 'Tracks the feet and the bend of the knee.' },
        { id: 'touch', at: [3, 2], label: 'Touch detection', mine: true, text: 'Finds each touch, which foot it was, the rhythm, the height and the sideways drift.' },
        { id: 'report', at: [4, 2], label: 'Report', sub: 'score and tips', text: 'Charts, a skill score and coaching tips, and an annotated video.' },
      ],
      edges: [['video', 'yolo'], ['yolo', 'kalman'], ['video', 'pose'], ['kalman', 'touch'], ['pose', 'touch'], ['touch', 'report']],
    },
  },
}
