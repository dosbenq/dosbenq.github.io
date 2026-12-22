#!/bin/sh
# Cuts the "doubt" scene (0:36 to 0:47) out of a rendered film, so the story goes from the HARMAN
# drive straight to "I wanted to help decide what gets built". Picture and sound cross-fade for 0.3 s.
# timeline.json and film.html still hold the full-length film.
#
#   sh film-src/trim.sh full.mp4        writes assets/film.mp4 and assets/film.webm
#
# The full-length film is in git history: git show 4f2c382:assets/film.mp4 > full.mp4
set -eu
in=$1
out=$(cd "$(dirname "$0")/.." && pwd)/assets
A=36.0    # last moment before the picture slides to the desk
B=47.6    # first moment after it has slid to the map
F=0.3     # cross-fade
cut="[0:v]trim=0:$A,setpts=PTS-STARTPTS,fps=30[v1];[0:v]trim=$B,setpts=PTS-STARTPTS,fps=30[v2];\
[v1][v2]xfade=transition=fade:duration=$F:offset=$(echo "$A - $F" | bc)[v];\
[0:a]atrim=0:$A,asetpts=PTS-STARTPTS[a1];[0:a]atrim=$B,asetpts=PTS-STARTPTS[a2];[a1][a2]acrossfade=d=$F[a]"
ffmpeg -v error -y -i "$in" -filter_complex "$cut" -map "[v]" -map "[a]" \
  -c:v libx264 -preset slow -crf 21 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$out/film.mp4"
ffmpeg -v error -y -i "$in" -filter_complex "$cut" -map "[v]" -map "[a]" \
  -c:v libvpx-vp9 -crf 38 -b:v 0 -row-mt 1 -cpu-used 4 -c:a libopus -b:a 96k "$out/film.webm"
