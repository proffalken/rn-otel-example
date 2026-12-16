/**
 * Make Jest resolve OpenTelemetry's `#platform` subpath imports the way
 * Metro does on a device: never the `node` build.
 *
 * OTel JS packages choose their platform code via package.json "imports"
 * (`#platform` -> node | browser). Jest adds the `node` condition for that
 * lookup, so without this the tests would exercise Node-only code paths
 * (e.g. telemetry.sdk.language=nodejs) instead of what ships in the app.
 */
module.exports = (request, options) => {
  if (request === '#platform' && options.basedir.includes(`${require('path').sep}@opentelemetry${require('path').sep}`)) {
    const conditions = (options.conditions ?? ['require', 'default']).filter((c) => c !== 'node');
    return options.defaultResolver(request, { ...options, conditions });
  }
  return options.defaultResolver(request, options);
};
