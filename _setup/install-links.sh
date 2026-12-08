#!/bin/sh
# 성과 측정 워크플로우 스킬을 knowledge-base 원본에 링크한다(집·회사 Mac 공통)
# 사용: sh ~/myspace/knowledge-base/_setup/install-links.sh
# - ~/.claude/skills/<스킬>과 ~/.claude/impact-workflow를 _setup/ 아래 원본을 가리키는 링크로 만든다
# - 링크가 아닌 기존 폴더는 지우지 않고 ~/.claude/link-backup-<시각>/으로 옮긴다
# - 여러 번 실행해도 된다. 이미 맞는 링크는 건드리지 않는다
# 이후에는 knowledge-base를 git pull 하면 두 Mac의 스킬이 같아진다
set -eu
KB="${KB:-$HOME/myspace/knowledge-base}"
SRC="$KB/_setup"
[ -d "$SRC/skills" ] || { echo "원본 없음: $SRC/skills"; exit 1; }
BACKUP="$HOME/.claude/link-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$HOME/.claude/skills"

link() {
  target=$1; dest=$2
  if [ -L "$dest" ] && [ "$(readlink "$dest")" = "$target" ]; then echo "유지: $dest"; return; fi
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    mkdir -p "$BACKUP"; mv "$dest" "$BACKUP/"; echo "백업: $dest → $BACKUP/"
  fi
  ln -s "$target" "$dest"; echo "링크: $dest → $target"
}

for d in "$SRC"/skills/*/; do
  name=$(basename "$d")
  link "$SRC/skills/$name" "$HOME/.claude/skills/$name"
done
link "$SRC/impact-workflow" "$HOME/.claude/impact-workflow"
mkdir -p "$HOME/.claude/rules"
for f in "$SRC"/rules/*.md; do
  [ -e "$f" ] || continue
  link "$f" "$HOME/.claude/rules/$(basename "$f")"
done
