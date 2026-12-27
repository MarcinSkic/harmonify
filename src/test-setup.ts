// Missing from jsdom, and reka-ui's Slider measures its thumbs with it.
globalThis.ResizeObserver ??= class implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
