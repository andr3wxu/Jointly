import patterns from '../../shared/card-patterns.json';

// Faint line-art for the group kind: flight paths for trips, a skyline for home, a sunburst for everyday.
// Lines are drawn solid and the whole layer is faded at once, so overlapping strokes never look brighter or broken.
export default function CardPattern({ kind }) {
  const items = patterns.kinds[kind] || patterns.kinds.everyday;
  return <svg className="card-pattern" viewBox={patterns.viewBox} preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <g opacity={patterns.opacity} fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {items.map((item, index) => <path key={`${kind}-${index}`} d={item.d} transform={item.transform} strokeDasharray={item.dash} strokeWidth={item.width} fill={item.fill ? '#fff' : 'none'} />)}
    </g>
  </svg>;
}
