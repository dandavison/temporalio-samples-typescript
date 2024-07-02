import { assignNodesToJobUpdate, startClusterSignal, shutdownClusterSignal } from './workflows';
import { startClusterManager } from './client';

async function run() {
  const workflow = await startClusterManager();
  await workflow.signal(startClusterSignal);
  await workflow.executeUpdate(assignNodesToJobUpdate, {
    args: [
      {
        numNodes: 5,
        jobName: 'job1',
      },
    ],
  });
  await workflow.signal(shutdownClusterSignal);
  const result = await workflow.result();
  console.log('Workflow result:', result);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
