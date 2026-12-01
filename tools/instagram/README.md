# Sundew Instagram kit

`render.py` renders Instagram posts, carousels, reel covers/end cards, the profile photo and highlight covers
from `spec.json`, in the website's brand (Instrument Serif + Instrument Sans; bone, espresso, bronze, sand, cherry).

Kinds: `photo` (full-bleed photo + headline), `type` (type poster; bg bone/ink/sand/cherry), `menu`, `note`,
`reel` (1080x1920 photo cover), `end` (1080x1920 type end card), `avatar`, `highlight`.
Posts are 1080x1350. Needs Playwright + Chrome and the Instrument fonts in ~/.fonts (google/fonts repo, ofl/instrumentserif, ofl/instrumentsans).
Photos come from `img/v2/`. Output goes to /mnt/user-data/outputs/instagram-new.

Grid rule: alternate photo and type posts; with 3 columns that keeps a checkerboard.
