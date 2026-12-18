#!/bin/sh
# Syntax-check every module: tools/syn.sh <repo>
T="$(cd "$(dirname "$0")" && pwd)"
cd "$1/js" && /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc "$T/syn.js" -- $(find . -name "*.js" | sed "s|^./||" | sort)
