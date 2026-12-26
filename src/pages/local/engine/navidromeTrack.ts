import type { FrozenNavidromeTrack } from '@/services/navidromeGameSource'
import { NavidromeService } from '@/services'

/** What the round UI and player need to know about the track being played. */
export interface RoundTrack {
  id: string
  name: string
  artists: string[]
  albumName: string
  albumImageUrl?: string
  audioUrl: string
  durationMs: number
  playbackRange: FrozenNavidromeTrack['playbackRange']
  previewImageUrl?: string
}

/**
 * Resolves a frozen Navidrome track into what the round plays and displays. The stream and cover
 * URLs are built for the current Navidrome session, so the track is resolved anew on every load
 * instead of being persisted — the saved game keeps the frozen track.
 */
export function toRoundTrack(t: FrozenNavidromeTrack): RoundTrack {
  return {
    id: t.id,
    name: t.title,
    artists: t.artist
      ? [t.artist]
      : [],
    albumName: t.albumName ?? '',
    albumImageUrl: t.coverArt
      ? NavidromeService.getCoverArtUrl(t.coverArt)
      : undefined,
    audioUrl: NavidromeService.getStreamUrl(t.id),
    durationMs: t.durationMs ?? 0,
    playbackRange: t.playbackRange,
    previewImageUrl: t.previewImageUrl,
  }
}
