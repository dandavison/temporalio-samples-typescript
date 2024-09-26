import * as workflow from '@temporalio/workflow';
import * as activity from '@temporalio/activity';

async function transfer(
  fromAccountID: string,
  toAccountID: string,
  referenceID: string,
  amount: number
): Promise<void> {
  await withdraw(fromAccountID, referenceID, amount);
  await deposit(toAccountID, referenceID, amount);
}

async function withdraw(fromAccountID: string, referenceID: string, amount: number): Promise<void> {}

async function deposit(toAccountID: string, referenceID: string, amount: number): Promise<void> {}

type User = {
  id: string;
  name: string;
  email: string;
};

type Confirmation = {
  success: boolean;
  amount: number;
};

async function charge(user: User, i: number): Promise<Confirmation> {
  await workflow.sleep('1 day');
  return {
    success: true,
    amount: 100,
  };
}

async function sendNotification(confirmation: Confirmation, email: string): Promise<void> {}

async function subscription(user: User): Promise<void> {
  for (let i = 1; i <= 12; i++) {
    const confirmation = await charge(user, i);
    await sendNotification(confirmation, user.email);
    await workflow.sleep('30 days');
  }
}

async function demo(): Promise<void> {
  const fromAccountID = 'fromAccount';
  const toAccountID = 'toAccount';
  const referenceID = 'ref';
  const amount = 100;

  await withdraw(fromAccountID, referenceID, amount);
  await workflow.sleep('1 day');
  await deposit(toAccountID, referenceID, amount);
}

async function main() {
  await transfer('from', 'to', 'ref', 100);
  await subscription({ id: '1', name: 'Max', email: 'max@temporal.io' });
}
