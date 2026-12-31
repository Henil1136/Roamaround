const net = require("net");
const { getAvailablePort } = require("../utils/port");

describe("getAvailablePort", () => {
  it("returns a port that can be opened", async () => {
    const port = await getAvailablePort(0, 5);

    expect(port).toBeGreaterThan(0);

    const server = net.createServer();
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, resolve);
    });

    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });
});
