// Koi dekh na raha ho to simulator rukta hai, taaki free database so sake.
// Koi bhi request (health ping chhod kar) ya WebSocket aate hi match phir chalta hai.
let lastSeen = Date.now();
let sockets = 0;

export function trackActivity(app, server) {
  app.use((req, res, next) => {
    if (req.path !== "/api/health") lastSeen = Date.now();
    next();
  });
  server.on("upgrade", (req, socket) => {
    sockets += 1;
    socket.once("close", () => {
      sockets -= 1;
      lastSeen = Date.now();
    });
  });
}

export const isIdle = () => sockets === 0 && Date.now() - lastSeen > 10 * 60 * 1000;
