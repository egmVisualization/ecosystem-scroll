import { useRef } from 'react'
import * as d3 from 'd3'
import { useDimensions } from './hooks/useDimensions'

const MARGIN = { top: 4, right: 40, bottom: 4, left: 72 }   // left: room for level names
const ROW_HEIGHT = 46                                        // space for each bar, in pixels

// Responsive wrapper: measures its box and passes the size on. It does nothing else.
export default function ResponsiveLevelBars(props) {
  const chartRef = useRef(null)
  const { width } = useDimensions(chartRef)
  const height = props.data.length * ROW_HEIGHT + MARGIN.top + MARGIN.bottom

  return (
    <div ref={chartRef} style={{ width: '100%', height }}>
      <LevelBars width={width} height={height} {...props} />
    </div>
  )
}

// The chart itself: horizontal bars, one per geographic level
function LevelBars({ width, height, data, selected, onSelect }) {
  if (width === 0) return null

  const boundsWidth = width - MARGIN.left - MARGIN.right
  const boundsHeight = height - MARGIN.top - MARGIN.bottom

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.count)])
    .range([0, boundsWidth])

  const y = d3.scaleBand()
    .domain(data.map(d => d.level))
    .range([0, boundsHeight])
    .padding(0.3)

  return (
    <svg width={width} height={height} className="level-bars">
      <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
        {data.map(d => {
          const middle = y(d.level) + y.bandwidth() / 2
          const isSelected = d.level === selected
          return (
            <g
              key={d.level}
              className={isSelected ? 'level-row selected' : 'level-row'}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${d.level}: ${d.count} assessments. Show on map.`}
              onClick={() => onSelect(d.level)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(d.level)
                }
              }}
            >
              {/* Invisible strip across the whole row, so it's easy to click or tap */}
              <rect className="row-hit" x={-MARGIN.left} y={y(d.level)}
                width={width} height={y.bandwidth()} />
              <text className="level-label" x={-10} y={middle} dy="0.35em" textAnchor="end">
                {d.level}
              </text>
              <rect className="level-bar" x={0} y={y(d.level)}
                width={x(d.count)} height={y.bandwidth()} />
              <text className="level-value" x={x(d.count) + 8} y={middle} dy="0.35em">
                {d.count}
              </text>
            </g>
          )
        })}

        {/* Light baseline where every bar starts */}
        <line className="baseline" x1={0} x2={0} y1={0} y2={boundsHeight} />
      </g>
    </svg>
  )
}
