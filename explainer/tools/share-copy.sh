#!/bin/sh
# Re-encode out/final.mp4 under 30 MB (the limit for files sent to phone and web viewers) as out/share.mp4.
set -e
cd "$(dirname "$0")/.."
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/final.mp4)
# 28 MB target, minus 192 kb/s of audio
vk=$(awk -v d="$dur" 'BEGIN { printf "%d", 28*8*1024/d - 192 }')
ffmpeg -loglevel error -y -i out/final.mp4 -c:v libx264 -preset slow -b:v ${vk}k -pass 1 -an -f mp4 /dev/null
ffmpeg -loglevel error -y -i out/final.mp4 -c:v libx264 -preset slow -b:v ${vk}k -pass 2 -c:a copy -movflags +faststart out/share.mp4
rm -f ffmpeg2pass-0.log ffmpeg2pass-0.log.mbtree
ls -la out/share.mp4
