// PreToolUse guard for Bash and PowerShell commands. Exit 2 blocks the call and shows stderr to Claude.
// Blocks what has broken things here before: PowerShell file writes (they corrupt UTF-8),
// `git commit -m` in PowerShell (it splits the quoted message), and killing processes by name
// (that also kills the owner's own Nook or Vite).
let input = "";
process.stdin.on("data", (d) => (input += d)).on("end", () => {
  let tool, cmd;
  try {
    const j = JSON.parse(input);
    tool = j.tool_name;
    cmd = String(j.tool_input?.command ?? "");
  } catch {
    process.exit(0);
  }
  const block = (why) => {
    process.stderr.write(why + "\n");
    process.exit(2);
  };
  if (tool === "PowerShell") {
    if (/\b(Set-Content|Add-Content|Out-File)\b/i.test(cmd))
      block("Blocked: PowerShell Set-Content/Add-Content/Out-File corrupt UTF-8 here. Use Edit/Write or node.");
    if (/\bgit\s+commit\b[^\n;|]*\s-(m|-message)\b/i.test(cmd))
      block("Blocked: PowerShell splits quoted commit messages. Write the message to a file and use `git commit -F <file>`.");
  }
  const kill =
    /\btaskkill\b[^\n;|]*\/im\b/i.test(cmd) ||
    /\bStop-Process\b[^\n;|]*-Name\b/i.test(cmd) ||
    /\bGet-Process\b[^\n;|]*\b(nook|node|vite)\b[^\n;|]*\|\s*Stop-Process\b/i.test(cmd) ||
    /\b(pkill|killall)\b/.test(cmd);
  if (kill) block("Blocked: kill processes by PID, never by name: a Nook or Vite you didn't start may be running.");
  process.exit(0);
});
