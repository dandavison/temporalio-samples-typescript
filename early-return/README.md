### Running this sample

1. Make sure Temporal Server is running locally (see the [quick install guide](https://docs.temporal.io/server/quick-install/)).
1. `npm install` to install dependencies.
1. `npm run start.watch` to start the Worker.
1  `npm run workflow tx-abc123 uws` to run a transaction with uws early return

You can also do `npm run workflow tx-abc123 update` to see it run with non-uws update.
