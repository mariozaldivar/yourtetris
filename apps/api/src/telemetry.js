const NAMESPACE = "YourTetris";

/**
 * Logs en JSON y métricas en Embedded Metric Format (RNF-09). Se escribe directo en
 * stdout porque `console.log` envuelve la línea en Lambda y la métrica se pierde.
 * @param {object} [options]
 * @param {(line: string) => void} [options.write]
 * @param {() => number} [options.now]
 */
export function createTelemetry({
  write = (line) => process.stdout.write(`${line}\n`),
  now = Date.now,
} = {}) {
  return {
    /**
     * Registra un error no controlado.
     * @param {Error} error
     * @param {Record<string, unknown>} fields
     */
    error(error, fields) {
      write(
        JSON.stringify({
          timestamp: new Date(now()).toISOString(),
          level: "ERROR",
          message: error.message,
          name: error.name,
          stack: error.stack,
          ...fields,
        }),
      );
    },

    /**
     * Suma 1 a una métrica.
     * @param {string} metric
     * @param {Record<string, string>} [dimensions]
     */
    count(metric, dimensions = {}) {
      write(
        JSON.stringify({
          _aws: {
            Timestamp: now(),
            CloudWatchMetrics: [
              {
                Namespace: NAMESPACE,
                Dimensions: [Object.keys(dimensions)],
                Metrics: [{ Name: metric, Unit: "Count" }],
              },
            ],
          },
          [metric]: 1,
          ...dimensions,
        }),
      );
    },
  };
}
