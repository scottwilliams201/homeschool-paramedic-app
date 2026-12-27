// app.json is the real config. WEB_BASE is set by `npm run build:web`, because the browser version lives in a folder of the website.
module.exports = ({ config }) => (process.env.WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE } } : config);
