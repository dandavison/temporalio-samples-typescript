import { TestWorkflowEnvironment } from '@temporalio/testing';
import { before, describe, it } from 'mocha';
import * as cl from '@temporalio/client';
import * as wo from '@temporalio/worker';
import * as greetingWorkflow from '../workflows';
import { Language } from '../workflows';
import { run } from '../client';

const taskQueue = 'test' + new Date().toLocaleDateString('en-US');

describe('greeting workflow', function () {
  this.timeout(10000);
  let worker: wo.Worker;
  let env: TestWorkflowEnvironment;
  let workflowBundle: wo.WorkflowBundleWithSourceMap;

  before(async function () {
    wo.Runtime.install({ logger: new wo.DefaultLogger('WARN') });
    env = await TestWorkflowEnvironment.createLocal();

    workflowBundle = await wo.bundleWorkflowCode({
      workflowsPath: require.resolve('../workflows'),
      logger: new wo.DefaultLogger('WARN'),
    });
  });

  beforeEach(async function () {
    worker = await wo.Worker.create({
      connection: env.nativeConnection,
      workflowBundle,
      taskQueue,
    });
  });

  after(async function () {
    await env.teardown();
  });

  it('successfully completes a session', async function () {
    await worker.runUntil(async function () {
      await run();
    });
  });
});
