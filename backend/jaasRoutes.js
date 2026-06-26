import { createJaasToken } from "./jaasJwtService.js";
import { getJitsiConfig, VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE } from "./jaasConfig.js";

export function registerJaasRoutes(app) {
  app.get("/api/video/status", (req, res) => {
    const config = getJitsiConfig();
    res.set("Cache-Control", "no-store");
    return res.json({
      configured: config.configured,
      provider: "jaas",
    });
  });

  app.get("/api/jaas/config", (req, res) => {
    const config = getJitsiConfig();
    if (!config.configured) {
      return res.status(503).json({ error: VIDEO_PROVIDER_NOT_CONFIGURED_MESSAGE });
    }
    res.set("Cache-Control", "no-store");
    return res.json({ domain: config.domain, appId: config.appId });
  });

  app.post("/api/jaas/token", (req, res, next) => {
    try {
      const result = createJaasToken({
        roomName: req.body?.roomName,
        displayName: req.body?.displayName,
        email: req.body?.email,
        userId: req.body?.userId,
        role: req.body?.role,
      });
      res.set("Cache-Control", "no-store");
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });
}
