# Replay viewer development

## Keep UI changes easy to merge

- Work on `custom-ui`. The original repository is the `upstream` remote.
- Edit `internal/viewer/template.html`. Go embeds its HTML, CSS and JavaScript and replaces `/*INJECT_DATA*/` with compressed replay data. Preserve that marker, the data format and offline operation. Leave generated replays untouched.
- Prefer one clearly marked block of scoped CSS overrides after the existing styles. Avoid reformatting the template or moving large sections. Check inline styles and JavaScript visibility changes before overriding them.
- The flex column contains `#hdr`, `#main` and `#controls`. Adjust the flex layout of `#canvas-wrap` and `#health-panel` inside `#main`. Keep the kill feed, level switch, drawing tools and tooltip anchored inside the wrapper.

## Preserve map accuracy and playback

- Let `ResizeObserver` and `resizeCanvas()` size the square canvas to the wrapper’s smaller dimension. CSS stretching or transforms can break pointer alignment.
- Keep `w2c()` aligned with radar drawing in every view. It scales `(x - pos_x, pos_y - y)` by `canvas.width / (1024 * scale)`, zooms around the center, then applies pan. Preserve `worldRToPx()`, drawing conversions `n2c()` and `c2n()`, hit testing and the `z < lower_z_max` floor check.
- Preserve IDs, selector classes, inline handlers and body mode classes. JavaScript rebuilds player rows, round buttons and event marks. Keep `#timeline` (0–1000) aligned with `#event-marks`. Leave tick interpolation, animation timing and keyboard bindings intact.

## Verify UI changes

- Run `go test -v ./...`. Viewer tests decode generated pages and exercise playback via `internal/viewer/testdata/driver.js`. Browser tests can skip without Chrome or Chromium. Set `DEMOVIEW_CHROME` to the executable to require them.
- Generate a separate replay from the Nuke demo in `~/Projects/cs-demo-viewer-test/`. Compare with `baseline.html` at matching rounds and ticks on both floors. Check player and grenade alignment after resize, zoom and pan. Exercise drawing, play/pause, speed, scrubbing, round navigation, shortcuts and Stack views.
