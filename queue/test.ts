import { inWorkflowContext, defineQuery, defineUpdate, setHandler, condition } from '@temporalio/workflow';
import { Connection, Client, WorkflowIdReusePolicy } from '@temporalio/client';
import { Worker, DefaultLogger, Runtime } from '@temporalio/worker';

const query = defineQuery('query');
const update = defineUpdate('update');

export async function workflow(name: string): Promise<void> {
  setHandler(query, () => 7);
  setHandler(update, () => 7);

  await condition(() => false); // TODO: ContinueAsNew
}

async function starter(workflowId: string, taskQueue: string, client: Client): Promise<void> {
  const result = await client.workflow.execute(workflow, {
    taskQueue,
    workflowId,
    args: ['Temporal'],
    workflowIdReusePolicy: WorkflowIdReusePolicy.WORKFLOW_ID_REUSE_POLICY_TERMINATE_IF_RUNNING,
  });
  console.log(result);
}

interface Args {
  workflowId: string;
  taskQueue: string;
}

async function main(args: Args): Promise<void> {
  const worker = await Worker.create({
    workflowsPath: __filename,
    taskQueue: args.taskQueue,
    bundlerOptions: {
      ignoreModules: ['@temporalio/client', '@temporalio/worker'],
    },
  });
  const connection = await Connection.connect();
  const client = new Client({ connection });
  await worker.runUntil(starter(args.workflowId, args.taskQueue, client));
}

if (!inWorkflowContext()) {
  const workflowId = 'w';
  const taskQueue = 'tq';
  Runtime.install({ logger: new DefaultLogger('WARN') });
  main({ workflowId, taskQueue }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
