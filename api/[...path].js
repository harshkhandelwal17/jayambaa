const serverless = require('../backend/dist/serverless');

const handler = serverless.default || serverless;

module.exports = async (req, res) => {
  return handler(req, res);
};
