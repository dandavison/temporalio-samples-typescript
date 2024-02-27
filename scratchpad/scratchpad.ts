import {
  proxyActivities,
  inWorkflowContext,
  setHandler,
  defineSignal,
  workflowInfo,
  condition,
  continueAsNew,
} from '@temporalio/workflow';
import { Connection, Client, WorkflowIdReusePolicy } from '@temporalio/client';
import { Worker, DefaultLogger, Runtime } from '@temporalio/worker';

const workflowId = 'scratchpad';
const taskQueue = 'scratchpad';

type Request = {};

const mySignal = defineSignal<[Request]>('mySignal');

const activities = {
  async enqueueToExternalDb(input: Request): Promise<string> {
    return `ACK`;
  },
  async dequeueFromExternalDb(): Promise<Request> {
    return {};
  },
};

const { enqueueToExternalDb, dequeueFromExternalDb } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export async function myWorkflow(requests: Request[] = []): Promise<void> {
  setHandler(mySignal, async (input: Request) => {
    await enqueueToExternalDb(input);
  });

  while (!workflowInfo().continueAsNewSuggested) {
    const timeSinceStart = Date.now() - workflowInfo().runStartTime.getTime();
    const shouldProcessMore = await condition(() => requests.length > 0, ms('24h') - timeSinceStart);
    if (!shouldProcessMore) return;

    const request = requests.shift()!;

    await handleSingleRequest(request);
  }

  await continueAsNew(requests);
}

async function handleSingleRequest(request: Request): Promise<string> {
  const item = await dequeueFromExternalDb();
  return processItem(item);
}

async function starter(client: Client): Promise<void> {
  const result = await client.workflow.execute(myWorkflow, {
    taskQueue,
    workflowId,
    args: [],
    workflowIdReusePolicy: WorkflowIdReusePolicy.WORKFLOW_ID_REUSE_POLICY_TERMINATE_IF_RUNNING,
  });
  console.log(result);
}

async function main(): Promise<void> {
  const worker = await Worker.create({
    workflowsPath: __filename,
    activities,
    taskQueue,
    bundlerOptions: {
      ignoreModules: ['@temporalio/client', '@temporalio/worker'],
    },
  });
  const connection = await Connection.connect();
  const client = new Client({ connection });
  await worker.runUntil(starter(client));
}

if (!inWorkflowContext()) {
  Runtime.install({ logger: new DefaultLogger('WARN') });
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
