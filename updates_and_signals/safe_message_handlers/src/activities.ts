interface AssignNodesToJobInput {
  nodes: string[];
  jobName: string;
}

interface UnassignNodesForJobInput {
  nodes: string[];
  jobName: string;
}

interface FindBadNodesInput {
  nodesToCheck: string[];
}

export async function assignNodesToJob(input: AssignNodesToJobInput): Promise<void> {
  console.log(`Assigning nodes ${input.nodes} to job ${input.jobName}`);
  await new Promise((resolve) => setTimeout(resolve, 100)); // Simulate async operation
}

export async function unassignNodesForJob(input: UnassignNodesForJobInput): Promise<void> {
  console.log(`Unassigning nodes ${input.nodes} from job ${input.jobName}`);
  await new Promise((resolve) => setTimeout(resolve, 100)); // Simulate async operation
}

export async function findBadNodes(input: FindBadNodesInput): Promise<string[]> {
  console.log('findBadNodes');
  await new Promise((resolve) => setTimeout(resolve, 100)); // Simulate async operation
  const badNodes = input.nodesToCheck.filter((n) => parseInt(n) % 5 === 0);
  if (badNodes.length) {
    console.log(`Found bad nodes: ${badNodes}`);
  } else {
    console.log('No new bad nodes found.');
  }
  return badNodes;
}
