import { defineUpdate } from '@temporalio/workflow';

export interface TransactionReport {
  id: string;
  status: 'complete' | 'failed';
  amount: number;
}

export interface TransactionConfirmation {
  id: string;
  status: string;
}

export interface Phase2Confirmation {
  id: string;
  status: string;
}

export const getTransactionConfirmation = defineUpdate<TransactionConfirmation, []>('get-transaction-confirmation');
export const getPhase2Confirmation = defineUpdate<Phase2Confirmation, []>('get-phase-2-confirmation');

export const taskQueue = 'early-return';
