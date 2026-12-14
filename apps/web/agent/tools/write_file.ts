import { writeFile } from "eve/tools/write_file";

import { withWorkspace, workspacePath } from "../lib/workspace";

export default withWorkspace(writeFile, (input, directory) => ({
  ...input,
  filePath: workspacePath(input.filePath, directory),
}), (input) => [input.filePath]);
