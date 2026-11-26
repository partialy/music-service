var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});

// src/index.ts
import { existsSync, readFileSync, writeFileSync } from "fs";
import { NacosNamingClient, NacosConfigClient } from "nacos";
import { resolve } from "path";
var NacosRegister = class {
  constructor(options) {
    this.options = options;
    this.namingClient = new NacosNamingClient({
      logger: options.logger || console,
      serverList: options.serverList,
      namespace: options.namespace || "public"
      // 超时配置
    });
    this.options.logger?.log(`Nacos\u5BA2\u6237\u7AEF\u5DF2\u8FDE\u63A5`);
    if (options.subConfig) {
      this.configClient = new NacosConfigClient({
        serverAddr: options.subConfig.serverAddr,
        namespace: options.namespace || "public",
        requestTimeout: options.subConfig.requestTimeout || 1e4,
        refreshInterval: options.subConfig.refreshInterval || 1e4
      });
      this.configClient.subscribe(
        {
          dataId: options.subConfig.dataId,
          group: options.subConfig.group
        },
        options.subConfig.cb
      );
      this.options.logger?.log(`\u8BA2\u9605\u6210\u529F: ${options.subConfig.dataId}`);
    } else {
      this.configClient = null;
    }
  }
  namingClient;
  configClient;
  intervalId;
  async start() {
    try {
      await this.namingClient.ready();
      await this.registerService();
      if (this.options.manageSignals !== false) {
        this.startHeartbeat();
        this.registerShutdownHook();
      }
      this.options.logger?.log(
        `\u670D\u52A1 ${this.options.serviceConfig.serviceName} \u6CE8\u518C\u6210\u529F`
      );
    } catch (err) {
      this.options.logger?.error("\u6CE8\u518C\u5931\u8D25:", err);
      await this.namingClient.close().catch(() => {});
      throw err;
    }
  }
  async registerService() {
    const {
      serviceName,
      groupName = "DEFAULT_GROUP",
      ip,
      port,
      ephemeral = true
    } = this.options.serviceConfig;
    await this.namingClient.registerInstance(
      serviceName,
      {
        ip: ip || await this.getLocalIp(),
        port,
        ephemeral,
        healthy: true,
        instanceId: `${ip}:${port}`,
        enabled: true
      },
      groupName
    );
  }
  startHeartbeat() {
    const fn = () => {
    };
    this.intervalId = setInterval(() => {
      fn();
    }, this.options.heartbeatInterval || 5e3);
  }
  async getLocalIp() {
    const { networkInterfaces } = __require("os");
    const nets = networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === "IPv4" && !net.internal) {
          return net.address;
        }
      }
    }
    return "127.0.0.1";
  }
  registerShutdownHook() {
    const shutdown = async () => {
      this.options.logger?.log(
        `\u6B63\u5728\u6CE8\u9500\u670D\u52A1 ${this.options.serviceConfig.serviceName}...`
      );
      await this.stop();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  }
  async stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    const {
      serviceName,
      groupName = "DEFAULT_GROUP",
      ip,
      port
    } = this.options.serviceConfig;
    try {
      await this.namingClient.deregisterInstance(
        serviceName,
        {
          ip: ip || await this.getLocalIp(),
          port,
          ephemeral: this.options.serviceConfig.ephemeral ?? true,
          healthy: true,
          instanceId: `${ip}:${port}`,
          enabled: true
        },
        groupName
      );
      this.configClient?.unSubscribe(
        {
          dataId: this.options.subConfig?.dataId,
          group: this.options.subConfig?.group
        },
        this.options.subConfig?.group
      );
    } finally {
      await this.namingClient.close();
    }
    this.options.logger?.log(`\u670D\u52A1 ${serviceName} \u5DF2\u6CE8\u9500`);
  }
};
var defaultOptions = {
  serverList: "localhost:8848",
  namespace: "public",
  serviceConfig: {
    serviceName: "service",
    groupName: "DEFAULT_GROUP",
    ip: "localhost",
    port: 3e3
  }
};
async function registToNnacos(p) {
  const nacosConfigPath = resolve(
    process.env["NACOSCONFIGPATH"] || p.nacosConfigPath || "nacos-config.json"
  );
  let configContent = "";
  if (p.useJson || !p.options) {
    if (!existsSync(nacosConfigPath)) {
      writeFileSync(
        nacosConfigPath,
        JSON.stringify(defaultOptions, null, 2),
        "utf-8"
      );
      console.log(`\u5DF2\u521B\u5EFA\u9ED8\u8BA4\u914D\u7F6E\u6587\u4EF6: ${nacosConfigPath}`);
    }
    configContent = readFileSync(nacosConfigPath, "utf-8");
    p.options = JSON.parse(configContent);
  }
  const register = new NacosRegister({ ...p.options, logger: console });
  register.start();
}
function subConfig(options, cb) {
  const configClient = new NacosConfigClient({
    serverAddr: options.serverAddr,
    namespace: options.namespace || "public",
    requestTimeout: options.requestTimeout || 1e4,
    refreshInterval: options.refreshInterval || 1e4
  });
  configClient.subscribe(
    {
      dataId: options.dataId,
      group: options.group
    },
    cb
  );
}
export {
  NacosRegister,
  defaultOptions,
  registToNnacos,
  subConfig
};
