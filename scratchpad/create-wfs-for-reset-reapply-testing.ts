import * as wf from '@temporalio/workflow';
import * as wo from '@temporalio/worker';
import * as cl from '@temporalio/client';
var fs: any;
if (!wf.inWorkflowContext()) {
  fs = require('fs-extra');
}

const workflowId = 'reset-reapply-testing';
const taskQueue = 'reset-reapply-testing';

const mySignal = wf.defineSignal<[number]>('mySignal');
const doneSignal = wf.defineSignal<[]>('doneSignal');
const myUpdate = wf.defineUpdate<void, [number]>('myUpdate');

export async function workflow(): Promise<void> {
  wf.setHandler(mySignal, (ignored: number) => {});
  wf.setHandler(myUpdate, (ignored: number) => {});
  let done = false;
  wf.setHandler(doneSignal, () => {
    done = true;
  });
  await wf.condition(() => done);
}

async function starter(workflowId: string, client: cl.Client): Promise<void> {
  const wfHandle = await client.workflow.start(workflow, {
    taskQueue,
    workflowId,
  });
  for (let i = 1; i <= 10; i++) {
    await wfHandle.signal(mySignal, i);
    await wfHandle.executeUpdate(myUpdate, { args: [i] });
  }
  await wfHandle.signal(doneSignal);
  await wfHandle.result();
}

async function main(): Promise<void> {
  const worker = await wo.Worker.create({
    workflowsPath: __filename,
    taskQueue,
    bundlerOptions: {
      ignoreModules: ['@temporalio/client', '@temporalio/worker'],
    },
  });
  const client = await createCloudClient();
  await worker.runUntil(async () => {
    for (let i = 1; i <= 10; i++) {
      console.log(`Starting workflow ${i}`);
      await starter(`${workflowId}-${i}`, client);
    }
  });
}

async function createCloudClient(): Promise<cl.Client> {
  const crt = await fs.readFile(process.argv[2]);
  const key = await fs.readFile(process.argv[3]);
  const namespace = await fs.readFile(process.argv[4]).trim();

  const connectionOptions = {
    address: `${namespace}.tmprl.cloud:7233`,
    tls: {
      clientCertPair: {
        crt,
        key,
      },
    },
  };
  const connection = await cl.Connection.connect(connectionOptions);
  return new cl.Client({ connection, namespace });
}

async function createLocalClient(): Promise<cl.Client> {
  const connection = await cl.Connection.connect({
    address: 'localhost:7233',
  });
  return new cl.Client({ connection });
}

if (!wf.inWorkflowContext()) {
  wo.Runtime.install({ logger: new wo.DefaultLogger('WARN') });
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
