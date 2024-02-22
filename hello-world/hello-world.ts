import { proxyActivities } from '@temporalio/workflow';
import { makeTestFunction, helpers } from '@temporalio/test/lib/helpers-integration';

const run = makeTestFunction({ workflowsPath: __filename });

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

run('TODO: hide the fact that this is reusing a test harness', async (t) => {
  const { createWorker, executeWorkflow } = helpers(t);
  const worker = await createWorker();
  await worker.runUntil(async () => {
    await executeWorkflow(example, { args: ['Temporal'] });
  });
});
