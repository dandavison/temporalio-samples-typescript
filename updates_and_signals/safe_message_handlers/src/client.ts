import { Connection, Client, WorkflowHandle } from '@temporalio/client';
import { v4 as uuid } from 'uuid';

import {
  assignNodesToJobUpdate,
  startClusterSignal,
  deleteJobUpdate,
  shutdownClusterSignal,
  clusterManagerWorkflow,
} from './workflows';

async function doClusterLifecycle(wf: WorkflowHandle, delaySeconds?: number): Promise<void> {
  await wf.signal(startClusterSignal);

  const allocationUpdates: Promise<any>[] = [];
  for (let i = 0; i < 6; i++) {
    allocationUpdates.push(wf.executeUpdate(assignNodesToJobUpdate, { args: [{ numNodes: 2, jobName: `task-${i}` }] }));
  }
  await Promise.all(allocationUpdates);

  if (delaySeconds) {
    await new Promise((resolve) => setTimeout(resolve, delaySeconds * 1000));
  }

  const deletionUpdates: Promise<any>[] = [];
  for (let i = 0; i < 6; i++) {
    deletionUpdates.push(wf.executeUpdate(deleteJobUpdate, { args: [{ jobName: `task-${i}` }] }));
  }
  await Promise.all(deletionUpdates);

  await wf.signal(shutdownClusterSignal);
}

export async function startClusterManager(): Promise<WorkflowHandle> {
  const connection = await Connection.connect({ address: 'localhost:7233' });
  const client = new Client({ connection });
  return client.workflow.start(clusterManagerWorkflow, {
    args: [{}],
    taskQueue: 'safe-message-handlers-task-queue',
    workflowId: `cluster-manager-${uuid()}`,
  });
}

async function main() {
  const workflow = await startClusterManager();
  await doClusterLifecycle(workflow);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
