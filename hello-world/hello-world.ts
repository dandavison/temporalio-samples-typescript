import { proxyActivities } from '@temporalio/workflow';
import { Connection, Client } from '@temporalio/client';
import { bundleWorkflowCode, Worker } from '@temporalio/worker';

const activities = {
  async greet(name: string): Promise<string> {
    return `Hello, ${name}!`;
  },
};

const { greet } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export async function example(name: string): Promise<string> {
  return await greet(name);
}

async function main() {
  const workflowBundle = await bundleWorkflowCode({
    ...bundlerOptions,
    workflowInterceptorModules: [],
    workflowsPath: __filename,
  });
  const taskQueue = 'my-task-queue';
  const worker = await Worker.create({ workflowBundle, taskQueue, activities });
  const connection = await Connection.connect();
  const client = new Client({ connection });
  await worker.runUntil(async () => {
    await client.workflow.execute(example, {
      taskQueue,
      workflowId: 'my-workflow-id',
      args: ['Temporal'],
    });
  });
}

const bundlerOptions = {
  ignoreModules: [
    '@temporalio/common/lib/internal-non-workflow',
    '@temporalio/activity',
    '@temporalio/client',
    '@temporalio/testing',
    '@temporalio/worker',
    'crypto',
    'module',
    'path',
    'stack-utils',
    '@grpc/grpc-js',
    'async-retry',
    'uuid',
  ],
};

main().catch((err) => {
  console.error(err);
});
