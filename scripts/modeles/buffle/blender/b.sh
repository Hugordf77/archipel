#!/bin/sh
# b.sh <script.py> [arguments…] : lance un script du buffle dans Blender, sans fenêtre.
cd "$(dirname "$0")" || exit 1
export PYTHONDONTWRITEBYTECODE=1
s=$1; shift
r=0; /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python "$s" -- "$@" 2>&1 | grep -vE "^(Fra:|Saved|Time|Blender|Read|$)|Rendering|Sample|Synchron|Updating|Denois|Finished|Loading|Initializ|quit|Deprecation|use_nodes|Saved"
exit 0
