/** The next forced tool call for a chat requesting a workspace file. */
export function workspaceFileCall(history) {
  if (!history.includes("#e2e workspace file") || history.includes("deliver-workspace-file")) return null;
  const written = history.includes("write-workspace-file");
  return {
    type: "tool-call", toolCallId: written ? "deliver-workspace-file" : "write-workspace-file",
    toolName: written ? "send_file" : "write_file",
    input: JSON.stringify(written ? { path: "outputs/vendas.csv" } :
      { filePath: "outputs/vendas.csv", content: "produto,total\ncafé,12" }),
  };
}
