import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ArtworkFrame, ArtworkImage, CharacterPortrait } from './GameArtwork';
import { actionScene, activityScene, bandScene, scenes, tileScene, transportScene, venueScene } from './registry';

describe('shared scene library', () => {
  it('ships a budgeted local WebP pair per registered scene', () => {
    for (const [id, art] of Object.entries(scenes)) {
      expect(art.id).toBe(id);
      expect(art.alt).toBeTruthy();
      for (const item of art.srcSet.split(', ')) {
        const [url, width] = item.split(' ');
        const bytes = readFileSync('public' + url);
        expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
        expect(bytes.length).toBeLessThan(width === '168w' ? 12000 : 60000);
      }
    }
  });

  it('uses empty band environments by genre and keeps unknown genres neutral', () => {
    expect(bandScene('Hip-Hop')).toBe('studio');
    expect(bandScene('Jazz')).toBe('club');
    expect(bandScene('Rock')).toBe('rehearsal');
    expect(bandScene('unlisted')).toBe('backstage');
  });

  it('maps known contexts without trusting arbitrary keys', () => {
    expect(venueScene('Theater')).toBe('theatre');
    expect(venueScene('stadium')).toBe('stadium');
    expect(venueScene('arena')).toBe('arena');
    expect(venueScene(null)).toBe('soundcheck');
    expect(activityScene('festival_attendance')).toBe('festival');
    expect(transportScene('train')).toBe('train');
    expect(actionScene('/music/recording')).toBe(tileScene('recording-studio'));
    expect(activityScene('constructor')).toBeUndefined();
    expect(tileScene('../../bad')).toBeUndefined();
  });

  it('keeps uploaded art first, then a responsive scene, then the caller fallback', () => {
    const { container, rerender } = render(<ArtworkFrame format="tile" src="/mine.jpg" scene="studio" sizes="90px" fallback="/safe.jpg" />);
    const image = () => container.querySelector('img')!;
    expect(image()).not.toHaveAttribute('srcset');
    expect(image()).toHaveAttribute('src', '/mine.jpg');
    fireEvent.error(image());
    expect(image()).toHaveAttribute('srcset', scenes.studio.srcSet);
    expect(image()).toHaveAttribute('sizes', '90px');
    expect(image()).toHaveAttribute('loading', 'lazy');
    expect(image()).toHaveAttribute('aria-hidden', 'true');
    fireEvent.error(image());
    expect(image()).toHaveAttribute('src', '/safe.jpg');
    fireEvent.error(image());
    expect(image()).toBeNull();
    rerender(<ArtworkImage src="javascript:invalid" />);
    expect(image()).toBeNull();
  });

  it('does not carry failed or stale portraits into another character or appearance', () => {
    const { rerender } = render(<CharacterPortrait id="a" name="Ada" src="/a.png" />);
    fireEvent.error(screen.getByRole('img', { name: 'Ada' }));
    expect(screen.getByText('A')).toBeVisible();
    rerender(<CharacterPortrait id="b" name="Bob" src="/b.png" />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/b.png');
    rerender(<CharacterPortrait id="b" name="Bob" src="/b-new.png" />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/b-new.png');
    rerender(<CharacterPortrait id="a" name="Ada" src="/a.png" />);
    expect(screen.getByRole('img')).toHaveAttribute('src', '/a.png');
  });
});
