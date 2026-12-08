# 다기기 세팅 가이드

집/회사 Mac에서 같은 저장소를 쓰기 위한 설명서 + 체크리스트.
저장소: `git@github.com:startdata/knowledge-base.git` (개인 private)

---

## 현재 상태 (집 Mac)
- [x] GitHub private repo 생성
- [x] 집 Mac SSH 키 등록
- [x] clone: `~/myspace/knowledge-base`
- [x] 골격: `CLAUDE.md`, `.gitignore`, 폴더(`정리/` `세션/` `개념/` `private/`)
- [x] 자동화: `/마무리` 커맨드 + commit 환기 훅 (설정은 `_setup/`에 백업됨)

---

## 회사 Mac 세팅

> 회사 Mac은 이미 이 레포에 pull/push가 되는 상태이므로 **SSH 키 등록·권한 설정은 건너뛴다.**

### 1. clone
회사 Mac에서 쓰던 인증 방식(SSH 또는 HTTPS) 그대로 쓰면 된다 — SSH 키를 새로 만들 필요 없다.
```
# HTTPS (회사 Mac이 HTTPS credential을 쓰는 경우)
git clone https://github.com/startdata/knowledge-base.git ~/myspace/knowledge-base
# 또는 SSH
git clone git@github.com:startdata/knowledge-base.git ~/myspace/knowledge-base
```
> 전제: 회사 Mac이 git 인증하는 계정이 이 repo의 **collaborator로 추가 + 초대 수락**된 상태여야 한다. clone이 되면 접근 OK. (SSH 호스트키 경고가 뜨면 `ssh-keygen -R github.com` 후 재시도)

### 2. Obsidian
- 설치 → "Open folder as vault" → `~/myspace/knowledge-base`
- 커뮤니티 플러그인(나중에): Spaced Repetition(복습), Obsidian Git(자동 동기화)

### 3. 자동화 트리거 설정 (★ 중요)
정리 자동화(커맨드·훅)는 `~/.claude/`에 있어 **git으로 따라오지 않는다.** repo의 `_setup/`에 백업해뒀으니 회사 Mac에서 복사한다:

```
# /마무리 커맨드
mkdir -p ~/.claude/commands
cp ~/myspace/knowledge-base/_setup/마무리.md ~/.claude/commands/마무리.md

# commit 환기 훅 스크립트
mkdir -p ~/.claude/hooks
cp ~/myspace/knowledge-base/_setup/notify-organize.sh ~/.claude/hooks/notify-organize.sh
```
> `/학습` 스킬은 이 repo의 `.claude/skills/`에 포함돼 있어 **clone하면 자동 적용**된다(이 프로젝트 전용). 별도 복사 불필요.
그다음 `~/.claude/settings.json`에 훅을 등록한다 — `_setup/settings-hook.json`의 `"hooks"` 블록을 settings.json에 **병합**한다(이미 settings.json이 있으면 `hooks` 키만 추가). 경로는 `~/`를 쓰므로 사용자명 무관.

설정 후 Claude Code에서 `/hooks`를 한 번 열어 훅을 로드한다.

### 4. 성과 측정 워크플로우 스킬 (링크, 한 번만)
impact 스킬 9개, 공통 규칙(`impact-workflow/`), 갈림길 지침(`rules/성과-갈림길.md`)은 `_setup/`에 있는 것이 원본이다. 각 Mac의 `~/.claude`는 이 원본을 링크로 가리킨다. 그래서 `git pull`만 하면 두 Mac의 스킬이 같아진다.
```
sh ~/myspace/knowledge-base/_setup/install-links.sh
```
- 링크가 아닌 기존 폴더는 지우지 않고 `~/.claude/link-backup-<시각>/`으로 옮긴다. 여러 번 실행해도 된다
- 스킬 안에는 knowledge-base 경로가 없다. 기본 저장 루트는 작업 중인 코드 저장소의 `docs/성과`다(2026-12-07부터)
- 예전 프로젝트 4개가 있는 `~/myspace/knowledge-base/성과`는 전역 CLAUDE.md에 적은 개인 저장 루트로 찾는다. 링크 스크립트와 이 개인 저장 루트가 이 위치를 전제로 하므로 저장소는 `~/myspace/knowledge-base`에 둔다
- 스킬을 고치면 knowledge-base의 변경으로 잡힌다. 커밋·push하면 다른 Mac도 pull 뒤에 같아진다
- `_setup/skills/`에 스킬 폴더를 새로 넣었으면 이 스크립트를 다시 실행한다
- planning 스킬은 개발 스킬이라 링크 대상이 아니다. 성과 연동 절은 등록부 위치를 `~/.claude/impact-workflow/README.md`에서 읽는다. 그래서 2026-12-06 이후 판 planning을 한 번 옮겨 두면, 등록부를 옮겨도 다시 고칠 필요가 없다

---

## 작업 루틴 (양쪽 공통)
- **시작**: `git pull`
- **작업**: Claude로 대화·정리. 세션 노트에 과정·수치·검증 기록
- **끝**: `/마무리` (또는 commit 시 환기) → 선별·정리 → `git add . && git commit && git push`

> `private/`는 `.gitignore`라 동기화 안 됨 — 각 Mac 로컬에만 존재.
