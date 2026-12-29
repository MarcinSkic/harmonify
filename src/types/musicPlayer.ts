export interface MusicPlayData {
  uri: string
  trackStart_ms: number
}

export interface MusicPlayer {
  _turnOn: () => Promise<void>
  _preload: (track: MusicPlayData) => Promise<void>
  _play: (track: MusicPlayData) => Promise<void>
  _seek: (time_ms: number) => Promise<void>
  _resume: () => Promise<void>
  _pause: () => Promise<void>
  /**
   * @param volume in range 0 to 1
   * @returns
   */
  _setVolume: (volume: number) => Promise<void>
}
