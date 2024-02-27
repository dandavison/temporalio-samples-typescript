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

export async function myWorkflow(requests: Request[] = []): Promise<void> {
  setHandler(mySignal, async (input: Request) => {
    await enqueueToExternalDb(input);
  });

  while (!workflowInfo().continueAsNewSuggested) {
    const request = await dequeueFromExternalDb();
    await processSingleRequest(request);
  }

  await continueAsNew(requests);
}

async function processSingleRequest(request: Request): Promise<string> {
  return 'processed';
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
