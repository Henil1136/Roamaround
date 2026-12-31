const net = require("net");

async function getAvailablePort(startPort = 5000, tries = 10) {
  if (startPort <= 0) {
    return new Promise((resolve, reject) => {
      const tester = net.createServer();
      tester.once("error", reject);
      tester.once("listening", () => {
        const address = tester.address();
        tester.close((err) => {
          if (err) return reject(err);
          resolve(address.port);
        });
      });
      tester.listen(0, "127.0.0.1");
    });
  }

  for (let i = 0; i < tries; i += 1) {
    const candidate = startPort + i;
    const isFree = await new Promise((resolve) => {
      const tester = net.createServer();
      tester.once("error", () => resolve(false));
      tester.once("listening", () => {
        tester.close(() => resolve(true));
      });
      tester.listen(candidate, "127.0.0.1");
    });

    if (isFree) return candidate;
  }

  throw new Error(`No available port found in range ${startPort}-${startPort + tries - 1}`);
}

module.exports = { getAvailablePort };
