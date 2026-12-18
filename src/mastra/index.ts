import { Mastra } from "@mastra/core";
import { verifyDropWorkflow } from "./verifyDropWorkflow";

export const mastra = new Mastra({
  workflows: { verifyDropWorkflow },
});

export { verifyDropWorkflow };
