import { Connection, Client, WorkflowHandle, WorkflowUpdateStage } from '@temporalio/client';
import { transactionWorkflow } from './workflows';
import {
  getPhase2Confirmation,
  getTransactionConfirmation,
  Phase2Confirmation,
  TransactionConfirmation,
} from './shared';

const transactionID = process.argv[2];
if (!transactionID) {
  throw new Error('Must set transactionID');
}
const mode = process.argv[3];
if (!['uws', 'update'].includes(mode)) {
  throw new Error('Must set mode to "uws" or "update"');
}

async function run() {
  const connection = await Connection.connect();

  const client = new Client({ connection });

  const workflowId = 'transaction-' + transactionID;

  console.log('Starting transaction workflow with id', workflowId);

  switch (mode) {
    case 'uws-implemented': {
      const startTransaction = client.workflow.start(transactionWorkflow, {
        workflowId,
        args: [transactionID],
        taskQueue: 'early-return',
        lazy: true,
      });

      const confirmation = await startTransaction.then((wfHandle) =>
        wfHandle.executeUpdate(getTransactionConfirmation)
      );
      const report = await (await startTransaction).result(); //  🔴 double await❗

      console.log(`transaction confirmation: ${JSON.stringify(confirmation)}`);
      console.log(`transaction report: ${JSON.stringify(report)}`);
      break;
    }
    case 'uws-lazyStart': {
      // This time startTransaction is a WorkflowHandle as opposed to a Promise<WorkflowHandle>
      const startTransaction: WorkflowHandle<typeof transactionWorkflow> = client.workflow.lazyStart(
        transactionWorkflow,
        {
          workflowId,
          args: [transactionID],
          taskQueue: 'early-return',
          lazy: true,
        }
      );

      // 🟢 simpler code and solved double await
      const confirmation = await startTransaction.executeUpdate(getTransactionConfirmation);
      const report = await startTransaction.result();

      console.log(`transaction confirmation: ${JSON.stringify(confirmation)}`);
      console.log(`transaction report: ${JSON.stringify(report)}`);
      break;
    }
    case 'uws-lazyStart-multiple-updates': {
      const startTransaction: WorkflowHandle<typeof transactionWorkflow> = client.workflow.lazyStart(
        transactionWorkflow,
        {
          workflowId,
          args: [transactionID],
          taskQueue: 'early-return',
          lazy: true,
        }
      );

      // startTransaction is a WorkflowHandle with the information needed to start the workflow
      // perhaps it should contain MultiOp[Start]

      // This would trigger a network request (MultiOp), so we pass lazy: true
      const lazyUpdate1: Promise<TransactionConfirmation> = startTransaction.executeUpdate(getTransactionConfirmation, {
        lazy: true,
      });

      // startTransaction has been mutated to have MultiOp[Start, Update]

      const lazyUpdate2: Promise<Phase2Confirmation> = startTransaction.executeUpdate(getPhase2Confirmation, {
        lazy: true,
      });

      // lazyUpdate2 is a Promise<UpdateResult> an UpdateHandle containing MultiOp[Start, Update,
      // Update] startTransaction has been mutated to have MultiOp[Start, Update, Update]

      const report = startTransaction.result();

      console.log(`transaction confirmation: ${JSON.stringify(confirmation)}`);
      console.log(`transaction report: ${JSON.stringify(report)}`);
      break;
    }
    case 'update': {
      const wfHandle = await client.workflow.start(transactionWorkflow, {
        workflowId,
        args: [transactionID],
        taskQueue: 'early-return',
      });
      const confirmation = await wfHandle.executeUpdate(getTransactionConfirmation);
      console.log(`transaction confirmation: ${JSON.stringify(confirmation)}`);
      const report = await wfHandle.result();
      console.log(`transaction report: ${JSON.stringify(report)}`);
      break;
    }
    default:
      throw new Error('Invalid mode');
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
