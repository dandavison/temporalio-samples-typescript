import { proxyActivities } from '@temporalio/workflow';

export async function myWorkflow(name: string): Promise<string> {
  return await greet(name);
}
