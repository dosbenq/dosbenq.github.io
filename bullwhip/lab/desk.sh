#!/bin/sh
# What the players typed: "desk brief", "desk KEY", "desk KEY ORDER note". Run from the bullwhip folder.
[ "$1" = brief ] && exec cat lab/brief.txt
exec curl -s -m 115 --noproxy 127.0.0.1 -G http://127.0.0.1:8123/ --data-urlencode "key=$1" --data-urlencode "order=$2" --data-urlencode "note=$3"
