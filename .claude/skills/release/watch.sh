#!/usr/bin/env bash
# watch.sh vX.Y.Z: prints the CI jobs' state whenever it changes, and exits when every job has finished.
# Uses the public GitHub API (no gh CLI here). Run it as the command of a Monitor.
tag="$1"; prev=""
while true; do
  id=$(curl -s "https://api.github.com/repos/angur001/Nook/actions/runs?per_page=5" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).workflow_runs.find(r=>r.head_branch===process.argv[1]);console.log(r?r.id:"")}catch{console.log("")}})' "$tag" || true)
  if [ -n "$id" ]; then
    out=$(curl -s "https://api.github.com/repos/angur001/Nook/actions/runs/$id/jobs" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const js=JSON.parse(s).jobs;for(const j of js){console.log(j.name+": "+j.status+" "+(j.conclusion||""));for(const st of j.steps||[])if(st.conclusion==="failure"||(/attach/i.test(st.name)&&st.conclusion))console.log("  "+st.name+": "+st.conclusion)}if(js.length&&js.every(j=>j.status==="completed"))console.log("ALL_DONE")}catch{}})' || true)
    if [ "$out" != "$prev" ]; then echo "$out"; prev="$out"; fi
    echo "$out" | grep -q ALL_DONE && exit 0
  fi
  sleep 60
done
