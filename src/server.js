const { env } = require('./config/env');
const createApp = require('./app');

const app = createApp();

app.listen(env.port, () => {
  console.log(`SmartRide backend listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
