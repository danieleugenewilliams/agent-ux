#!/bin/bash
# Syntax-check every inline JavaScript <script> block in the given HTML files
# (default: every *.html in the repo root), and every local file a <script src=>
# loads (#342: robot-battle/*.js), resolved against the HTML file's folder with
# any ?v=N dropped. Exits non-zero if any block or file fails, or if a local
# src= file is missing. http(s):// and // sources (CDNs) are skipped.
# A classic block or file must also compile as a classic script (#342: no
# import/export, no top-level return), as node --check alone would take it as
# an ES module. Catches syntax errors only, not runtime errors or broken CDN
# imports.
set -u
if [ $# -eq 0 ]; then
  cd "$(dirname "$0")/.." && set -- *.html
fi

fail=0
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

for f in "$@"; do
  # Write each inline block to its own file; module scripts get .mjs so
  # import/export parse. Import maps and JSON blocks are skipped. A local src=
  # file is copied in the same way (its label says which file it is); a missing
  # one is reported and counts as a failure.
  n=$(node -e '
    const fs = require("fs"), path = require("path");
    const file = process.argv[1], html = fs.readFileSync(file, "utf8");
    const re = /<script([^>]*)>([\s\S]*?)<\/script>/g;
    let m, i = 0, src = 0, bad = 0;
    while ((m = re.exec(html))) {
      if (/importmap|application\/json/.test(m[1])) continue;
      const ext = /type=["\x27]?module/.test(m[1]) ? "mjs" : "js";
      const s = /\bsrc=["\x27]?([^"\x27\s>]+)/.exec(m[1]);
      if (s) {
        if (/^(https?:)?\/\//i.test(s[1]) || /^data:/i.test(s[1])) continue;
        const rel = s[1].replace(/[?#].*$/, ""), p = path.resolve(path.dirname(file), decodeURIComponent(rel));
        if (!fs.existsSync(p) || !fs.statSync(p).isFile()) { console.error(`${file}: <script src="${s[1]}">: no such file (${path.relative(process.cwd(), p) || p})`); bad++; continue; }
        fs.writeFileSync(`${process.argv[2]}/${i}.${ext}`, fs.readFileSync(p));
        fs.writeFileSync(`${process.argv[2]}/${i++}.label`, `src ${rel}`); src++;
        continue;
      }
      fs.writeFileSync(`${process.argv[2]}/${i}.${ext}`, m[2]);
      fs.writeFileSync(`${process.argv[2]}/${i}.label`, `script block ${i}`); i++;
    }
    console.log(`${i} ${src} ${bad}`);' "$f" "$tmp") || { fail=1; continue; }
  read -r total srcs missing <<< "$n"

  status=ok
  [ "$missing" -gt 0 ] && { status=FAIL; fail=1; }
  for js in "$tmp"/*.js "$tmp"/*.mjs; do
    [ -e "$js" ] || continue
    label=$(cat "${js%.*}.label")
    if ! out=$(node --check "$js" 2>&1); then
      status=FAIL
      fail=1
      echo "$out" | sed "s|^.*/[0-9]*\.m\{0,1\}js:|$f ($label):|"
    elif [ "${js##*.}" = js ] && ! out=$(node -e '
        // node --check takes a .js file holding import/export as ES module code; a classic <script> is not one. So a
        // classic block or src= file must also compile as a classic script: no import/export, no top-level return
        const f = process.argv[1];
        try { new (require("vm").Script)(require("fs").readFileSync(f, "utf8"), { filename: f }); }
        catch (e) { console.error(`${f}:${(/:(\d+)\n/.exec(e.stack || "") || [])[1] || "?"}: ${e.name}: ${e.message} (as a classic script)`); process.exit(1); }' "$js" 2>&1); then
      status=FAIL
      fail=1
      echo "$out" | sed "s|^.*/[0-9]*\.js:|$f ($label):|"
    fi
    rm -f "$js" "${js%.*}.label"
  done
  inline=$((total - srcs))
  if [ "$srcs" -gt 0 ] || [ "$missing" -gt 0 ]; then
    echo "$status  $f ($inline script block(s), $srcs src file(s)$([ "$missing" -gt 0 ] && echo ", $missing missing"))"
  else
    echo "$status  $f ($inline script block(s))"
  fi
done

exit $fail
