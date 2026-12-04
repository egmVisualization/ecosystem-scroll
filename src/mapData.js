import * as d3 from 'd3'
import * as topojson from 'topojson-client'
import us from 'us-atlas/counties-albers-10m.json'
import assessments from './data/assessments.json'
import places from './data/places.json'

// ===== Names =====
export const STATE_NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  PR: 'Puerto Rico',
}

// The order levels appear in, and the map views
export const LEVELS = ['City', 'County', 'State', 'Region']
export const VIEWS = ['All', ...LEVELS]

// Plural names for buttons and list headings
export const PLURAL = { All: 'All', City: 'Cities', County: 'Counties', State: 'States', Region: 'Regions' }

// ===== Assessments =====
export { assessments }
const assessmentsById = new Map(assessments.map(a => [a.id, a]))

// One line describing an assessment, for hovers and the list (no client names)
export function describeAssessment(a) {
  const when = a.status === 'In progress' ? 'in progress' : a.year
  if (a.level === 'Region') return `${a.area} regional assessment, ${when}`
  if (a.level === 'State') return `Statewide assessment, ${when}`
  return `${a.level} assessment, ${when}`
}

// Hover text for each kind of place
function cityLabel(p) {
  return p.state === 'DC' ? p.name : `${p.name}, ${STATE_NAMES[p.state]}`
}

function countyLabel(p) {
  const state = STATE_NAMES[p.state]
  // Virginia's independent cities have county-level FIPS codes from 51500 up
  if (p.state === 'VA' && Number(p.fips.slice(2)) >= 500) return `${p.name}, ${state}`
  // Louisiana has parishes; the data may already include the word
  if (p.state === 'LA') return `${p.name.replace(/ Parish$/, '')} Parish, ${state}`
  return `${p.name} County, ${state}`
}

// Sorts a mark's assessments: most recent first, in-progress at the top
const byRecency = (a, b) =>
  (b.status === 'In progress') - (a.status === 'In progress') || b.year - a.year

// ===== Map shapes =====
// The map file is already projected (Albers USA, with Alaska and Hawaii inset)
// to a 975 × 610 canvas. Cities use the same projection so they line up.
export const MAP_WIDTH = 975
export const MAP_HEIGHT = 610
export const albers = d3.geoAlbersUsa().scale(1300).translate([487.5, 305])

export const nation = topojson.feature(us, us.objects.nation)
export const stateBorders = topojson.mesh(us, us.objects.states, (a, b) => a !== b)
export const allStateShapes = topojson.feature(us, us.objects.states).features

const stateShapeByName = new Map(allStateShapes.map(f => [f.properties.name, f]))
const countyShapeById = new Map(
  topojson.feature(us, us.objects.counties).features.map(f => [f.id, f])
)

// ===== Marks: one per place, however many assessments cover it =====
// Groups the place rows by a key, so each place is drawn once and
// carries the list of every assessment that covers it.
function groupPlaces(rows, keyOf) {
  return d3.groups(rows, keyOf).map(([key, list]) => ({
    key,
    first: list[0],
    assessments: [...new Set(list.map(p => p.assessmentId))]
      .map(id => assessmentsById.get(id))
      .sort(byRecency),
  }))
}

// Statewide assessments, by state abbreviation. Counties and cities list these too,
// since a statewide assessment covers every place in the state.
const statewideByState = d3.group(
  places.filter(p => p.type === 'State').map(p => assessmentsById.get(p.assessmentId)),
  a => places.find(p => p.assessmentId === a.id).state
)

function withStatewide(mark) {
  const statewide = statewideByState.get(mark.first.state) ?? []
  const all = [...mark.assessments, ...statewide.filter(a => !mark.assessments.includes(a))]
  return { ...mark, assessments: all.sort(byRecency) }
}

export const cityMarks = groupPlaces(
  places.filter(p => p.type === 'City'),
  p => `city-${p.state}-${p.name}`
).map(withStatewide).map(g => ({
  ...g,
  kind: 'city',
  label: cityLabel(g.first),
  point: albers([g.first.lon, g.first.lat]),   // position on the 975 × 610 canvas
}))

export const stateMarks = groupPlaces(
  places.filter(p => p.type === 'State'),
  p => `state-${p.state}`
).map(g => ({
  ...g,
  kind: 'state',
  label: STATE_NAMES[g.first.state],
  shape: stateShapeByName.get(g.first.name),
}))

export const countyMarks = groupPlaces(
  places.filter(p => p.type === 'County'),
  p => `county-${p.fips}`
).map(g => ({
  ...withStatewide(g),
  kind: 'county',
  label: countyLabel(g.first),
  shape: countyShapeById.get(g.first.fips),
  // Shown in the County view only if a county-level assessment covers it
  // (counties that are only part of a region appear in the Region view instead)
  countyLevel: g.assessments.some(a => a.level === 'County'),
}))

// One color per region in the Regions view, from the IA chart palette.
// Appalachia and The South share a long border, so they get the most contrasting pair.
// Matcha is left out, since the guidelines say not to pair it with Impact Emergency.
export const REGION_COLORS = {
  'Appalachia': '#006a91',   // IA Teal
  'The South': '#cb9700',    // Gold
  'Borderlands': '#9a2f20',  // Impact Emergency
  'North Texas': '#0b386d',  // Chart Navy
  'Chicagoland': '#5f7531',  // Plum
}
const NEW_REGION_COLOR = '#78909c'   // Slate, for any region added later without a color

// Each region becomes one shape, with its counties merged and inner borders removed
export const regionMarks = assessments
  .filter(a => a.level === 'Region')
  .map(a => {
    const fipsCodes = new Set(
      places.filter(p => p.assessmentId === a.id).map(p => p.fips)
    )
    const geometries = us.objects.counties.geometries.filter(g => fipsCodes.has(g.id))
    return {
      key: `region-${a.id}`,
      kind: 'region',
      label: a.area,
      color: REGION_COLORS[a.area] ?? NEW_REGION_COLOR,
      assessments: [a],
      shape: topojson.merge(us, geometries),
    }
  })

// ===== Headline numbers =====
const inProgress = assessments.filter(a => a.status === 'In progress').length
const stateCodes = new Set(places.map(p => p.state))

export const headline = {
  assessments: assessments.length,
  inProgress,
  clients: new Set(assessments.map(a => a.client)).size,
  states: [...stateCodes].filter(s => s !== 'DC').length,
  includesDC: stateCodes.has('DC'),
  firstYear: d3.min(assessments, a => a.year),
}

// Assessments per level, largest first
export const levelCounts = d3.rollups(assessments, list => list.length, a => a.level)
  .map(([level, count]) => ({ level, count }))
  .sort((a, b) => b.count - a.count || LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
