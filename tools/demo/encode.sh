#!/bin/sh
# Turns recorded frames into docs/demo.mp4, docs/demo.gif and docs/poster.png. Needs ffmpeg.
set -e
F="$1"; cd "$(dirname "$0")/../.."
ffmpeg -y -loglevel error -framerate 25 -i "$F/f%05d.png" -c:v libx264 -pix_fmt yuv420p -crf 18 -preset slow -movflags +faststart docs/demo.mp4
ffmpeg -y -loglevel error -framerate 25 -i "$F/f%05d.png" -vf "fps=15,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a" -loop 0 docs/demo.gif
cp "$F/f00290.png" docs/poster.png
ls -la docs/demo.mp4 docs/demo.gif docs/poster.png
