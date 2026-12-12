import {ArrowUpRight} from 'lucide-react';
import {businessZones, zonePath, type ZoneId} from './business';
import './direction-guide.css';

export function DirectionGuide({zone}: {zone: ZoneId}) {
  const name = businessZones.find(item => item.id === zone)?.name;
  return (
    <a className="direction-guide" href={zonePath(zone)} aria-label={`了解方向：${name}`}>
      了解方向 <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  );
}
