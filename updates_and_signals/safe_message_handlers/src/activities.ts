import { Connection, Client } from '@temporalio/client';
import { clusterManagerWorkflow, notifyBadNodesSignal } from './workflows';

interface AssignNodesToJobInput {
  nodes: string[];
  jobName: string;
}

interface UnassignNodesForJobInput {
  nodes: string[];
  jobName: string;
}

interface HealthCheckInput {
  nodesToCheck: string[];
  workflowID: string;
}

export async function assignNodesToJob(input: AssignNodesToJobInput): Promise<void> {
  console.log(`Assigning nodes ${input.nodes} to job ${input.jobName}`);
  await sleep(100); // Simulate RPC
}

export async function unassignNodesForJob(input: UnassignNodesForJobInput): Promise<void> {
  console.log(`Unassigning nodes ${input.nodes} from job ${input.jobName}`);
  await sleep(100); // Simulate RPC
}

export async function performHealthChecks(input: HealthCheckInput): Promise<void> {
  const healthCheckInterval = 10 * 1000;
  for (;;) {
    await sleep(100); // Simulate RPC
    const badNodes = input.nodesToCheck.filter((n) => parseInt(n) % 5 === 0);
    if (badNodes.length) {
      console.log(`health check: found bad nodes: ${badNodes}`);
      // TODO
      const connection = await Connection.connect({ address: 'localhost:7233' });
      const client = new Client({ connection });
      const handle = client.workflow.getHandle<typeof clusterManagerWorkflow>(input.workflowID);
      await handle.signal(notifyBadNodesSignal, badNodes);
    } else {
      console.log('health check: no bad nodes found.');
    }
    await sleep(healthCheckInterval);
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
