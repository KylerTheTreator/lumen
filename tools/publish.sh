#!/bin/sh
# Puts the files of the last commit on GitHub, as one new commit on its main
# branch, which GitHub Pages serves. The local history is not sent, and the
# commit carries GitHub's no-reply address.
#   sh tools/publish.sh "What changed"
set -e
cd "$(dirname "$0")/.."
url=https://github.com/KylerTheTreator/lumen.git
git diff --quiet HEAD || { echo "Commit your changes first."; exit 1; }

export GIT_AUTHOR_NAME=KylerTheTreator GIT_COMMITTER_NAME=KylerTheTreator
export GIT_AUTHOR_EMAIL=369184804+KylerTheTreator@users.noreply.github.com
export GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL

tip=$(git ls-remote "$url" refs/heads/main | cut -f1)
if [ -n "$tip" ]; then
  git fetch -q "$url" main
  [ "$(git rev-parse "$tip^{tree}")" != "$(git rev-parse 'HEAD^{tree}')" ] || { echo "Nothing new to publish."; exit 0; }
  new=$(git commit-tree 'HEAD^{tree}' -p "$tip" -m "${1:-Update Lumen}")
else
  new=$(git commit-tree 'HEAD^{tree}' -m "${1:-Lumen}")
fi
git push "$url" "$new:refs/heads/main"
echo "Published. The page updates in a minute or two: https://kylerthetreator.github.io/lumen/"
