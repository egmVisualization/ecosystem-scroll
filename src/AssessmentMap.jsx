import { useEffect, useMemo, useRef, useState } from 'react'
import * as d3 from 'd3'
import { useDimensions } from './hooks/useDimensions'
import {
  nation, stateBorders, allStateShapes,
  cityMarks, stateMarks, countyMarks, regionMarks, describeAssessment,
} from './mapData'

// Responsive wrapper: the CSS gives this box the map's shape (975 × 610),
// the hook measures it, and the map draws itself to fit.
export default function ResponsiveAssessmentMap(props) {
  const mapRef = useRef(null)
  const { width, height } = useDimensions(mapRef)

  return (
    <div ref={mapRef} className="map-box">
      <AssessmentMap width={width} height={height} {...props} />
    </div>
  )
}

function AssessmentMap({ width, height, view }) {
  const svgRef = useRef(null)
  const [hovered, setHovered] = useState(null)    // { mark, x, y }: the place under the mouse
  const [selected, setSelected] = useState(null)  // the place last clicked or tapped

  // A new view starts with nothing hovered or selected
  useEffect(() => {
    setHovered(null)
    setSelected(null)
  }, [view])

  // ----- Map math (D3), recalculated only when the size changes -----
  const geo = useMemo(() => {
    if (!width || !height) return null
    const fit = d3.geoIdentity().fitSize([width, height], nation)   // scales the map to the box
    const path = d3.geoPath(fit)
    return {
      background: allStateShapes.map(f => ({ key: f.id, d: path(f) })),
      borders: path(stateBorders),
      states: stateMarks.map(m => ({ ...m, d: path(m.shape) })),
      counties: countyMarks.map(m => ({ ...m, d: path(m.shape), center: path.centroid(m.shape) })),
      regions: regionMarks.map(m => ({ ...m, d: path(m.shape) })),
      cities: cityMarks.map(m => ({ ...m, xy: fit(m.point) })),
    }
  }, [width, height])

  if (!geo) return null

  const narrow = width < 560
  const cityRadius = narrow ? 4.5 : 6

  // ----- Which places each view shows -----
  const showStates = view === 'All' || view === 'State'
  const showCounty = m => view === 'All' || (view === 'County' && m.countyLevel)
  const showRegions = view === 'Region'
  const showCities = view === 'All' || view === 'City'

  // ----- Hover (mouse) shows a quick tooltip; click or tap opens the details box -----
  function pointerAt(event) {
    const box = svgRef.current.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const interactions = mark => ({
    onPointerMove: event => {
      if (event.pointerType === 'mouse') setHovered({ mark, ...pointerAt(event) })
    },
    onPointerLeave: event => {
      if (event.pointerType === 'mouse') setHovered(null)
    },
    onClick: event => {
      event.stopPropagation()               // so the map background doesn't clear it
      setSelected(mark)
    },
  })

  const markClass = visible => (visible ? 'mark on' : 'mark off')

  // ----- Legend for the current view -----
  // Each entry: what it says, whether its key is a square or a circle, and an optional color
  const regionLegend = [...regionMarks]
    .sort((a, b) => a.label.localeCompare(b.label))
    .map(m => ({ text: m.label, kind: 'area', color: m.color }))

  const legend = {
    All: [{ text: 'Area assessed', kind: 'area' }, { text: 'City assessed', kind: 'city' }],
    City: [{ text: 'City assessed', kind: 'city' }],
    County: [{ text: 'County assessed', kind: 'area' }],
    State: [{ text: 'State assessed', kind: 'area' }],
    Region: regionLegend,
  }[view]

  // Tooltip: quick summary, no links (it follows the mouse, so links couldn't be clicked)
  const hasReport = mark => mark.assessments.some(a => a.reportUrl)
  const tooltip = hovered && !narrow && (
    <>
      <strong className="detail-place">{hovered.mark.label}</strong>
      <ul className="detail-list">
        {hovered.mark.assessments.map(a => <li key={a.id}>{describeAssessment(a)}</li>)}
      </ul>
      {hasReport(hovered.mark) && <span className="tooltip-hint">Click for report links</span>}
    </>
  )

  // Details box: the clicked place, with a link to each report that exists
  const detailsBox = selected ? (
    <>
      <strong className="detail-place">{selected.label}</strong>
      <ul className="detail-list">
        {selected.assessments.map(a => (
          <li key={a.id}>
            {describeAssessment(a)}
            {a.reportUrl && (
              <>
                {' '}
                <a href={a.reportUrl} target="_blank" rel="noopener"
                  aria-label={`Read the ${a.area} report (opens in a new tab)`}>
                  Read the report
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  ) : (
    <span className="hint">
      {narrow ? 'Tap' : 'Click'} a place for details and links to published reports.
    </span>
  )

  // Outline whichever place is hovered or selected
  const outlined = [...new Set([hovered?.mark, selected].filter(Boolean))]

  return (
    <>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="map"
        onClick={() => setSelected(null)}
        role="img"
        aria-label={`Map of ecosystem assessments, ${view === 'All' ? 'all levels' : view.toLowerCase() + ' level'}. A full list follows the map.`}
      >
        {/* Every state, in light gray, as the base map */}
        {geo.background.map(s => <path key={s.key} d={s.d} className="land" />)}

        {/* Assessed places, drawn largest to smallest so smaller ones sit on top */}
        {geo.states.map(m => (
          <path key={m.key} d={m.d} className={markClass(showStates)} {...interactions(m)} />
        ))}
        {geo.counties.map(m => (
          <path key={m.key} d={m.d} className={markClass(showCounty(m))} {...interactions(m)} />
        ))}
        {geo.regions.map(m => (
          <path key={m.key} d={m.d} className={`${markClass(showRegions)} region`}
            style={{ fill: m.color }} {...interactions(m)} />
        ))}

        {/* State borders on top of the fills */}
        <path d={geo.borders} className="borders" />

        {/* County view: a ring around each county, since some are too small to see or tap */}
        {geo.counties.filter(m => m.countyLevel).map(m => (
          <circle key={`ring-${m.key}`} cx={m.center[0]} cy={m.center[1]} r={narrow ? 10 : 13}
            className={`${markClass(view === 'County')} ring`} {...interactions(m)} />
        ))}

        {/* Cities */}
        {geo.cities.map(m => (
          <circle key={m.key} cx={m.xy[0]} cy={m.xy[1]} r={cityRadius}
            className={`${markClass(showCities)} city`} {...interactions(m)} />
        ))}

        {/* Outline of the place being hovered or selected */}
        {outlined.map(m => m.d
          ? <path key={`hl-${m.key}`} d={m.d} className="highlight" />
          : <circle key={`hl-${m.key}`} cx={m.xy[0]} cy={m.xy[1]} r={cityRadius + 3} className="highlight" />
        )}
      </svg>

      <ul className="map-legend">
        {legend.map(item => (
          <li key={item.text}>
            <span className={`key key-${item.kind}`} style={item.color ? { background: item.color } : undefined} />
            {item.text}
          </li>
        ))}
      </ul>

      {/* Wide screens: quick tooltip beside the mouse */}
      {tooltip && (
        <div
          className="map-tooltip"
          style={{
            left: hovered.x > width - 270 ? hovered.x - 260 : hovered.x + 14,
            top: hovered.y,
            transform: hovered.y > height * 0.6 ? 'translateY(calc(-100% - 14px))' : 'translateY(14px)',
          }}
        >
          {tooltip}
        </div>
      )}

      {/* Every screen: details for the clicked or tapped place, with report links */}
      <div className="map-readout" aria-live="polite">{detailsBox}</div>
    </>
  )
}