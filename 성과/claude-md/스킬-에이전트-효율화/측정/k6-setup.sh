#!/bin/bash
set -e
S=/private/tmp/claude-501/s/672612761309/scratchpad/k6
mk() {
  name=$1; repo=$2; c=$3; d=$S/$name
  rm -rf "$d"; mkdir -p "$d"
  (cd "$repo" && git archive "$c") | tar -x -C "$d"
  find "$d" -maxdepth 1 -name '.env*' -delete
  ln -s "$repo/node_modules" "$d/node_modules"
  files=(); while IFS= read -r f; do files+=("$f"); done < <(cd "$repo" && git show --name-only --format= "$c" | grep "\.ts$")
  (cd "$d" && git init -q && git add "${files[@]}" && echo "$name tracked: $(git ls-files | wc -l)")
  (cd "$repo" && git diff -U0 "$c^" "$c" -- "${files[@]}") > "$S/$name.diff"
}
mk outbox /Users/seednpc31/workspace/leaf-smarthvac-unmanned-app-be b5101feb
mk sg2691 /Users/seednpc31/workspace/leaf-smarthvac-web-be 6f8cb48f
