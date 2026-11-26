interface ServiceConfig {
    serviceName: string;
    groupName?: string;
    ip?: string;
    port: number;
    ephemeral?: boolean;
    metadata?: Record<string, any>;
}
interface NacosRegisterOptions {
    serverList: string | string[];
    namespace?: string;
    serviceConfig: ServiceConfig;
    heartbeatInterval?: number;
    logger?: Console;
    manageSignals?: boolean;
    subConfig?: {
        dataId: string;
        group: string;
        serverAddr: string;
        requestTimeout?: number;
        refreshInterval?: number;
        cb: (content: string) => void;
    };
}
declare class NacosRegister {
    private options;
    private namingClient;
    private configClient;
    private intervalId?;
    constructor(options: NacosRegisterOptions);
    start(): Promise<void>;
    private registerService;
    private startHeartbeat;
    private getLocalIp;
    private registerShutdownHook;
    stop(): Promise<void>;
}
declare const defaultOptions: NacosRegisterOptions;
/**
 * 注册到Nacos服务方法
 */
declare function registToNnacos(p: {
    useJson: boolean;
    nacosConfigPath?: string;
    options?: NacosRegisterOptions;
}): Promise<void>;
declare function subConfig(options: {
    namespace: string;
    dataId: string;
    group: string;
    serverAddr: string;
    requestTimeout?: number;
    refreshInterval?: number;
}, cb: (content: string) => void): void;

export { NacosRegister, defaultOptions, registToNnacos, subConfig };
