#!/usr/bin/env bash
# Restore /workspaces/aws/.git to the single orphan root commit prepared in /tmp.
set -euo pipefail

cd /workspaces/aws

TMPGIT="${1:-}"
if [[ -z "$TMPGIT" && -f /tmp/agentcanva-new-gitdir.txt ]]; then
  TMPGIT="$(cat /tmp/agentcanva-new-gitdir.txt)"
fi
if [[ -z "$TMPGIT" || ! -d "$TMPGIT/objects" || ! -f "$TMPGIT/HEAD" ]]; then
  echo "Missing prepared orphan git dir. Expected /tmp/agentcanva-new-gitdir.txt" >&2
  exit 1
fi

REMOTE_URL="https://github.com/GP-z007/AgentCanva.git"
if [[ -f /tmp/agentcanva-old-git-config.txt ]]; then
  extracted="$(sed -n 's/^\s*url = //p' /tmp/agentcanva-old-git-config.txt | head -1 || true)"
  if [[ -n "$extracted" ]]; then
    REMOTE_URL="$extracted"
  fi
fi

echo "Using orphan git dir: $TMPGIT"
echo "Remote: $REMOTE_URL"

# Move aside whatever broken .git shell remains (RO bind mounts may linger).
if [[ -e .git ]]; then
  stamp="$(date +%s)"
  mv .git "/tmp/agentcanva-broken-git-${stamp}" 2>/dev/null || {
    # Fallback: clear writable contents in place
    find .git -mindepth 1 -maxdepth 1 ! -name config ! -name hooks -exec rm -rf {} + 2>/dev/null || true
  }
fi

if [[ -d .git ]]; then
  # Directory shell remained (likely RO mounts). Populate it.
  rm -rf .git/objects .git/refs .git/logs .git/info .git/index .git/HEAD \
    .git/COMMIT_EDITMSG .git/description .git/packed-refs .git/cursor \
    .git/agentcanva-git.* 2>/dev/null || true
  cp -a "$TMPGIT/objects" .git/objects
  cp -a "$TMPGIT/refs" .git/refs
  cp -a "$TMPGIT/logs" .git/logs
  cp -a "$TMPGIT/info" .git/info
  cp -f "$TMPGIT/HEAD" .git/HEAD
  cp -f "$TMPGIT/index" .git/index
  cp -f "$TMPGIT/COMMIT_EDITMSG" .git/COMMIT_EDITMSG
  cp -f "$TMPGIT/description" .git/description
else
  cp -a "$TMPGIT" .git
fi

# Non-bare worktree + origin. Prefer rewriting local repo config; if the
# path is bind-mounted read-only, keep the existing file (it already has origin).
if cat > .git/config <<EOF
[core]
	repositoryformatversion = 0
	filemode = true
	bare = false
	logallrefupdates = true
[remote "origin"]
	url = ${REMOTE_URL}
	fetch = +refs/heads/*:refs/remotes/origin/*
[branch "main"]
	remote = origin
	merge = refs/heads/main
EOF
then
  echo "Wrote .git/config"
else
  echo "Warning: could not rewrite .git/config (likely read-only mount); keeping existing."
fi

HASH="$(git rev-parse HEAD)"
COUNT="$(git rev-list --count HEAD)"
echo "HEAD=$HASH"
echo "commits=$COUNT"
git log -1 --format='%h %s'
git status -sb
git remote -v || true

if [[ "$COUNT" != "1" ]]; then
  echo "Expected a single root commit, found $COUNT" >&2
  exit 1
fi

EXPECTED=ad5df4e454b40c2d3aa42ad75949e0dee6d41a5c
if [[ "$HASH" != "$EXPECTED" ]]; then
  echo "Warning: HEAD $HASH differs from prepared $EXPECTED (still a single root commit)."
fi

echo
echo "Orphan main ready. Force-push with:"
echo "  cd /workspaces/aws"
echo "  git push --force-with-lease origin main"
