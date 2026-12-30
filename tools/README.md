# tools/

How the images in the README and link previews are made. Nothing here is
deployed. Run the commands from the repository root.

## Social card

`public/assets/social/og.png` (the 1200×630 Open Graph image) and
`.github/assets/social-preview.png` (the 1280×640 GitHub social preview) are
rendered with the other mlz cards from one template in
[mlz-no](https://github.com/martinzachariassen/mlz-no) (`tools/og/`, `bun run
og`) and copied here. Change the card there; bump the `?v=` on `og:image` in
`public/index.html` so link previews fetch the new one. The GitHub preview is
uploaded by hand under Settings → Social preview.

## README banner

The banner at the top of the root README is a screenshot of the page with the
`?v4` documentation address in each theme, kept in `.github/assets/` so it is
not deployed. Retake it after a visible change to the page:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory public &
for theme in light:1 dark:0; do
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless \
    --hide-scrollbars --window-size=1280,720 --force-device-scale-factor=2 \
    --force-prefers-reduced-motion \
    --blink-settings=preferredColorScheme=${theme#*:} \
    --virtual-time-budget=4000 \
    --screenshot=.github/assets/banner-${theme%:*}.png "http://127.0.0.1:8766/?v4"
done
kill %1
```

`--force-prefers-reduced-motion` skips the scramble animation and the rise
entrance.

## README demo

The animation under [Usage](../README.md#usage) is recorded from the page with the `?v4`
documentation address, one GIF per theme, by
[`tools/demo/record.js`](demo/record.js). It drives headless Chrome over
the DevTools protocol, presses the shortcuts and encodes the frames with
`ffmpeg`, so it needs Chrome and `ffmpeg` (`brew install ffmpeg`). Retake it
after a visible change to the page:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory public &
for theme in light dark; do
  bun tools/demo/record.js "http://127.0.0.1:8766/?v4" ".github/assets/demo-$theme.gif" "$theme"
done
kill %1
```
