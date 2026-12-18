#!/bin/sh
# Copy the repo's js/ into unit/js with the Supabase CDN import replaced by a stub, so pure modules load in jsc.
R="$1"; U="$(dirname "$0")"
rm -rf "$U/js" && cp -R "$R/js" "$U/js"
sed -i '' -E 's#^import \{ createClient \} from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@[0-9.]+/\+esm";#import { createClient } from "../../stub-supabase.js";#' "$U/js/lib/data.js"
grep -q stub-supabase "$U/js/lib/data.js" || { echo "stub replace failed"; exit 1; }
