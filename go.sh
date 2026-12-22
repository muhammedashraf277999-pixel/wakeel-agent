cd $(dirname $0); git add -A; git -c user.name=x -c user.email=x@x commit -qm p --allow-empty; git push -qf $(git -C /home/claude/agent-app remote get-url origin) diag-web 2>&1 | grep -i error
R=repos/muhammedashraf277999-pixel/wakeel-agent; s=$(git rev-parse HEAD); until id=$(gh api "$R/actions/runs?head_sha=$s" -q '.workflow_runs[0].id') && [ -n "$id" ]; do sleep 4; done
until [ "$(gh api $R/actions/runs/$id -q .status)" = completed ]; do sleep 6; done
for j in $(gh api $R/actions/runs/$id/jobs -q '.jobs[].id'); do echo "######## $(gh api $R/actions/jobs/$j -q '.name+" "+.conclusion')"; gh api $R/actions/jobs/$j/logs | cut -c30-600 | sed -n '/^## /,/^Post job/p'; done
