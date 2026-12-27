# Satyabrata Das · Portfolio

One portfolio, three ways to explore it: a classic website, a neon island you drive around, and an ancient valley you explore on foot. All three run in the browser and tell the same story.

| Experience | Open it | What it is |
|---|---|---|
| **Classic** | [satyabratadas.github.io](https://satyabratadas.github.io/) | A fast, readable site with everything on one page |
| **Game Mode** | [/world/](https://satyabratadas.github.io/world/) | Drive a rover across a floating island. Each landmark is a section of the portfolio |
| **Quest Mode** | [/quest/](https://satyabratadas.github.io/quest/) | Walk, swim and climb through a valley with six temples, one per section |

[![Game Mode: a rover on a neon island](docs/screenshots/phases-4-5/game-after.jpg)](https://satyabratadas.github.io/world/)

## Game Mode

| | |
|---|---|
| ![Vision Mode with boxes, distances and a LiDAR sweep](docs/screenshots/phases-1-3/vision-mode.jpg) | ![Hologram of the Albie neural network](docs/screenshots/phases-4-5/hologram-albie.jpg) |
| **Vision Mode:** object tracking, distances, LiDAR and path prediction, calculated from the 3D scene and labelled as simulated | **Project holograms:** six projects explained as interactive 3D demos, each step naming its source |

- **Face Drive:** steer with your head, smile to accelerate, open your mouth to brake
- **Iris:** an optional guide drone that points to what you haven't seen yet
- **Driving:** suspension, drift, tyre marks, jumps and boost, with the Rapier physics engine
- **Live stats:** LeetCode and GitHub activity
- **12 hidden shards:** find them all to see the ending

## Quest Mode

| | |
|---|---|
| ![A lake with a waterfall in evening light](docs/screenshots/phases-6-8/quest-lake-after.jpg) | ![A puzzle that connects signals to projects](docs/screenshots/phases-6-8/discovery-projects.jpg) |
| **A living valley:** shared wind and clouds, light shafts, a reflecting pond, birds and footprints | **Six discoveries:** a short, optional puzzle in every temple. Nothing is locked behind them |

- **Six sacred flames:** reading a temple lights its flame
- **A portal between the worlds:** light all six and a gate opens to Game Mode
- **12 sun relics** hidden in the ruins

![The portal from the valley to the neon island](docs/screenshots/phases-6-8/quest-ending-portal.jpg)

## Classic site

[![The classic site's opening section](docs/screenshots/classic.jpg)](https://satyabratadas.github.io/)

About, education, skills, experience, hackathons, projects and contact on one page, with a resume to download. It is the quickest way to read everything, and both 3D modes link back to it.

## Controls

| | Game Mode | Quest Mode |
|---|---|---|
| Move | `W` `A` `S` `D` or arrow keys | `W` `A` `S` `D` or arrow keys |
| Faster | `Shift` to boost | `Shift` to run |
| Jump | `Space` | `Space`, also grabs ledges |
| Open a section | `E` inside a beam, or the bar at the bottom | `E` at a temple, or the quest log |
| Help and saved progress | `H` | `H` |
| Back to the start | `R` | `R` |
| Extras | `V` Vision Mode, `F` Face Drive, `C` drone | Mouse to look around |

On phones and tablets, both modes have a joystick and buttons.

## Featured projects

| Project | What it is | Links |
|---|---|---|
| **Albie** | Mixed-reality workspace for Meta Quest with a voice AI agent. 1st Place Overall and Best Open Source at Gator Hack V, team of 5 | [Devpost](https://devpost.com/software/albie) · [Code](https://github.com/builtbyd3v/Albie) |
| **PharmaGuard** | Atlassian Forge app that turns drug shortage data into transfer plans between hospitals, team of 4 | [Devpost](https://devpost.com/software/pharmaguard-a9hxbf) · [Code](https://github.com/AIForge10/PharmaGuard) |
| **PatchWarden** | Open-source agent that turns a production alert into a pull request, and only if tests in a fresh sandbox prove the fix. I led the agent and integration side | [Code](https://github.com/AIForge10/patchwarden) · [Live demo](https://p01--patchwarden-api--smbsdvp245v8.code.run/ui/) · [Video](https://youtu.be/-sQQZBR6b8Q) |
| **SummarIQ** | Summarizes research papers with a source for each sentence, and shows how the equations of two optimizer papers differ | [Code](https://github.com/Satyabratadas/SummarIQ) |
| **ShipSight AI** | Ship detection on satellite images with classical machine learning | [Code](https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images) |
| **Intelligent Bistro** | Restaurant app with ordering by natural-language chat | [Code](https://github.com/Satyabratadas/intelligent-bistro) |
| **ARC Facilities** | Enterprise iOS app for facility documents, with real-time sync | [App Store](https://apps.apple.com/in/app/arc-facilities-premier/id6739283887) |
| **ARC Print** | iOS print ordering with several payment gateways | [App Store](https://apps.apple.com/in/app/arc-print/id1452827125) |
| **WiProtect** | iOS app that checks how secure a Wi-Fi network is | [Code](https://github.com/Satyabratadas/WiProtect) |

## How it is built

| Part | Technology |
|---|---|
| Classic site | React 19, Anime.js, GSAP, Lenis, Spline |
| Both 3D modes | Three.js with custom GLSL, plain JavaScript modules |
| Physics (Game Mode) | Rapier, compiled to WebAssembly |
| Face tracking | MediaPipe Face Landmarker |
| Sound | Web Audio. Effects are synthesized in code; the Quest's narrator is a pre-rendered voice |
| Build and hosting | Vite, GitHub Pages |

- **Separate pages.** Each experience is its own Vite entry, so the classic site never downloads the code of the 3D modes, and the two worlds are never loaded together.
- **Loaded when needed.** Vision Mode, holograms, the drone, the temple discoveries and both endings are small separate downloads.
- **Adapts to the device.** Auto, High, Medium and Low presets, and a resolution that follows the frame rate.
- **Works for more people.** Keyboard and touch controls, reduced-motion support, skippable cinematics, and a way back to the classic site if WebGL is missing.
- **Private by default.** The camera starts only when you turn on Face Drive. Video is processed on your device and never uploaded. Progress is saved only in your browser.

**Measured performance:** 60 FPS in both modes on an Apple M4 Pro with a 60 Hz display (High preset, 1440×900 at 2x). A simulated phone, with a phone-sized screen and the CPU slowed 4×, held 59 to 60 FPS on Low.

## Run it locally

You need Node.js 20.19 or newer (or 22.12 or newer).

```bash
git clone https://github.com/Satyabratadas/Satyabratadas.github.io.git
cd Satyabratadas.github.io/app
npm install
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173/`, and add `world/` or `quest/` for the 3D modes.

| Command (from `app/`) | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Builds the site into `app/dist` |
| `npm run preview` | Serves that build locally |
| `node --test tests/` | Runs the unit tests for both 3D modes |
| `npx eslint src/world src/quest src/shared tests` | Lints the 3D modes and tests |
| `npm run lint` | Lints everything. The older classic components still have a few known findings |
| `npm run deploy` | Builds and publishes to the `gh-pages` branch |

## Project structure

```text
app/
├── index.html              classic site
├── world/index.html        Game Mode
├── quest/index.html        Quest Mode
├── public/                 images, resume, 3D hero, narration
├── src/
│   ├── App.jsx             classic site, with components/ and data/
│   ├── classic/            its projects, demos, skills and contact form
│   ├── world/              Game Mode
│   │   ├── data.js         content for both 3D modes
│   │   ├── vision/         Vision Mode
│   │   ├── holo/           project holograms
│   │   ├── companion/      Iris, the guide drone
│   │   └── finale/         the 12-shard ending
│   ├── quest/              Quest Mode
│   │   ├── nature/         weather, light, water, wildlife
│   │   ├── rites/          lighting the sacred flames
│   │   ├── discoveries/    the six temple puzzles
│   │   └── passage/        the six-flame ending and the portal
│   └── shared/             quality presets, loading, motion, saved progress
└── tests/                  unit tests
docs/screenshots/           before and after pictures
```

## Credits

- Hero character: assembled from CC0 assets by [Quaternius](https://quaternius.com)
- Narrator's voice: rendered with Piper, voice `en_US-joe-medium`
- 3D keyboard and key sounds on the classic site: [Naresh Khatri's 3d-portfolio](https://github.com/Naresh-Khatri/3d-portfolio)
- Full list: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)

## Use this project

This project is open source, and you are welcome to build your own portfolio from it.

1. **Fork it, don't copy and paste.** Use the [Fork button](https://github.com/Satyabratadas/Satyabratadas.github.io/fork). GitHub then shows "forked from Satyabratadas/Satyabratadas.github.io" at the top of your repository.
2. **Keep the licence.** Leave [`LICENSE`](LICENSE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) in your copy. The MIT License requires its copyright notice in every copy or substantial part of the code, including a single feature you reuse. Keep the notice at the top of the three HTML pages too.
3. **Give credit.** Please add this line to your README or your site's footer:

   ```markdown
   Based on [Satyabrata Das's portfolio](https://github.com/Satyabratadas/Satyabratadas.github.io)
   ```

4. **Replace the personal content with your own.** My name, photo, resume, biography, work history and project write-ups are not covered by the MIT License. Please don't publish them as yours.

| What to replace | Where |
|---|---|
| Content of the classic site | `app/src/App.jsx`, `app/src/classic/`, `app/src/data/`, `app/src/components/` |
| Content of both 3D modes | `app/src/world/data.js`, `app/src/world/holo/` |
| LeetCode and GitHub usernames | `app/src/classic/LeetCode.jsx`, `app/src/world/live.js` |
| Page titles and link previews | `app/index.html`, `app/world/index.html`, `app/quest/index.html` |
| Photo, resume, project images and preview card | `app/public/` |

### If it is copied without credit

Copying the code without its copyright notice breaks the licence and is copyright infringement. If I find such a copy, I will ask for the notice to be added. If it isn't, I may report the copy under [GitHub's DMCA policy](https://docs.github.com/en/site-policy/content-removal-policies/dmca-takedown-policy).

## License

The code is available under the [MIT License](LICENSE), Copyright (c) 2026 Satyabrata Das. Third-party material keeps its own licence, and personal content is not included. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Contact

**Satyabrata Das**, Computer Vision & ML Engineer

[Portfolio](https://satyabratadas.github.io/) · [LinkedIn](https://www.linkedin.com/in/satyabrata-lm10/) · [GitHub](https://github.com/Satyabratadas) · [LeetCode](https://leetcode.com/u/Satyabratadas10/) · [Kaggle](https://www.kaggle.com/satyabratadas10) · [Devpost](https://devpost.com/satyabratadas996)
