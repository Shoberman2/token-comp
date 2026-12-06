import { events } from "./shared.mjs";
import { readTasks, taskDirs } from "./vscode-tasks.mjs";

const source = {
  id: "roocode",
  tool: "Roo Code",
  where: () => taskDirs("rooveterinaryinc.roo-cline"),
  read(onEvent) {
    return readTasks(source.where(), events(source, onEvent));
  },
};
export default source;
