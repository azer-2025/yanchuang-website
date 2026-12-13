// Source and edit information are in public/media/ocean/ASSETS.md.
export const oceanMedia = {
  surfacePoster: '/media/ocean/douyin-ocean-plate-surface-clarity.webp',
  underwaterPoster: '/media/ocean/douyin-ocean-plate-underwater-clarity.webp',
  referenceFilm: '/media/ocean/douyin-reference-clarity.mp4',
  referencePoster: '/media/ocean/douyin-reference-surface-clarity.webp',
  width: 2560,
  height: 1440,
  diveRange: [4.1, 10.8],
};

export const oceanProgress = (scroll: number, start: number, distance: number) =>
  Math.max(0, Math.min(1, (scroll - start) / Math.max(1, distance)));

export function oceanPhase(progress: number) {
  return progress < .2 ? 'surface' : progress < .8 ? 'dive' : 'underwater';
}

export function oceanFilmTime(progress: number) {
  const [start, end] = oceanMedia.diveRange;
  const depth = Math.max(0, Math.min(1, (progress - .2) / .6));
  return start + depth * (end - start);
}

export function oceanClips(portrait: boolean) {
  const prefix = portrait ? '/media/ocean/web/portrait-' : '/media/ocean/web/wide-';
  return {
    surface: prefix + 'surface.mp4',
    dive: prefix + 'dive.mp4',
    underwater: prefix + 'underwater.mp4',
  };
}

// Text and waterline use the master timeline. The scrub clip starts at 4.10s.
export const oceanSeekTime = (progress: number) => oceanFilmTime(progress) - oceanMedia.diveRange[0];
