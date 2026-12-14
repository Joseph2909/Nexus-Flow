const count = Number(process.argv[2] || 5000);
const concurrency = Number(process.argv[3] || 100);
const url = process.env.TELEMETRY_API_URL
    || "http://127.0.0.1:5000/api/telemetry";
const token = process.env.NEXUSFLOW_TOKEN;
const targetWritesPerSecond = 5000;

if (!Number.isInteger(count) || count < 1 || count > 1000000) {
    throw new Error("Count must be an integer between 1 and 1000000");
}
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 1000) {
    throw new Error("Concurrency must be an integer between 1 and 1000");
}
if (!token) {
    throw new Error("Set NEXUSFLOW_TOKEN to a valid NexusFlow session token");
}

const deviceId = `NEXUSFLOW-BENCHMARK-${Date.now()}`;
let nextIndex = 0;
let successfulWrites = 0;
let failedWrites = 0;
let firstFailure = null;
const startedAt = performance.now();

const worker = async () => {
    while (true) {
        const index = nextIndex++;
        if (index >= count) {
            return;
        }

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    deviceId,
                    temperature: 20 + (index % 80),
                    vibration: index % 10,
                    pressure: 1 + (index % 5) / 10
                })
            });

            if (response.ok) {
                await response.arrayBuffer();
                successfulWrites += 1;
            } else {
                failedWrites += 1;
                firstFailure ||= `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`;
            }
        } catch (error) {
            failedWrites += 1;
            firstFailure ||= error.message;
        }
    }
};

Promise.all(
    Array.from({ length: Math.min(concurrency, count) }, () => worker())
).then(() => {
    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    const writesPerSecond = successfulWrites / elapsedSeconds;
    console.log(JSON.stringify({
        endpoint: url,
        deviceId,
        requestedWrites: count,
        successfulWrites,
        failedWrites,
        concurrency: Math.min(concurrency, count),
        elapsedSeconds: Number(elapsedSeconds.toFixed(2)),
        successfulWritesPerSecond: Number(writesPerSecond.toFixed(2)),
        targetWritesPerSecond,
        targetMet: successfulWrites === count &&
            writesPerSecond >= targetWritesPerSecond,
        firstFailure
    }, null, 2));
    if (failedWrites > 0 || writesPerSecond < targetWritesPerSecond) {
        process.exitCode = 1;
    }
}).catch((error) => {
    console.error("Telemetry benchmark failed:", error);
    process.exitCode = 1;
});
