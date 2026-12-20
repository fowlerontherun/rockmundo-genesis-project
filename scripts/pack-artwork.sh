#!/usr/bin/env bash
# Input: one approved 1536x1024, edge-to-edge, three by three master.
set -eu
test "$#" -eq 10
sheet=$1
shift
test "$(identify -format '%wx%h' "$sheet")" = 1536x1024
index=0
for id in "$@"; do
  [[ $id =~ ^[a-z0-9-]+$ ]]
  for width in 168 504; do
    convert "$sheet" -crop "504x336+$((4+512*(index%3)))+$((3+341*(index/3)))" +repage \
      -resize "${width}x" -strip -quality 82 "public/art/v2/$id-$width.webp"
  done
  index=$((index + 1))
done
