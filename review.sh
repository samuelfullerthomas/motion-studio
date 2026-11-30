#!/bin/sh
# Critique artifacts from the final render (article step 11).
set -e
IN=${1:-out/final.mp4}
ffmpeg -y -loglevel error -i "$IN" -vf "fps=2,scale=270:-1,tile=6x5" -frames:v 1 out/contact_video.png
ffmpeg -y -loglevel error -i "$IN" -vf "fps=1,scale=360:-1,tile=5x3" -frames:v 1 out/phone.png
ffmpeg -y -loglevel error -stream_loop 1 -i "$IN" -c copy out/loop_check.mp4
ffmpeg -y -loglevel error -ss 1 -i "$IN" -frames:v 1 out/poster.png
echo "wrote out/contact_video.png out/phone.png out/loop_check.mp4 out/poster.png"
