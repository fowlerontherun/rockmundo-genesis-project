import { scenes, tileScene, type SceneId } from './registry';
import { uiV2Class } from '@/config/uiV2';
import { useState, type ReactNode, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import './game-art.css';

const PALETTES = [
  ['#24163f', '#c6a0ff', '#edb76c'],
  ['#112e36', '#73d3cb', '#edc287'],
  ['#362037', '#f3a0c0', '#a9b7ff'],
  ['#302719', '#e6c37c', '#a9d8c6'],
] as const;

export function artworkPalette(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  const [background, accent, highlight] = PALETTES[hash % PALETTES.length];
  return { '--art-bg': background, '--art-accent': accent, '--art-highlight': highlight } as CSSProperties;
}

type ImageProps = {
  src?: string | null;
  fallback?: string;
  scene?: SceneId;
  className?: string;
  sizes?: string;
  alt?: string;
  position?: string;
  placeholder?: ReactNode;
};

function usable(url?: string | null): url is string {
  return !!url && /^(?:\/(?!\/)|https?:\/\/|blob:|data:image\/)/i.test(url);
}

/** Reset errors and pending pixels on identity changes, including A → B → A. */
export function ArtworkImage(props: ImageProps) {
  return <ImageSource key={JSON.stringify([props.src, props.scene, props.fallback])} {...props} />;
}

function ImageSource({ src, scene, fallback, className, alt = '', position, sizes, placeholder }: ImageProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const art = scene && Object.prototype.hasOwnProperty.call(scenes, scene) ? scenes[scene] : undefined;
  const active = [src, art?.src, fallback].find((url): url is string => usable(url) && !failed.includes(url));
  if (!active) return <>{placeholder}</>;
  const registered = art?.src === active ? art : undefined;
  return <img key={active} src={active} alt={alt} aria-hidden={alt ? undefined : true}
    data-scene={registered?.id} srcSet={registered?.srcSet} sizes={registered ? sizes ?? registered.sizes : undefined}
    width={registered ? 504 : undefined} height={registered ? 336 : undefined}
    style={{ objectPosition: position ?? registered?.position }}
    loading="lazy" decoding="async" className={className}
    onError={() => setFailed(previous => [...previous, active])} />;
}

const frames = {
  hero: 'aspect-[4/1]', tile: 'aspect-[3/2]', thumbnail: 'aspect-square',
  portrait: 'aspect-[4/5]', full: 'aspect-[2/3]', background: 'absolute inset-0',
};

/** Decorative by default. The caller owns the interactive element and text. */
export function ArtworkFrame({ format, className, overlay, fit = 'cover', ...image }: ImageProps & {
  format: keyof typeof frames; overlay?: boolean; fit?: 'contain' | 'cover';
}) {
  return <span className={cn('rm-art-frame', frames[format], className)} data-overlay={overlay}>
    <ArtworkImage {...image} className={cn('h-full w-full', fit === 'cover' ? 'object-cover' : 'object-contain')} />
  </span>;
}

/** Player and member images may only fall back to their own initials. */
export function CharacterPortrait({ id, name, src, format = 'thumbnail', className }: {
  id?: string; name?: string | null; src?: string | null; format?: 'thumbnail' | 'portrait' | 'full'; className?: string;
}) {
  return <ArtworkFrame key={id} src={src} alt={name || ''} format={format} className={className}
    position={format === 'full' ? 'center' : '50% 28%'} fit={format === 'full' ? 'contain' : 'cover'}
    placeholder={<span aria-hidden="true">{name?.[0]?.toUpperCase() ?? '?'}</span>} />;
}

/** These are illustrated covers, not external videos or invented learning content. */
export function LearningArtwork({ kind, id, title, subject }: {
  kind: 'book' | 'video' | 'mentor'; id: string; title: string; subject?: string | null;
}) {
  return <div className={cn('learning-art', `learning-art--${kind}`)} style={artworkPalette(subject || id)} aria-hidden="true">
    <div className="learning-art__lines" />
    {kind === 'book' ? <div className="learning-art__book">
      <span className="learning-art__imprint">ROCKMUNDO / FIELD NOTES</span>
      <span className="learning-art__title">{title}</span>
      <svg viewBox="0 0 140 32" className="learning-art__wave" focusable="false"><path d="M0 16h16l6-9 8 20 9-25 9 29 8-18 7 3h14l6-9 8 20 8-25 8 29 8-18 7 3h18" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      <span className="learning-art__subject">{subject || 'Music & craft'}</span>
    </div> : kind === 'video' ? <>
      <div className="learning-art__video-copy"><span className="learning-art__imprint">ROCKMUNDO LESSONS</span><span className="learning-art__title">{subject || title}</span></div>
      <span className="learning-art__play"><svg viewBox="0 0 32 32" focusable="false"><path d="M12 7 26 16 12 25Z" fill="currentColor" /></svg></span>
    </> : <>
      <svg viewBox="0 0 120 120" className="learning-art__portrait" focusable="false">
        <circle cx="60" cy="60" r="57" fill="var(--art-accent)" opacity=".14" />
        <path d="M17 120v-12c0-24 19-37 43-37s43 13 43 37v12" fill="var(--art-accent)" />
        <path d="m42 80 18 22 18-22-8-11H50Z" fill="var(--art-highlight)" />
        <ellipse cx="60" cy="46" rx="23" ry="29" fill="var(--art-highlight)" />
        <path d="M36 48c-6-37 38-48 49-15l-1 13-9-21c-6 15-25 15-39 23Z" fill="var(--art-bg)" />
        <path d="M45 48h11m8 0h11m-19 0h8" stroke="var(--art-bg)" strokeWidth="3" />
      </svg>
      <div className="learning-art__mentor-copy"><span className="learning-art__imprint">MENTOR</span><span className="learning-art__title">{subject || 'Music & craft'}</span></div>
    </>}
  </div>;
}

export function FestivalPoster({ id, title, location, date, status }: { id: string; title: string; location: string; date: string; status?: string | null }) {
  return <div className="festival-poster" style={artworkPalette(id)}>
    <ArtworkImage scene={uiV2Class ? 'festival' : undefined} fallback="/hub-tiles/festivals.png" className="festival-poster__image" />
    <div className="festival-poster__shade" />
    <div className="festival-poster__content">
      <div className="festival-poster__eyebrow"><span>ROCKMUNDO / FESTIVALS</span>{status && <span>{status.replaceAll('_', ' ')}</span>}</div>
      <h3 className="festival-poster__title">{title}</h3>
      <div className="festival-poster__details"><span>{location}</span><span>{date}</span></div>
    </div>
  </div>;
}

const NEWS_ART: Record<string, string> = {
  Charts: 'music-charts', Release: 'release-manager', Festival: 'festivals',
  Gig: 'gig-booking', Award: 'awards', Milestone: 'band',
};
export function NewsArtwork({ category }: { category: string }) {
  const key = Object.prototype.hasOwnProperty.call(NEWS_ART, category) ? NEWS_ART[category] : 'band';
  return <div className="news-art"  style={artworkPalette(category)} aria-hidden="true">
    <ArtworkImage scene={uiV2Class ? tileScene(key) : undefined} sizes="80px" fallback={`/hub-tiles/${key}.png`} className="h-full w-full object-cover" />
  </div>;
}
