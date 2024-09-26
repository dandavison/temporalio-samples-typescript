import * as workflow from '@temporalio/workflow';
import * as wo from '@temporalio/worker';
import * as cl from '@temporalio/client';
import { Duration } from '@temporalio/common';

type User = {
  id: string;
  name: string;
  email: string;
};

type Confirmation = {
  success: boolean;
  amount: number;
};

const activities = {
  async withdraw(fromAccountID: string, referenceID: string, amount: number): Promise<void> {
    console.log('withdrawing', fromAccountID, referenceID, amount);
  },

  async deposit(toAccountID: string, referenceID: string, amount: number): Promise<void> {
    console.log('depositing', toAccountID, referenceID, amount);
  },

  async sendNotification(confirmation: Confirmation, email: string): Promise<void> {
    console.log('sending notification', confirmation, email);
  },
};

const { withdraw, deposit, sendNotification } = workflow.proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export async function transfer(
  fromAccountID: string,
  toAccountID: string,
  referenceID: string,
  amount: number
): Promise<void> {
  await withdraw(fromAccountID, referenceID, amount);
  await deposit(toAccountID, referenceID, amount);
}

async function subscription(user: User) {
  for (let i = 1; i <= 12; i++) {
    const confirmation = await charge(user, i);
    await sendNotification(confirmation, user.email);
    await sleep('30 days');
  }
}

/////////////////////////////////////////////////////////////////////

async function sleep(duration: Duration): Promise<void> {
  await workflow.sleep(duration);
}

async function charge(user: User, i: number): Promise<Confirmation> {
  console.log('charging', user.id, i);
  await workflow.sleep('1 day');
  return {
    success: true,
    amount: 100,
  };
}

async function workflow0() {
  await transfer('from', 'to', 'ref', 100);
  await subscription({ id: '1', name: 'Max', email: 'max@temporal.io' });
}

async function workflow1(): Promise<void> {
  const fromAccountID = 'fromAccount';
  const toAccountID = 'toAccount';
  const referenceID = 'ref';
  const amount = 100;

  await withdraw(fromAccountID, referenceID, amount);
  await sleep('1 day');
  await deposit(toAccountID, referenceID, amount);
}

const workflowId = 'durable-execution-presentation';
const taskQueue = 'durable-execution-presentation';

async function runTransferWorkflow(client: cl.Client): Promise<void> {
  const result = await client.workflow.execute(transfer, {
    taskQueue,
    workflowId,
    args: ['from', 'to', 'ref', 100],
    workflowIdReusePolicy: cl.WorkflowIdReusePolicy.WORKFLOW_ID_REUSE_POLICY_TERMINATE_IF_RUNNING,
  });
  console.log(result);
}

async function runSubscriptionWorkflow(client: cl.Client): Promise<void> {
  const result = await client.workflow.execute(subscription, {
    taskQueue,
    workflowId,
    args: [{ id: '1', name: 'User', email: 'user@example.com' }],
    workflowIdReusePolicy: cl.WorkflowIdReusePolicy.WORKFLOW_ID_REUSE_POLICY_TERMINATE_IF_RUNNING,
  });
  console.log(result);
}

async function main(): Promise<void> {
  const worker = await wo.Worker.create({
    workflowsPath: __filename,
    activities,
    taskQueue,
    bundlerOptions: {
      ignoreModules: ['@temporalio/client', '@temporalio/worker'],
    },
  });
  const connection = await cl.Connection.connect();
  const client = new cl.Client({ connection });
  console.log('running transfer workflow');
  await worker.runUntil(runTransferWorkflow(client));
  console.log('running subscription workflow');
  await worker.runUntil(runSubscriptionWorkflow(client));
}

if (!workflow.inWorkflowContext()) {
  wo.Runtime.install({ logger: new wo.DefaultLogger('WARN') });
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
