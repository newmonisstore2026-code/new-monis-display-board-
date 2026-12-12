#!/bin/bash
set -eu
work=$(mktemp -d)
cp v11/* "$work/"
echo 'const TEST=null' > "$work/config.js"
ffmpeg -loglevel error -f lavfi -i color=blue:s=90x160 -frames:v 1 -threads 1 "$work/ad.jpg"
ffmpeg -loglevel error -f lavfi -i color=red:s=90x160:d=1 -c:v libx264 -pix_fmt yuv420p "$work/ad.mp4"
python -m http.server 4174 --directory "$work" --bind 127.0.0.1 &
server=$!
trap 'kill "$server"' EXIT
sleep 1
kill -0 "$server"
python smoke.py "$work"
