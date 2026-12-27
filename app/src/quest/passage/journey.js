// From computer science to modern AI in six steps, one for each stretch between two temples.
// Years, degrees and employers come from the portfolio's own data; only the short themes live here.

const THEMES = [
  { theme: 'Computer science', school: 'B.Tech' },
  { theme: 'Data pipelines', company: 'SCI-BI' },
  { theme: 'Mobile engineering', company: 'ARC' },
  { theme: 'Artificial intelligence', school: 'M.S.' },
  { theme: 'Real-time vision models', company: 'Evy' },
  { theme: '3D vision research', company: 'TEA Lab' },
]

/** [{ year, theme, where }], oldest first. A step whose source has gone from the data is left out. */
export function journey(education, experience) {
  const steps = []
  for (const { theme, school, company } of THEMES) {
    const from = school ? education.find((e) => e.degree.startsWith(school)) : experience.find((x) => x.company.includes(company))
    if (!from) continue
    steps.push({ year: from.period.match(/\d{4}/)[0], theme, where: from.degree ?? from.company })
  }
  return steps
}
